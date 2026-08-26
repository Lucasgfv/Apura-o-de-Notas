import type { AssessmentItem } from "./types";

const evidence = (code: string, formattedCode: string, description: string, fullDescription: string) => ({
  officialNcm: {
    code,
    formattedCode,
    description,
    fullDescription,
    validFrom: "2022-04-01",
    validTo: "9999-12-31",
    legalAct: "Res Camex nº 272/2021",
    sourceVersion: "2026-08-07",
  },
  warnings: [],
});

const legacyDemoItems = [
  {
    id: "demo-leite", importId: "demo", itemNumber: 1, productCode: "001", productDescription: "Leite UHT",
    operationType: "ENTRY", cfop: "1102", cest: null, ncmXml: "04012010", pisCstXml: "98", cofinsCstXml: "49", icmsCstXml: "00",
    suggestedNcm: "04012010", suggestedPisCst: "98", suggestedCofinsCst: "49", suggestedHasSt: false,
    status: "CORRECT", source: "HISTORY_EXACT", confidence: 1, divergenceReason: null,
    evidence: evidence("04012010", "0401.20.10", "Leite UHT (Ultra High Temperature)", "Produtos do reino animal > Leite e laticínios > Leite UHT"),
  },
  {
    id: "demo-oleo", importId: "demo", itemNumber: 2, productCode: "002", productDescription: "Óleo de soja",
    operationType: "ENTRY", cfop: "1102", cest: null, ncmXml: "15079090", pisCstXml: "98", cofinsCstXml: "49", icmsCstXml: "00",
    suggestedNcm: "15079090", suggestedPisCst: "98", suggestedCofinsCst: "49", suggestedHasSt: false,
    status: "CORRECT", source: "HISTORY_EXACT", confidence: 1, divergenceReason: null,
    evidence: evidence("15079090", "1507.90.90", "Outros", "Óleo de soja e respectivas frações > Outros"),
  },
  {
    id: "demo-milho", importId: "demo", itemNumber: 3, productCode: "003", productDescription: "Milho de Pipoca",
    operationType: "ENTRY", cfop: "1102", cest: null, ncmXml: "04039000", pisCstXml: null, cofinsCstXml: null, icmsCstXml: "00",
    suggestedNcm: "10059010", suggestedPisCst: "98", suggestedCofinsCst: "49", suggestedHasSt: null,
    status: "DIVERGENT", source: "AI", confidence: 0.92, divergenceReason: "A descrição pertence ao capítulo de cereais, enquanto o XML informa laticínios.",
    evidence: {
      ...evidence("10059010", "1005.90.10", "Em grão", "Produtos do reino vegetal > Cereais > Milho > Outros > Em grão"),
      warnings: ["Sugestão requer aprovação humana."],
      ai: { model: "gpt-5-mini", reason: "Capítulo diferente entre descrição e NCM do XML." },
    },
  },
  {
    id: "demo-cafe", importId: "demo", itemNumber: 4, productCode: "004", productDescription: "CAFÉ",
    operationType: "ENTRY", cfop: "1102", cest: null, ncmXml: "09012100", pisCstXml: "98", cofinsCstXml: "49", icmsCstXml: "00",
    suggestedNcm: "09012100", suggestedPisCst: "98", suggestedCofinsCst: "49", suggestedHasSt: false,
    status: "CORRECT", source: "HISTORY_EXACT", confidence: 1, divergenceReason: null,
    evidence: evidence("09012100", "0901.21.00", "Não descafeinado", "Café, chá, mate e especiarias > Café torrado > Não descafeinado"),
  },
  {
    id: "demo-agua", importId: "demo", itemNumber: 5, productCode: "005", productDescription: "ÁGUA MINERAL",
    operationType: "ENTRY", cfop: "1403", cest: "0300700", ncmXml: "22011000", pisCstXml: "98", cofinsCstXml: "06", icmsCstXml: "60",
    suggestedNcm: "22011000", suggestedPisCst: "98", suggestedCofinsCst: "06", suggestedHasSt: null,
    status: "REVIEW", source: "OFFICIAL", confidence: 0.88, divergenceReason: "ICMS-ST depende da UF e da operação; requer validação estadual.",
    evidence: { ...evidence("22011000", "2201.10.00", "Águas minerais e águas gaseificadas", "Bebidas > Águas > Águas minerais e águas gaseificadas"), warnings: ["ICMS-ST requer regra estadual configurada."] },
  },
  {
    id: "demo-gatorade", importId: "demo", itemNumber: 6, productCode: "006", productDescription: "GATORADE",
    operationType: "ENTRY", cfop: "1102", cest: null, ncmXml: "2202.99.0003", pisCstXml: null, cofinsCstXml: null, icmsCstXml: null,
    suggestedNcm: "22029900", suggestedPisCst: "98", suggestedCofinsCst: "04", suggestedHasSt: null,
    status: "INVALID_NCM", source: "AI", confidence: 0.9, divergenceReason: "O código do XML possui dígitos extras.",
    evidence: { ...evidence("22029900", "2202.99.00", "Outras", "Bebidas > Outras bebidas não alcoólicas > Outras"), warnings: ["NCM com formato inválido: esperado código de oito dígitos."] },
  },
  {
    id: "demo-cerveja", importId: "demo", itemNumber: 7, productCode: "007", productDescription: "CERVEJA",
    operationType: "ENTRY", cfop: "1403", cest: "0302100", ncmXml: "22030000", pisCstXml: "98", cofinsCstXml: "04", icmsCstXml: "60",
    suggestedNcm: "22030000", suggestedPisCst: "98", suggestedCofinsCst: "04", suggestedHasSt: null,
    status: "CORRECT", source: "HISTORY_EXACT", confidence: 1, divergenceReason: null,
    evidence: evidence("22030000", "2203.00.00", "Cervejas de malte", "Bebidas > Cervejas de malte"),
  },
  {
    id: "demo-refri", importId: "demo", itemNumber: 8, productCode: "008", productDescription: "Refrigerantes",
    operationType: "ENTRY", cfop: "1403", cest: "0301100", ncmXml: "22021000", pisCstXml: "98", cofinsCstXml: "04", icmsCstXml: "60",
    suggestedNcm: "22021000", suggestedPisCst: "98", suggestedCofinsCst: "04", suggestedHasSt: null,
    status: "CORRECT", source: "HISTORY_EXACT", confidence: 1, divergenceReason: null,
    evidence: evidence("22021000", "2202.10.00", "Águas adicionadas de açúcar ou aromatizadas", "Bebidas > Águas adicionadas de açúcar ou aromatizadas"),
  },
];

export const demoItems: AssessmentItem[] = legacyDemoItems.map((item) => ({
  ...item,
  cfopXml: item.cfop,
  icmsOrigin: null,
  icmsTaxCode: item.icmsCstXml,
  icmsTaxCodeType: item.icmsCstXml?.length === 3 ? "CSOSN" : item.icmsCstXml ? "CST" : "UNKNOWN",
  icmsStBase: null,
  icmsStAmount: null,
  icmsStRetainedBase: null,
  icmsStRetainedAmount: null,
  suggestedBookkeepingCfop: item.operationType === "ENTRY" ? item.cfop : null,
  cfopStatus: "CONTEXTO_PENDENTE",
  destination: null,
  ownership: "UNKNOWN",
  cfopIssues: [],
  cfopDecision: null,
})) as AssessmentItem[];
