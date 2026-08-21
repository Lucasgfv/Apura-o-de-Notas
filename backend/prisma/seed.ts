import { readFile } from "node:fs/promises";
import { PrismaClient, ContributionType, PisCofinsRegime, SuggestionSource, TaxRegime } from "@prisma/client";

const prisma = new PrismaClient();
const referenceDir = new URL("./reference-data/", import.meta.url);

const normalizeDescription = (value: string) => value
  .normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "")
  .toUpperCase()
  .replace(/[^A-Z0-9]+/g, " ")
  .trim()
  .replace(/\s+/g, " ");

type NcmSeed = {
  code: string;
  codeFormatted: string;
  description: string;
  fullDescription: string;
  validFrom: string;
  validTo: string;
  legalActType: string;
  legalActNumber: string;
  legalActYear: number | null;
};

type CstSeed = {
  contribution: "PIS" | "COFINS";
  code: string;
  description: string;
  validFrom: string | null;
  validTo: string | null;
};

const loadJson = async <T>(name: string): Promise<T> =>
  JSON.parse(await readFile(new URL(name, referenceDir), "utf8")) as T;

const chunk = <T>(items: T[], size: number): T[][] => {
  const chunks: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    chunks.push(items.slice(index, index + size));
  }
  return chunks;
};

async function main() {
  const [ncmRows, pisRows, cofinsRows] = await Promise.all([
    loadJson<NcmSeed[]>("ncm.json"),
    loadJson<CstSeed[]>("cst-pis.json"),
    loadJson<CstSeed[]>("cst-cofins.json"),
  ]);

  for (const rows of chunk(ncmRows, 750)) {
    await prisma.ncmReference.createMany({
      data: rows.map((row) => ({
        code: row.code,
        formattedCode: row.codeFormatted,
        description: row.description,
        fullDescription: row.fullDescription,
        normalizedDescription: normalizeDescription(row.fullDescription),
        validFrom: new Date(`${row.validFrom}T00:00:00.000Z`),
        validTo: new Date(`${row.validTo}T00:00:00.000Z`),
        legalActType: row.legalActType,
        legalActNumber: row.legalActNumber,
        legalActYear: row.legalActYear,
        sourceVersion: "2026-08-07",
      })),
      skipDuplicates: true,
    });
  }

  const cstRows = [...pisRows, ...cofinsRows];
  await prisma.cstReference.createMany({
    data: cstRows.map((row) => ({
      contribution: row.contribution === "PIS" ? ContributionType.PIS : ContributionType.COFINS,
      code: row.code,
      description: row.description,
      validFrom: row.validFrom ? new Date(`${row.validFrom}T00:00:00.000Z`) : null,
      validTo: row.validTo ? new Date(`${row.validTo}T00:00:00.000Z`) : null,
    })),
    skipDuplicates: true,
  });

  const client = await prisma.client.upsert({
    where: { cnpj: "12345678000190" },
    update: {},
    create: {
      cnpj: "12345678000190",
      legalName: "Mercado Central",
      taxRegime: TaxRegime.LUCRO_PRESUMIDO,
      pisCofinsRegime: PisCofinsRegime.CUMULATIVE,
      primaryState: null,
    },
  });

  const memories = [
    ["LEITE UHT", "04012010", "98", "49", false],
    ["OLEO DE SOJA", "15079090", "98", "49", false],
    ["CAFE", "09012100", "98", "49", false],
    ["AGUA MINERAL", "22011000", "98", "06", false],
    ["REFRIGERANTES", "22021000", "98", "04", false],
    ["CERVEJA", "22030000", "98", "04", false],
  ] as const;

  for (const [normalizedDescription, standardNcm, standardPisCst, standardCofinsCst, hasSt] of memories) {
    await prisma.productMemory.upsert({
      where: { clientId_normalizedDescription: { clientId: client.id, normalizedDescription } },
      update: {},
      create: {
        clientId: client.id,
        normalizedDescription,
        standardNcm,
        standardPisCst,
        standardCofinsCst,
        hasSt,
        source: SuggestionSource.MANUAL,
      },
    });
  }

  console.log(`Seed concluído: ${ncmRows.length} NCMs, ${cstRows.length} CSTs.`);
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
