import type { AssessmentItem, Client } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3333";

const getError = async (response: Response): Promise<string> => {
  try {
    const body = await response.json() as { error?: string };
    return body.error ?? `Erro HTTP ${response.status}`;
  } catch {
    return `Erro HTTP ${response.status}`;
  }
};

export const getClients = async (): Promise<Client[]> => {
  const response = await fetch(`${API_URL}/api/clients`);
  if (!response.ok) throw new Error(await getError(response));
  return response.json() as Promise<Client[]>;
};

export const uploadXmlFiles = async (clientId: string, files: File[]): Promise<AssessmentItem[]> => {
  const data = new FormData();
  data.append("clientId", clientId);
  files.forEach((file) => data.append("files", file));
  const response = await fetch(`${API_URL}/api/assessments/upload`, { method: "POST", body: data });
  if (!response.ok) throw new Error(await getError(response));
  const result = await response.json() as { items: AssessmentItem[] };
  return result.items;
};

export const decideItem = async (itemId: string, decision: "CONFIRM" | "REJECT") => {
  const response = await fetch(`${API_URL}/api/items/${itemId}/decision`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ decision }),
  });
  if (!response.ok) throw new Error(await getError(response));
  return response.json();
};

