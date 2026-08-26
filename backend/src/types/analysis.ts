import type {
  CfopCheckStatus,
  IcmsTaxCodeType,
  ItemStatus,
  OperationType,
  ProductDestination,
  ProductOwnership,
  SuggestionSource,
} from "@prisma/client";

export type CfopIssueSeverity = "INFO" | "WARNING" | "ERROR" | "PENDING_CONTEXT";

export type CfopIssue = {
  ruleId: string;
  check: "EXISTENCE_DIRECTION" | "GEOGRAPHY" | "TAX_COMPATIBILITY" | "RECIPIENT" | "OWNERSHIP" | "MG_ST" | "BOOKKEEPING";
  severity: CfopIssueSeverity;
  message: string;
  current?: string;
  expected?: string[];
  source: { title: string; url: string; version: string };
};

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
  icmsOrigin: string | null;
  icmsTaxCode: string | null;
  icmsTaxCodeType: IcmsTaxCodeType;
  icmsStBase: number | null;
  icmsStAmount: number | null;
  icmsStRetainedBase: number | null;
  icmsStRetainedAmount: number | null;
};

export type NfeParty = {
  cnpj: string | null;
  legalName: string | null;
  state: string | null;
  stateRegistration: string | null;
};

export type ParsedNfe = {
  key: string | null;
  issueDate: Date | null;
  issueDateRaw: string | null;
  competence: string | null;
  declaredOperationType: OperationType;
  destinationIndicator: string | null;
  invoicePurpose: string | null;
  finalConsumer: boolean | null;
  recipientIeIndicator: string | null;
  issuerCrt: string | null;
  issuer: NfeParty;
  recipient: NfeParty;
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
    scope: "CLIENT";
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
  cfopXml: string | null;
  cest: string | null;
  ncmXml: string;
  pisCstXml: string | null;
  cofinsCstXml: string | null;
  icmsCstXml: string | null;
  icmsOrigin: string | null;
  icmsTaxCode: string | null;
  icmsTaxCodeType: IcmsTaxCodeType;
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
