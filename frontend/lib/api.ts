import type {
  AssessmentSessionDetail,
  AssessmentSessionSummary,
  BatchImportResult,
  Client,
  ClientDetection,
  DecisionRequest,
  FiscalMemory,
  NcmReference,
  ReferenceSummary,
  AppSettings,
} from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3333";

const getError = async (response: Response): Promise<string> => {
  try {
    const body = await response.json() as { error?: string };
    return body.error ?? `Erro HTTP ${response.status}`;
  } catch {
    return `Erro HTTP ${response.status}`;
  }
};

const jsonRequest = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${API_URL}${path}`, init);
  if (!response.ok) throw new Error(await getError(response));
  return response.json() as Promise<T>;
};

export const getClients = (): Promise<Client[]> => jsonRequest("/api/clients");

export const detectClient = async (file: File): Promise<ClientDetection> => {
  const data = new FormData();
  data.append("file", file);
  return jsonRequest("/api/clients/detect", { method: "POST", body: data });
};

export const createClient = (party: { cnpj: string; legalName: string; primaryState: string | null }): Promise<Client> =>
  jsonRequest("/api/clients", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(party),
  });

export const getSessions = (): Promise<AssessmentSessionSummary[]> => jsonRequest("/api/sessions");

export const createSession = (clientId: string, competence: string): Promise<AssessmentSessionSummary> =>
  jsonRequest("/api/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId, competence }),
  });

export const getSession = (sessionId: string): Promise<AssessmentSessionDetail> =>
  jsonRequest(`/api/sessions/${sessionId}`);

export const uploadSessionXmlFiles = async (sessionId: string, files: File[]): Promise<BatchImportResult> => {
  const data = new FormData();
  files.forEach((file) => data.append("files", file));
  return jsonRequest(`/api/sessions/${sessionId}/imports`, { method: "POST", body: data });
};

export const decideItem = async (itemId: string, input: DecisionRequest) =>
  jsonRequest(`/api/items/${itemId}/decision`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

export const getFiscalMemory = (clientId: string): Promise<FiscalMemory[]> =>
  jsonRequest(`/api/clients/${clientId}/memory`);

export const getReferenceSummary = (): Promise<ReferenceSummary> => jsonRequest("/api/references/summary");

export const findNcmReference = (code: string): Promise<{ reference: NcmReference | null }> =>
  jsonRequest(`/api/references/ncm?code=${encodeURIComponent(code)}`);

export const getAppSettings = (): Promise<AppSettings> => jsonRequest("/api/settings");
