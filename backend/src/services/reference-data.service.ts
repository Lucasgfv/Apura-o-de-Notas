import { ContributionType, Prisma, type CfopReference, type NcmReference } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { normalizeDescription, normalizeNcm } from "./normalization.service.js";

export type NcmSuggestion = NcmReference & { score: number };

export class ReferenceDataService {
  async findValidNcm(value: string, at: Date): Promise<NcmReference | null> {
    const code = normalizeNcm(value);
    if (code.length !== 8) return null;

    return prisma.ncmReference.findFirst({
      where: {
        code,
        validFrom: { lte: at },
        validTo: { gte: at },
      },
    });
  }

  async findNcmSuggestion(description: string, at: Date): Promise<NcmSuggestion | null> {
    const normalized = normalizeDescription(description);
    if (normalized.length < 3) return null;

    const rows = await prisma.$queryRaw<NcmSuggestion[]>(Prisma.sql`
      SELECT
        "code", "formattedCode", "description", "fullDescription",
        "normalizedDescription", "validFrom", "validTo", "legalActType",
        "legalActNumber", "legalActYear", "sourceVersion", "createdAt",
        similarity("normalizedDescription", ${normalized})::float8 AS score
      FROM "NcmReference"
      WHERE "validFrom" <= ${at} AND "validTo" >= ${at}
      ORDER BY "normalizedDescription" <-> ${normalized}
      LIMIT 1
    `);
    return rows[0] ?? null;
  }

  async isValidCst(contribution: ContributionType, code: string | null, at: Date): Promise<boolean> {
    if (!code || !/^\d{2}$/.test(code)) return false;
    const row = await prisma.cstReference.findFirst({
      where: {
        contribution,
        code,
        OR: [
          { validFrom: null },
          { validFrom: { lte: at } },
        ],
        AND: [
          {
            OR: [
              { validTo: null },
              { validTo: { gte: at } },
            ],
          },
        ],
      },
    });
    return Boolean(row);
  }

  async findValidCfop(value: string, at: Date): Promise<CfopReference | null> {
    const code = value.replace(/\D/g, "");
    if (code.length !== 4) return null;
    return prisma.cfopReference.findFirst({
      where: {
        code,
        validFrom: { lte: at },
        OR: [{ validTo: null }, { validTo: { gte: at } }],
      },
      orderBy: { validFrom: "desc" },
    });
  }

  async summary() {
    const [ncm, cstPis, cstCofins, cfop, mgSt] = await Promise.all([
      prisma.ncmReference.count(),
      prisma.cstReference.count({ where: { contribution: ContributionType.PIS } }),
      prisma.cstReference.count({ where: { contribution: ContributionType.COFINS } }),
      prisma.cfopReference.count(),
      prisma.mgStReference.count(),
    ]);

    return { ncm, cstPis, cstCofins, cfop, mgSt, version: "2026-08-25" };
  }
}
