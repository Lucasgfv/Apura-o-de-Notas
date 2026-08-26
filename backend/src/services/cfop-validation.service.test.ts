import {
  IcmsTaxCodeType,
  OperationType,
  ProductDestination,
  ProductOwnership,
  type CfopReference,
  type MgStReference,
} from "@prisma/client";
import { describe, expect, it } from "vitest";
import type { ParsedNfe, ParsedNfeItem } from "../types/analysis.js";
import { deriveTaxPosture, validateCfopItem } from "./cfop-validation.service.js";

const source = {
  id: "00000000-0000-0000-0000-000000000001",
  description: "Venda de mercadoria adquirida de terceiros",
  direction: "EXIT",
  geographicScope: "INTERSTATE",
  validFrom: new Date("2006-01-01T00:00:00.000Z"),
  validTo: null,
  indNfe: true,
  indDevol: false,
  indRetor: false,
  indAnula: false,
  indRemes: false,
  indComb: 0,
  indExcIbsCbs: false,
  sourceVersion: "teste",
  sourceUrl: "https://example.test",
  sourceSha256: "a".repeat(64),
  createdAt: new Date(),
};

const cfopReference = (code: string): CfopReference => ({ ...source, code });

const item = (overrides: Partial<ParsedNfeItem> = {}): ParsedNfeItem => ({
  itemNumber: 1,
  productCode: "A1",
  productDescription: "Produto teste",
  ncm: "15079090",
  cfop: "6102",
  cest: null,
  pisCst: "01",
  cofinsCst: "01",
  icmsCst: "00",
  icmsOrigin: "0",
  icmsTaxCode: "00",
  icmsTaxCodeType: IcmsTaxCodeType.CST,
  icmsStBase: null,
  icmsStAmount: null,
  icmsStRetainedBase: null,
  icmsStRetainedAmount: null,
  ...overrides,
});

const parsed = (parsedItem: ParsedNfeItem, overrides: Partial<ParsedNfe> = {}): ParsedNfe => ({
  key: "35260811222333000181550010000001231000001234",
  issueDate: new Date("2026-08-20T12:00:00.000Z"),
  issueDateRaw: "2026-08-20T09:00:00-03:00",
  competence: "2026-08",
  declaredOperationType: OperationType.EXIT,
  destinationIndicator: "2",
  invoicePurpose: "1",
  finalConsumer: false,
  recipientIeIndicator: "1",
  issuerCrt: "3",
  issuer: { cnpj: "11222333000181", legalName: "Fornecedor", state: "SP", stateRegistration: "1" },
  recipient: { cnpj: "45723174000110", legalName: "Cliente", state: "RJ", stateRegistration: "2" },
  items: [parsedItem],
  ...overrides,
});

const validate = (parsedItem: ParsedNfeItem, overrides: Partial<Parameters<typeof validateCfopItem>[0]> = {}) => validateCfopItem({
  item: parsedItem,
  parsed: parsed(parsedItem),
  operationType: OperationType.ENTRY,
  clientState: "RJ",
  clientActivities: [],
  destination: ProductDestination.RESALE,
  ownership: ProductOwnership.THIRD_PARTY,
  cfopReferences: [cfopReference(parsedItem.cfop ?? "6102")],
  mgStReferences: [],
  ...overrides,
});

