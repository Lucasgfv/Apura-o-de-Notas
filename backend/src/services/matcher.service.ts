import { Prisma, type ProductMemory } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { normalizeDescription } from "./normalization.service.js";

export type MemoryMatch = ProductMemory & {
  similarity: number;
  scope: "CLIENT" | "GLOBAL";
};

export class MatcherService {
  async find(clientId: string, description: string): Promise<MemoryMatch | null> {
    const normalized = normalizeDescription(description);
    const clientMatch = await prisma.productMemory.findUnique({
      where: { clientId_normalizedDescription: { clientId, normalizedDescription: normalized } },
    });
    if (clientMatch) return { ...clientMatch, similarity: 1, scope: "CLIENT" };

    const globalMatch = await prisma.productMemory.findFirst({
      where: { clientId: null, normalizedDescription: normalized },
    });
    if (globalMatch) return { ...globalMatch, similarity: 1, scope: "GLOBAL" };

    const rows = await prisma.$queryRaw<Array<ProductMemory & { similarity: number }>>(Prisma.sql`
      SELECT *, similarity("normalizedDescription", ${normalized})::float8 AS similarity
      FROM "ProductMemory"
      WHERE ("clientId" = CAST(${clientId} AS uuid) OR "clientId" IS NULL)
        AND similarity("normalizedDescription", ${normalized}) >= 0.90
      ORDER BY ("clientId" IS NOT NULL) DESC, similarity DESC
      LIMIT 1
    `);
    const fuzzy = rows[0];
    if (!fuzzy) return null;
    return { ...fuzzy, scope: fuzzy.clientId ? "CLIENT" : "GLOBAL" };
  }
}

