import { OperationType } from "@prisma/client";
import { XMLParser } from "fast-xml-parser";
import type { NfeParty, ParsedNfe, ParsedNfeItem } from "../types/analysis.js";
import { normalizeCnpj } from "./normalization.service.js";

const parser = new XMLParser({
  ignoreAttributes: false,
  removeNSPrefix: true,
  parseTagValue: false,
  trimValues: true,
  isArray: (_tagName, jPath) => String(jPath).endsWith(".det"),
});

const firstObjectValue = (value: unknown): Record<string, unknown> | null => {
  if (!value || typeof value !== "object") return null;
  const entries = Object.values(value as Record<string, unknown>);
  const group = entries.find((entry) => entry && typeof entry === "object");
  return group ? group as Record<string, unknown> : null;
};

const textValue = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  const text = String(value).trim();
  return text || null;
};

const decodeXml = (buffer: Buffer): string => {
  const declaration = buffer.subarray(0, 200).toString("ascii");
  if (/encoding=["'](?:ISO-8859-1|WINDOWS-1252)["']/i.test(declaration)) {
    return new TextDecoder("windows-1252").decode(buffer);
  }
  return buffer.toString("utf8");
};

const parseParty = (value: unknown, addressKey: "enderEmit" | "enderDest"): NfeParty => {
  const party = (value ?? {}) as Record<string, unknown>;
  const address = (party[addressKey] ?? {}) as Record<string, unknown>;
  const rawCnpj = textValue(party.CNPJ);
  return {
    cnpj: rawCnpj ? normalizeCnpj(rawCnpj) : null,
    legalName: textValue(party.xNome),
    state: textValue(address.UF),
  };
};

export const parseNfeXml = (buffer: Buffer): ParsedNfe => {
  const xml = decodeXml(buffer);
  if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {
    throw new Error("XML com declaração de entidade não é aceito.");
  }

  const document = parser.parse(xml) as Record<string, unknown>;
  const nfeProc = document.nfeProc as Record<string, unknown> | undefined;
  const nfe = (nfeProc?.NFe ?? document.NFe) as Record<string, unknown> | undefined;
  const info = nfe?.infNFe as Record<string, unknown> | undefined;
  if (!info) throw new Error("O arquivo não contém uma NF-e válida.");

  const ide = (info.ide ?? {}) as Record<string, unknown>;
  const issuer = parseParty(info.emit, "enderEmit");
  const recipient = parseParty(info.dest, "enderDest");
  const rawDetails = Array.isArray(info.det) ? info.det : [info.det];
  const items: ParsedNfeItem[] = rawDetails.filter(Boolean).map((detailValue, index) => {
    const detail = detailValue as Record<string, unknown>;
    const product = (detail.prod ?? {}) as Record<string, unknown>;
    const tax = (detail.imposto ?? {}) as Record<string, unknown>;
    const pisGroup = firstObjectValue(tax.PIS);
    const cofinsGroup = firstObjectValue(tax.COFINS);
    const icmsGroup = firstObjectValue(tax.ICMS);

    return {
      itemNumber: Number(detail["@_nItem"]) || index + 1,
      productCode: textValue(product.cProd) ?? String(index + 1),
      productDescription: textValue(product.xProd) ?? "Produto sem descrição",
      ncm: textValue(product.NCM) ?? "",
      cfop: textValue(product.CFOP),
      cest: textValue(product.CEST),
      pisCst: textValue(pisGroup?.CST),
      cofinsCst: textValue(cofinsGroup?.CST),
      icmsCst: textValue(icmsGroup?.CST ?? icmsGroup?.CSOSN),
    };
  });

  const rawId = textValue(info["@_Id"]);
  const rawDate = textValue(ide.dhEmi ?? ide.dEmi);
  const parsedDate = rawDate ? new Date(rawDate) : null;
  const rawCompetence = rawDate?.match(/^(\d{4})-(\d{2})/)?.slice(1).join("-") ?? null;
  const protocol = (nfeProc?.protNFe ?? {}) as Record<string, unknown>;
  const protocolInfo = (protocol.infProt ?? {}) as Record<string, unknown>;
  const key = rawId?.replace(/^NFe/, "") ?? textValue(protocolInfo.chNFe);

  return {
    key,
    issueDate: parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null,
    issueDateRaw: rawDate,
    competence: rawCompetence && /^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/.test(rawCompetence)
      ? rawCompetence
      : null,
    declaredOperationType: textValue(ide.tpNF) === "0" ? OperationType.ENTRY : OperationType.EXIT,
    issuer,
    recipient,
    items,
  };
};
