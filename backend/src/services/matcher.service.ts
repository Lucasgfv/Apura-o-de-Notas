import { Prisma, type ProductMemory } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { normalizeDescription } from "./normalization.service.js";

export type MemoryMatch = ProductMemory & {
  similarity: number;
  scope: "CLIENT";
};

export class MatcherService {
  async find(clientId: string, description: string): Promise<MemoryMatch | null> {
    const normalized = normalizeDescription(description);
    const clientMatch = await prisma.productMemory.findUnique({
      where: { clientId_normalizedDescription: { clientId, normalizedDescription: normalized } },
    });
    if (clientMatch) return { ...clientMatch, similarity: 1, scope: "CLIENT" };

    const rows = await prisma.$queryRaw<Array<ProductMemory & { similarity: number }>>(Prisma.sql`
      SELECT *, similarity("normalizedDescription", ${normalized})::float8 AS similarity
      FROM "ProductMemory"
      WHERE "clientId" = CAST(${clientId} AS uuid)
        AND similarity("normalizedDescription", ${normalized}) >= 0.90
      ORDER BY similarity DESC
      LIMIT 1
    `);
    const fuzzy = rows[0];
    if (!fuzzy) return null;
    return { ...fuzzy, scope: "CLIENT" };
  }
}
