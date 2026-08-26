export type OperationType = "ENTRY" | "EXIT";
export type AppView = "ANALYSIS" | "ASSESSMENTS" | "MEMORY" | "REFERENCES" | "SETTINGS" | "HELP";
export type ItemStatus = "CORRECT" | "DIVERGENT" | "INVALID_NCM" | "REVIEW" | "MANUAL_ADJUSTED" | "REJECTED";
export type SuggestionSource = "OFFICIAL" | "HISTORY_EXACT" | "HISTORY_FUZZY" | "AI" | "MANUAL" | "UNRESOLVED";
export type CfopCheckStatus = "CORRETO" | "ALERTA" | "DIVERGENTE" | "CONTEXTO_PENDENTE";
export type ProductDestination = "RESALE" | "INDUSTRIALIZATION" | "USE_CONSUMPTION" | "FIXED_ASSET" | "OTHER";
export type ProductOwnership = "OWN_PRODUCTION" | "THIRD_PARTY" | "UNKNOWN";
export type CfopIssue = {
  ruleId: string;
  check: "EXISTENCE_DIRECTION" | "GEOGRAPHY" | "TAX_COMPATIBILITY" | "RECIPIENT" | "OWNERSHIP" | "MG_ST" | "BOOKKEEPING";
  severity: "INFO" | "WARNING" | "ERROR" | "PENDING_CONTEXT";
  message: string;
  current?: string;
  expected?: string[];
  source: { title: string; url: string; version: string };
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
  cfopXml: string | null;
  cest: string | null;
  ncmXml: string;
  pisCstXml: string | null;
  cofinsCstXml: string | null;
  icmsCstXml: string | null;
  icmsOrigin: string | null;
  icmsTaxCode: string | null;
  icmsTaxCodeType: "CST" | "CSOSN" | "UNKNOWN";
  icmsStBase: number | null;
  icmsStAmount: number | null;
  icmsStRetainedBase: number | null;
  icmsStRetainedAmount: number | null;
  suggestedNcm: string | null;
  suggestedPisCst: string | null;
  suggestedCofinsCst: string | null;
  suggestedHasSt: boolean | null;
  status: ItemStatus;
  source: SuggestionSource;
  confidence: number | null;
  divergenceReason: string | null;
  evidence: Evidence;
  suggestedBookkeepingCfop: string | null;
  cfopStatus: CfopCheckStatus;
  destination: ProductDestination | null;
  ownership: ProductOwnership;
  cfopIssues: CfopIssue[];
  cfopDecision: { action: string; note: string | null; createdAt: string } | null;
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

export type CfopDecisionRequest = {
  action: "CONFIRM_SUGGESTION" | "KEEP_INFORMED" | "EDIT";
  destination?: ProductDestination | null;
  ownership?: ProductOwnership;
  bookkeepingCfop?: string;
  note?: string;
};

export type FiscalMemory = {
  id: string;
  normalizedDescription: string;
  standardNcm: string | null;
  standardPisCst: string | null;
  standardCofinsCst: string | null;
  hasSt: boolean | null;
  source: SuggestionSource;
  confidence: number | null;
  destination: ProductDestination | null;
  ownership: ProductOwnership;
  updatedAt: string;
};

export type ReferenceSummary = { ncm: number; cstPis: number; cstCofins: number; cfop: number; mgSt: number; version: string };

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

export type CfopReference = {
  id: string;
  code: string;
  description: string;
  direction: "ENTRY" | "EXIT";
  geographicScope: "INTERNAL" | "INTERSTATE" | "EXTERIOR";
  validFrom: string;
  validTo: string | null;
  sourceVersion: string;
  sourceUrl: string;
  sourceSha256: string;
};

export type ClientActivity = { id: string; clientId: string; cnae: string; description: string | null; isPrimary: boolean };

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
  enriched: AssessmentItem[];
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
    enrichedFiles: number;
  };
};
