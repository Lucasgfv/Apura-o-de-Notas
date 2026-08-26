import {
  CfopCheckStatus,
  IcmsTaxCodeType,
  OperationType,
  ProductDestination,
  ProductOwnership,
  type CfopReference,
  type MgStReference,
} from "@prisma/client";
import type { CfopIssue, ParsedNfe, ParsedNfeItem } from "../types/analysis.js";

const SOURCES = {
  MOC: {
    title: "MOC 7.0 da NF-e — leiaute e regras de validação",
    url: "https://www.confaz.fazenda.gov.br/legislacao/arquivo-manuais/moc7-anexo-i-leiaute-e-rv.pdf",
    version: "MOC 7.0",
  },
  CFOP: {
    title: "Tabela oficial de CFOP da NF-e",
    url: "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=4kyLWvNwhBY=",
    version: "IT 2023.002 v2.00 — 25/08/2026",
  },
  MG_ST: {
    title: "Anexo VII do RICMS/MG",
    url: "https://www.fazenda.mg.gov.br/empresas/legislacao_tributaria/ricms2023/anexovii2023.pdf",
    version: "Atualizado até o Decreto 49.221/2026",
  },
  STF_DIFAL: {
    title: "ADI 5464 — STF",
    url: "https://portal.stf.jus.br/peticaoInicial/verPeticaoInicial.asp?base=ADI&numProcesso=5464",
    version: "Consulta processual",
  },
} as const;

type TaxPosture = "NORMAL" | "ST_DUE" | "ST_PREVIOUSLY_RETAINED" | "AMBIGUOUS";

export type CfopValidationInput = {
  item: ParsedNfeItem;
  parsed: ParsedNfe;
  operationType: OperationType;
  clientState: string | null;
  clientActivities: Array<{ cnae: string }>;
  destination: ProductDestination | null;
  ownership: ProductOwnership;
  cfopReferences: CfopReference[];
  mgStReferences: MgStReference[];
};

export type CfopValidationResult = {
  suggestedBookkeepingCfop: string | null;
  cfopStatus: CfopCheckStatus;
  destination: ProductDestination | null;
  ownership: ProductOwnership;
  cfopIssues: CfopIssue[];
};

const issue = (
  ruleId: string,
  check: CfopIssue["check"],
  severity: CfopIssue["severity"],
  message: string,
  source: CfopIssue["source"],
  details: Pick<CfopIssue, "current" | "expected"> = {},
): CfopIssue => ({ ruleId, check, severity, message, source, ...details });

const hasPositive = (...values: Array<number | null>) => values.some((value) => (value ?? 0) > 0);

export const deriveTaxPosture = (item: ParsedNfeItem): TaxPosture => {
  const code = item.icmsTaxCode;
  if (item.icmsTaxCodeType === IcmsTaxCodeType.CST) {
    if (code === "60" || hasPositive(item.icmsStRetainedBase, item.icmsStRetainedAmount)) return "ST_PREVIOUSLY_RETAINED";
    if (["10", "30", "70"].includes(code ?? "") || hasPositive(item.icmsStBase, item.icmsStAmount)) return "ST_DUE";
    if (code === "90") return hasPositive(item.icmsStBase, item.icmsStAmount) ? "ST_DUE" : "AMBIGUOUS";
    return "NORMAL";
  }
  if (item.icmsTaxCodeType === IcmsTaxCodeType.CSOSN) {
    if (code === "500" || hasPositive(item.icmsStRetainedBase, item.icmsStRetainedAmount)) return "ST_PREVIOUSLY_RETAINED";
    if (["201", "202", "203"].includes(code ?? "") || hasPositive(item.icmsStBase, item.icmsStAmount)) return "ST_DUE";
    if (code === "900") return hasPositive(item.icmsStBase, item.icmsStAmount) ? "ST_DUE" : "AMBIGUOUS";
    return "NORMAL";
  }
  return hasPositive(item.icmsStRetainedBase, item.icmsStRetainedAmount)
    ? "ST_PREVIOUSLY_RETAINED"
    : hasPositive(item.icmsStBase, item.icmsStAmount)
      ? "ST_DUE"
      : "AMBIGUOUS";
};

const statusFromIssues = (issues: CfopIssue[]): CfopCheckStatus => {
  if (issues.some((entry) => entry.severity === "ERROR")) return CfopCheckStatus.DIVERGENTE;
  if (issues.some((entry) => entry.severity === "PENDING_CONTEXT")) return CfopCheckStatus.CONTEXTO_PENDENTE;
  if (issues.some((entry) => entry.severity === "WARNING")) return CfopCheckStatus.ALERTA;
  return CfopCheckStatus.CORRETO;
};

