import type { ItemStatus, OperationType, SuggestionSource } from "@prisma/client";

export type ParsedNfeItem = {
  itemNumber: number;
  productCode: string;
  productDescription: string;
  ncm: string;
  cfop: string | null;
  cest: string | null;
  pisCst: string | null;
  cofinsCst: string | null;
  icmsCst: string | null;
};

export type ParsedNfe = {
  key: string | null;
  issueDate: Date | null;
  operationType: OperationType;
  items: ParsedNfeItem[];
};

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

export type AnalyzedItem = ParsedNfeItem & {
  normalizedDescription: string;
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

export type AssessmentItemDto = {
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

