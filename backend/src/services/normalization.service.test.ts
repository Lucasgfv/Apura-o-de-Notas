import { describe, expect, it } from "vitest";
import {
  formatNcm,
  isValidCnpj,
  isValidNcmFormat,
  normalizeDescription,
  normalizeCnpj,
  normalizeNcm,
  tokenOverlap,
} from "./normalization.service.js";

describe("normalização fiscal", () => {
  it("normaliza descrições preservando números relevantes", () => {
    expect(normalizeDescription("  Café torrado, 500 g! ")).toBe("CAFE TORRADO 500 G");
  });

  it("normaliza e formata NCM de oito dígitos", () => {
    expect(normalizeNcm("0401.20.10")).toBe("04012010");
    expect(formatNcm("04012010")).toBe("0401.20.10");
    expect(isValidNcmFormat("0401.20.10")).toBe(true);
    expect(isValidNcmFormat("0403.90.00.1")).toBe(false);
  });

  it("mede sobreposição de palavras significativas", () => {
    expect(tokenOverlap("LEITE UHT INTEGRAL", "LEITE LONGA VIDA INTEGRAL")).toBeGreaterThan(0.5);
    expect(tokenOverlap("LEITE UHT", "ÓLEO DE SOJA")).toBe(0);
  });

  it("normaliza e valida os dígitos verificadores do CNPJ", () => {
    expect(normalizeCnpj("11.222.333/0001-81")).toBe("11222333000181");
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("11.111.111/1111-11")).toBe(false);
  });
});