const expectedBookkeepingCfop = (
  destination: ProductDestination,
  interstate: boolean,
  withSt: boolean,
): string | null => {
  const prefix = interstate ? "2" : "1";
  const suffixes: Partial<Record<ProductDestination, [string, string]>> = {
    [ProductDestination.RESALE]: ["102", "403"],
    [ProductDestination.INDUSTRIALIZATION]: ["101", "401"],
    [ProductDestination.USE_CONSUMPTION]: ["556", "407"],
    [ProductDestination.FIXED_ASSET]: ["551", "406"],
  };
  const suffix = suffixes[destination]?.[withSt ? 1 : 0];
  return suffix ? `${prefix}${suffix}` : null;
};

const expectedOwnership = (cfop: string): ProductOwnership | null => {
  if (["5101", "6101", "6107", "5401", "6401", "7101"].includes(cfop)) return ProductOwnership.OWN_PRODUCTION;
  if (["5102", "6102", "6108", "5403", "6403", "5405", "6404", "7102"].includes(cfop)) return ProductOwnership.THIRD_PARTY;
  return null;
};

const validAt = (row: { validFrom: Date; validTo: Date | null }, at: Date) =>
  row.validFrom <= at && (!row.validTo || row.validTo >= at);

const validateMgSt = (input: CfopValidationInput, at: Date, issues: CfopIssue[]) => {
  const issuerState = input.parsed.issuer.state?.toUpperCase() ?? null;
  const recipientState = input.parsed.recipient.state?.toUpperCase() ?? null;
  if (issuerState !== "MG" && recipientState !== "MG" && input.clientState?.toUpperCase() !== "MG") return;

  const ncm = input.item.ncm.replace(/\D/g, "");
  const cest = input.item.cest?.replace(/\D/g, "") ?? null;
  const ncmRows = input.mgStReferences.filter((row) => validAt(row, at) && ncm.startsWith(row.ncmPattern));
  if (!ncmRows.length) {
    issues.push(issue("MG-ST-COVERAGE", "MG_ST", "PENDING_CONTEXT", "A referência mineira desta versão não cobre semanticamente este NCM; revise o Anexo VII antes de concluir sobre ST.", SOURCES.MG_ST));
    return;
  }

  const exactRows = cest ? ncmRows.filter((row) => row.cest === cest) : [];
  if (!cest || !exactRows.length) {
    issues.push(issue(
      "MG-ST-NCM-CEST",
      "MG_ST",
      "PENDING_CONTEXT",
      cest ? "O NCM aparece no Anexo VII/MG, mas o CEST informado não corresponde às linhas cobertas pela referência." : "O NCM aparece no Anexo VII/MG, mas é necessário informar o CEST para identificar a mercadoria e a embalagem.",
      SOURCES.MG_ST,
      { current: cest ?? "CEST ausente", expected: [...new Set(ncmRows.map((row) => row.cest))] },
    ));
    return;
  }

  const counterpartState = issuerState === "MG" ? recipientState : issuerState;
  const inScope = exactRows.some((row) => counterpartState && row.originStates.includes(counterpartState));
  if (!inScope) {
    issues.push(issue("MG-ST-SCOPE", "MG_ST", "PENDING_CONTEXT", "NCM e CEST foram encontrados, porém a UF da contraparte não está no âmbito desta regra mineira. É necessária revisão do protocolo aplicável.", SOURCES.MG_ST, { current: counterpartState ?? "UF ausente" }));
    return;
  }

  const posture = deriveTaxPosture(input.item);
  if (posture === "NORMAL") {
    issues.push(issue("MG-ST-TAX", "MG_ST", "WARNING", "NCM, CEST, UF e vigência indicam enquadramento no Anexo VII/MG, mas o item não apresenta postura tributária de ST.", SOURCES.MG_ST, { current: input.item.icmsTaxCode ?? "sem CST/CSOSN", expected: ["ST a confirmar"] }));
  }
};

