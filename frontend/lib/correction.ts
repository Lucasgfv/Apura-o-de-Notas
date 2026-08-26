import type { DecisionRequest } from "./types";

export type CorrectionDraft = {
  ncm: string;
  pisCst: string;
  cofinsCst: string;
  hasSt: "" | "true" | "false";
  note: string;
};

export const buildCorrectionRequest = (draft: CorrectionDraft): { request?: DecisionRequest; error?: string } => {
  const ncm = draft.ncm.replace(/\D/g, "");
  const pisCst = draft.pisCst.replace(/\D/g, "");
  const cofinsCst = draft.cofinsCst.replace(/\D/g, "");
  if (ncm.length !== 8) return { error: "Informe um NCM com exatamente 8 dígitos." };
  if (pisCst.length !== 2) return { error: "Informe um CST PIS com exatamente 2 dígitos." };
  if (cofinsCst.length !== 2) return { error: "Informe um CST COFINS com exatamente 2 dígitos." };

  return {
    request: {
      decision: "EDIT",
      ncm,
      pisCst,
      cofinsCst,
      ...(draft.hasSt ? { hasSt: draft.hasSt === "true" } : {}),
      ...(draft.note.trim() ? { note: draft.note.trim() } : {}),
    },
  };
};
