export type OperationType = "ENTRY" | "EXIT";
export type AppView = "ANALYSIS" | "ASSESSMENTS" | "MEMORY" | "REFERENCES" | "SETTINGS" | "HELP";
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
    scope: "CLIENT";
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
  pisCofinsRegime: "SIMPLES_NACIONAL";
  primaryState: string | null;
};

export type DecisionRequest = {
  decision: "CONFIRM" | "REJECT" | "EDIT";
  ncm?: string;
  pisCst?: string;
  cofinsCst?: string;
  hasSt?: boolean;
  note?: string;
};

export type FiscalMemory = {
  id: string;
  normalizedDescription: string;
  standardNcm: string;
  standardPisCst: string;
  standardCofinsCst: string;
  hasSt: boolean;
  source: SuggestionSource;
  confidence: number;
  updatedAt: string;
};

export type ReferenceSummary = { ncm: number; cstPis: number; cstCofins: number; version: string };

export type NcmReference = {
  code: string;
  formattedCode: string;
  description: string;
  fullDescription: string;
  validFrom: string;
  validTo: string;
  legalActType: string;
  legalActNumber: string;
  legalActYear: number | null;
  sourceVersion: string;
};

export type AppSettings = {
  taxRegime: "SIMPLES_NACIONAL";
  aiEnabled: boolean;
  aiModel: string;
  maxXmlFiles: number;
  maxXmlSizeMb: number;
  humanValidationRequired: boolean;
};

export type AssessmentSessionSummary = {
  id: string;
  clientId: string;
  competence: string;
  createdAt: string;
  updatedAt: string;
  client: Client;
  counts: { imports: number; items: number };
};

export type SessionImport = {
  id: string;
  fileName: string;
  nfeKey: string | null;
  issueDate: string | null;
  issuerCnpj: string | null;
  recipientCnpj: string | null;
  operationType: OperationType;
  itemCount: number;
  status: string;
};

export type AssessmentSessionDetail = Omit<AssessmentSessionSummary, "counts"> & {
  imports: SessionImport[];
  items: AssessmentItem[];
};

export type DetectedParty = {
  cnpj: string | null;
  legalName: string | null;
  state: string | null;
  validCnpj: boolean;
};

export type ClientDetection = {
  fileName: string;
  issuer: DetectedParty;
  recipient: DetectedParty;
  suggestedCompetence: string | null;
  nfeKey: string | null;
};

export type BatchImportResult = {
  processed: AssessmentItem[];
  rejected: Array<{
    fileName: string;
    code: "COMPANY_MISMATCH" | "COMPETENCE_MISMATCH" | "INVALID_NFE" | "PROCESSING_FAILED";
    message: string;
    detectedCnpj?: string;
    detectedCompetence?: string;
  }>;
  duplicates: Array<{
    fileName: string;
    nfeKey: string;
    existingSessionId: string;
    existingCompetence: string;
  }>;
  summary: {
    received: number;
    processedFiles: number;
    rejectedFiles: number;
    duplicateFiles: number;
    processedItems: number;
  };
};