export const validateCfopItem = (input: CfopValidationInput): CfopValidationResult => {
  const issues: CfopIssue[] = [];
  const cfop = input.item.cfop?.replace(/\D/g, "") ?? "";
  const at = input.parsed.issueDate ?? new Date();
  const prefix = Number(cfop[0]);
  const official = input.cfopReferences.find((row) => row.code === cfop && validAt(row, at));

  if (!/^\d{4}$/.test(cfop) || ![1, 2, 3, 5, 6, 7].includes(prefix)) {
    issues.push(issue("CFOP-FORMAT", "EXISTENCE_DIRECTION", "ERROR", "O CFOP do XML deve ter quatro dígitos e iniciar por 1, 2, 3, 5, 6 ou 7.", SOURCES.CFOP, { current: input.item.cfop ?? "ausente" }));
  } else if (!official) {
    issues.push(issue("CFOP-SEMANTIC-COVERAGE", "EXISTENCE_DIRECTION", "PENDING_CONTEXT", "O código é estruturalmente válido, mas não pertence às famílias com validação semântica desta versão. Consulte a tabela oficial antes de confirmar.", SOURCES.CFOP, { current: cfop }));
  }

  const declaredExit = input.parsed.declaredOperationType === OperationType.EXIT;
  const prefixIsExit = [5, 6, 7].includes(prefix);
  if (/^\d{4}$/.test(cfop) && declaredExit !== prefixIsExit) {
    issues.push(issue("CFOP-DIRECTION", "EXISTENCE_DIRECTION", "ERROR", "A direção indicada pelo primeiro dígito do CFOP diverge do tpNF do XML.", SOURCES.MOC, { current: `CFOP ${cfop} / tpNF ${declaredExit ? "1" : "0"}`, expected: [declaredExit ? "CFOP iniciado por 5, 6 ou 7" : "CFOP iniciado por 1, 2 ou 3"] }));
  }

  const idDest = input.parsed.destinationIndicator;
  const geographyPrefixes: Record<string, number[]> = { "1": [1, 5], "2": [2, 6], "3": [3, 7] };
  if (idDest && geographyPrefixes[idDest] && !geographyPrefixes[idDest]!.includes(prefix)) {
    issues.push(issue("CFOP-GEOGRAPHY", "GEOGRAPHY", "ERROR", "O primeiro dígito do CFOP diverge do indicador de destino da NF-e.", SOURCES.MOC, { current: `CFOP ${cfop} / idDest ${idDest}`, expected: geographyPrefixes[idDest]!.map(String) }));
  } else if (!idDest) {
    issues.push(issue("CFOP-GEOGRAPHY-CONTEXT", "GEOGRAPHY", "PENDING_CONTEXT", "O XML não informa idDest; a abrangência geográfica precisa ser revisada.", SOURCES.MOC));
  }

  const issuerState = input.parsed.issuer.state;
  const recipientState = input.parsed.recipient.state;
  if (issuerState && recipientState && issuerState !== "EX" && recipientState !== "EX" && idDest !== "3") {
    const interstateByUf = issuerState !== recipientState;
    const interstateByCfop = [2, 6].includes(prefix);
    if (interstateByUf !== interstateByCfop) {
      issues.push(issue("CFOP-UF-CHECK", "GEOGRAPHY", "WARNING", "As UFs das partes não confirmam a abrangência indicada pelo CFOP. Situações como entrega em local diverso exigem revisão humana.", SOURCES.MOC, { current: `${issuerState} → ${recipientState}` }));
    }
  }

  const posture = deriveTaxPosture(input.item);
  const dueCodes = ["5401", "5403", "6401", "6403"];
  const retainedCodes = ["5405", "6404"];
  const normalCodes = ["5101", "5102", "6101", "6102", "6107", "6108", "7101", "7102"];
  if (dueCodes.includes(cfop) && posture !== "ST_DUE") {
    issues.push(issue("CFOP-ST-SUBSTITUTE", "TAX_COMPATIBILITY", posture === "AMBIGUOUS" ? "PENDING_CONTEXT" : "ERROR", "O CFOP indica ST na condição de substituto, mas CST/CSOSN e valores não confirmam essa postura.", SOURCES.CFOP, { current: input.item.icmsTaxCode ?? "ausente", expected: ["CST 10/30/70", "CSOSN 201/202/203", "valores de ST"] }));
  }
  if (retainedCodes.includes(cfop) && posture !== "ST_PREVIOUSLY_RETAINED") {
    issues.push(issue("CFOP-ST-RETAINED", "TAX_COMPATIBILITY", posture === "AMBIGUOUS" ? "PENDING_CONTEXT" : "ERROR", "O CFOP indica imposto retido anteriormente, mas CST/CSOSN e valores retidos não confirmam essa postura.", SOURCES.CFOP, { current: input.item.icmsTaxCode ?? "ausente", expected: ["CST 60", "CSOSN 500", "valores de ST retida"] }));
  }
  if (normalCodes.includes(cfop) && ["ST_DUE", "ST_PREVIOUSLY_RETAINED"].includes(posture)) {
    issues.push(issue("CFOP-NORMAL-WITH-ST", "TAX_COMPATIBILITY", "WARNING", "O CFOP pertence a uma família de venda normal, mas o item apresenta CST/CSOSN ou valores de ST.", SOURCES.CFOP, { current: input.item.icmsTaxCode ?? "valores ST", expected: ["revisar família 5401/5403/5405 ou 6401/6403/6404"] }));
  }

  if (["6101", "6102"].includes(cfop) && input.parsed.finalConsumer === true && input.parsed.recipientIeIndicator === "9") {
    issues.push(issue("CFOP-FINAL-NONCONTRIBUTOR", "RECIPIENT", "WARNING", "Venda interestadual marcada como consumidor final não contribuinte usa família 6101/6102. Avalie 6107/6108 conforme a origem do produto; DIFAL não é acionado automaticamente.", SOURCES.STF_DIFAL, { current: cfop, expected: [cfop === "6101" ? "6107" : "6108"] }));
  }
  if (["6107", "6108"].includes(cfop) && !(input.parsed.finalConsumer === true && input.parsed.recipientIeIndicator === "9")) {
    issues.push(issue("CFOP-NONCONTRIBUTOR-CONTEXT", "RECIPIENT", "WARNING", "O CFOP é destinado a não contribuinte, mas indFinal/indIEDest não confirmam integralmente esse contexto.", SOURCES.MOC, { current: `indFinal ${input.parsed.finalConsumer === null ? "ausente" : input.parsed.finalConsumer ? "1" : "0"} / indIEDest ${input.parsed.recipientIeIndicator ?? "ausente"}` }));
  }

  const cfopOwnership = expectedOwnership(cfop);
  if (cfopOwnership && input.ownership === ProductOwnership.UNKNOWN) {
    issues.push(issue("CFOP-OWNERSHIP-CONTEXT", "OWNERSHIP", "PENDING_CONTEXT", "Confirme se o produto é de produção própria ou adquirido de terceiros.", SOURCES.CFOP, { expected: ["produção própria", "terceiros"] }));
  } else if (cfopOwnership && input.ownership !== cfopOwnership) {
    issues.push(issue("CFOP-OWNERSHIP", "OWNERSHIP", "WARNING", "A natureza confirmada do produto diverge da família própria/terceiros do CFOP.", SOURCES.CFOP, { current: input.ownership, expected: [cfopOwnership] }));
  }
  if (input.ownership === ProductOwnership.OWN_PRODUCTION && input.clientActivities.length && !input.clientActivities.some(({ cnae }) => /^(?:0[5-9]|[12]\d|3[0-3])/.test(cnae))) {
    issues.push(issue("CNAE-OWNERSHIP", "OWNERSHIP", "WARNING", "Os CNAEs cadastrados não trazem evidência industrial/extrativa para produção própria. CNAE é apenas indício e não substitui a confirmação do produto.", SOURCES.CFOP));
  }

  validateMgSt(input, at, issues);

  let suggestedBookkeepingCfop: string | null = null;
  if (input.operationType === OperationType.ENTRY) {
    if (idDest === "3" || prefix === 7) {
      issues.push(issue("BOOKKEEPING-EXTERIOR", "BOOKKEEPING", "PENDING_CONTEXT", "Operações com o exterior ficam para escrituração manual nesta versão.", SOURCES.CFOP));
    } else if (!input.destination) {
      issues.push(issue("BOOKKEEPING-DESTINATION", "BOOKKEEPING", "PENDING_CONTEXT", "Informe a destinação do produto para sugerir o CFOP de escrituração da entrada.", SOURCES.CFOP, { expected: ["revenda", "industrialização", "uso/consumo", "ativo imobilizado"] }));
    } else if (input.destination === ProductDestination.OTHER) {
      issues.push(issue("BOOKKEEPING-OTHER", "BOOKKEEPING", "PENDING_CONTEXT", "A destinação 'outro' exige definição manual do CFOP de escrituração.", SOURCES.CFOP));
    } else {
      suggestedBookkeepingCfop = expectedBookkeepingCfop(input.destination, idDest === "2" || prefix === 6, posture === "ST_DUE" || posture === "ST_PREVIOUSLY_RETAINED");
      if (suggestedBookkeepingCfop) {
        issues.push(issue("BOOKKEEPING-SUGGESTION", "BOOKKEEPING", "INFO", "Sugestão de CFOP de entrada gerada a partir da destinação, abrangência geográfica e postura de ST. Requer confirmação humana.", SOURCES.CFOP, { expected: [suggestedBookkeepingCfop] }));
      }
    }
  }

  return {
    suggestedBookkeepingCfop,
    cfopStatus: statusFromIssues(issues),
    destination: input.destination,
    ownership: input.ownership,
    cfopIssues: issues,
  };
};
