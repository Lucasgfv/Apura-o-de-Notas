import { OperationType } from "@prisma/client";
import { describe, expect, it } from "vitest";
import type { ParsedNfe } from "../types/analysis.js";
import { validateParsedNfeForSession } from "./session.service.js";

const parsed = (issuer: string | null = "11222333000181", recipient: string | null = "45723174000110", competence = "2026-08"): ParsedNfe => ({
  key: "35260811222333000181550010000001231000001234",
  issueDate: new Date("2026-08-20T10:00:00-03:00"),
  issueDateRaw: "2026-08-20T10:00:00-03:00",
  competence,
  declaredOperationType: OperationType.EXIT,
  issuer: { cnpj: issuer, legalName: "Emitente", state: "SP" },
  recipient: { cnpj: recipient, legalName: "Destinatário", state: "MG" },
  items: [{
    itemNumber: 1,
    productCode: "A1",
    productDescription: "Leite UHT",
    ncm: "04012010",
    cfop: "5102",
    cest: null,
    pisCst: "01",
    cofinsCst: "01",
    icmsCst: "00",
  }],
});

describe("validação de sessão da NF-e", () => {
  it("classifica saída quando a empresa é emitente", () => {
    expect(validateParsedNfeForSession(parsed(), "11222333000181", "2026-08")).toEqual({ valid: true, operationType: OperationType.EXIT });
  });

  it("classifica entrada quando a empresa é destinatária", () => {
    expect(validateParsedNfeForSession(parsed(), "45723174000110", "2026-08")).toEqual({ valid: true, operationType: OperationType.ENTRY });
  });

  it("recusa empresa e competência incompatíveis", () => {
    expect(validateParsedNfeForSession(parsed(), "99887766000105", "2026-08")).toMatchObject({ valid: false, code: "COMPANY_MISMATCH" });
    expect(validateParsedNfeForSession(parsed(), "11222333000181", "2026-07")).toMatchObject({ valid: false, code: "COMPETENCE_MISMATCH", detectedCompetence: "2026-08" });
  });

  it("recusa NF-e sem empresa identificável por CNPJ", () => {
    expect(validateParsedNfeForSession(parsed(null, null), "11222333000181", "2026-08")).toMatchObject({ valid: false, code: "INVALID_NFE" });
  });
});