describe("motor de validação CFOP", () => {
  it("gera CFOP de entrada por destino, geografia e ST", () => {
    expect(validate(item()).suggestedBookkeepingCfop).toBe("2102");
    const retained = item({ cfop: "6404", icmsCst: "500", icmsTaxCode: "500", icmsTaxCodeType: IcmsTaxCodeType.CSOSN });
    expect(deriveTaxPosture(retained)).toBe("ST_PREVIOUSLY_RETAINED");
    expect(validate(retained).suggestedBookkeepingCfop).toBe("2403");
    expect(deriveTaxPosture(item({ icmsCst: "203", icmsTaxCode: "203", icmsTaxCodeType: IcmsTaxCodeType.CSOSN }))).toBe("ST_DUE");
  });

  it.each([
    [ProductDestination.RESALE, "1102", "2102", "1403", "2403"],
    [ProductDestination.INDUSTRIALIZATION, "1101", "2101", "1401", "2401"],
    [ProductDestination.USE_CONSUMPTION, "1556", "2556", "1407", "2407"],
    [ProductDestination.FIXED_ASSET, "1551", "2551", "1406", "2406"],
  ])("cobre todos os pares de escrituração para %s", (destination, internalNormal, interstateNormal, internalSt, interstateSt) => {
    const internal = item({ cfop: "5102" });
    const interstate = item({ cfop: "6102" });
    const internalWithSt = item({ cfop: "5405", icmsTaxCode: "60", icmsCst: "60" });
    const interstateWithSt = item({ cfop: "6404", icmsTaxCode: "60", icmsCst: "60" });
    expect(validate(internal, { destination, parsed: parsed(internal, { destinationIndicator: "1", issuer: { cnpj: "1", legalName: "Fornecedor", state: "SP", stateRegistration: "1" }, recipient: { cnpj: "2", legalName: "Cliente", state: "SP", stateRegistration: "2" } }), cfopReferences: [cfopReference("5102")] }).suggestedBookkeepingCfop).toBe(internalNormal);
    expect(validate(interstate, { destination, cfopReferences: [cfopReference("6102")] }).suggestedBookkeepingCfop).toBe(interstateNormal);
    expect(validate(internalWithSt, { destination, parsed: parsed(internalWithSt, { destinationIndicator: "1", issuer: { cnpj: "1", legalName: "Fornecedor", state: "SP", stateRegistration: "1" }, recipient: { cnpj: "2", legalName: "Cliente", state: "SP", stateRegistration: "2" } }), cfopReferences: [cfopReference("5405")] }).suggestedBookkeepingCfop).toBe(internalSt);
    expect(validate(interstateWithSt, { destination, cfopReferences: [cfopReference("6404")] }).suggestedBookkeepingCfop).toBe(interstateSt);
  });

  it("não inventa escrituração sem destinação", () => {
    const result = validate(item(), { destination: null });
    expect(result.suggestedBookkeepingCfop).toBeNull();
    expect(result.cfopStatus).toBe("CONTEXTO_PENDENTE");
    expect(result.cfopIssues).toEqual(expect.arrayContaining([expect.objectContaining({ ruleId: "BOOKKEEPING-DESTINATION" })]));
  });

  it("detecta direção e geografia incompatíveis", () => {
    const wrong = item({ cfop: "1102" });
    const result = validate(wrong, { cfopReferences: [cfopReference("1102")] });
    expect(result.cfopStatus).toBe("DIVERGENTE");
    expect(result.cfopIssues.map((entry) => entry.ruleId)).toEqual(expect.arrayContaining(["CFOP-DIRECTION", "CFOP-GEOGRAPHY"]));
  });

  it("valida NCM, CEST, UF e vigência na regra mineira", () => {
    const beverage = item({ ncm: "22030000", cfop: "6404", cest: "0302103", icmsTaxCode: "00" });
    const mgRow = {
      id: "00000000-0000-0000-0000-000000000002",
      cest: "0302103",
      ncmPattern: "22030000",
      description: "Cerveja em lata",
      segment: "Bebidas",
      scopeCode: "3.1",
      originStates: ["SP", "MG"],
      validFrom: new Date("2023-07-01T00:00:00.000Z"),
      validTo: null,
      sourceVersion: "teste",
      sourceUrl: "https://example.test",
      sourceSha256: "b".repeat(64),
      createdAt: new Date(),
    } satisfies MgStReference;
    const result = validate(beverage, {
      parsed: parsed(beverage, { recipient: { cnpj: "45723174000110", legalName: "Cliente", state: "MG", stateRegistration: "2" } }),
      clientState: "MG",
      mgStReferences: [mgRow],
      cfopReferences: [cfopReference("6404")],
    });
    expect(result.cfopIssues).toEqual(expect.arrayContaining([expect.objectContaining({ ruleId: "MG-ST-TAX", severity: "WARNING" })]));
  });
});
