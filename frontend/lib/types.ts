export type OperationType = "ENTRY" | "EXIT";
export type ItemStatus = "CORRECT" | "DIVERGENT" | "INVALID_NCM" | "REVIEW" | "MANUAL_ADJUSTED" | "REJECTED";
export type SuggestionSource = "OFFICIAL" | "HISTORY_EXACT" | "HISTORY_FUZZY" | "AI" | "MANUAL" | "UNRESOLVED";

export type Evidence = {
  officialNcm?: {
    code: string;
    formattedCode: string;
    description: string;
    fullDescription: string;
    validFrom: string;
    validTo: string;
    legalAct: string;
    sourceVersion: string;
  };
  matchedMemory?: {
    id: string;
    normalizedDescription: string;
    similarity: number;
    scope: "CLIENT" | "GLOBAL";
  };
  ai?: {
    model: string;
    responseId?: string;
    reason: string;
  };
  warnings: string[];
};

export type AssessmentItem = {
  id: string;
  importId: string;
  itemNumber: number;
  productCode: string;
  productDescription: string;
  operationType: OperationType;
  cfop: string | null;
  cest: string | null;
  ncmXml: string;
  pisCstXml: string | null;
  cofinsCstXml: string | null;
  icmsCstXml: string | null;
  suggestedNcm: string | null;
  suggestedPisCst: string | null;
  suggestedCofinsCst: string | null;
  suggestedHasSt: boolean | null;
  status: ItemStatus;
  source: SuggestionSource;
  confidence: number | null;
  divergenceReason: string | null;
  evidence: Evidence;
};

export type Client = {
  id: string;
  cnpj: string;
  legalName: string;
  taxRegime: "SIMPLES_NACIONAL" | "LUCRO_PRESUMIDO" | "LUCRO_REAL";
  pisCofinsRegime: "CUMULATIVE" | "NON_CUMULATIVE" | "MIXED";
  primaryState: string | null;
};

