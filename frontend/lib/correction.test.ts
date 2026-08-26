import { describe, expect, it } from "vitest";
import { buildCorrectionRequest } from "./correction";

describe("correção fiscal manual", () => {
  it("normaliza NCM formatado e preserva ST não", () => {
    expect(buildCorrectionRequest({ ncm: "2402.20.00", pisCst: "06", cofinsCst: "06", hasSt: "false", note: "  revisão manual  " })).toEqual({
      request: { decision: "EDIT", ncm: "24022000", pisCst: "06", cofinsCst: "06", hasSt: false, note: "revisão manual" },
    });
  });

  it("bloqueia códigos incompletos", () => {
    expect(buildCorrectionRequest({ ncm: "2402", pisCst: "6", cofinsCst: "06", hasSt: "", note: "" }).error).toContain("8 dígitos");
  });
});
