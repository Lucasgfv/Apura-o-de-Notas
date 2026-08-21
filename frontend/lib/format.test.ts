import { describe, expect, it } from "vitest";
import { digitsOnly, formatNcm, formatPercent, taxRegimeLabel } from "./format";

describe("formatação da interface", () => {
  it("formata NCM sem alterar códigos inválidos", () => {
    expect(digitsOnly("0401.20.10")).toBe("04012010");
    expect(formatNcm("04012010")).toBe("0401.20.10");
    expect(formatNcm("2202990003")).toBe("2202990003");
    expect(formatNcm(null)).toBe("—");
  });

  it("formata regime e confiança", () => {
    expect(taxRegimeLabel("LUCRO_PRESUMIDO")).toBe("Lucro Presumido");
    expect(formatPercent(0.98)).toBe("98%");
    expect(formatPercent(null)).toBe("—");
  });
});
