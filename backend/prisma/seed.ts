import { readFile } from "node:fs/promises";
import { PrismaClient, ContributionType } from "@prisma/client";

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

type CfopSeed = {
  code: string;
  description: string;
  validFrom: string;
  validTo: string | null;
  indNfe: boolean;
  indDevol: boolean;
  indRetor: boolean;
  indAnula: boolean;
  indRemes: boolean;
  indComb: number;
  indExcIbsCbs: boolean;
};

type MgStSeed = {
  cest: string;
  ncmPattern: string;
  description: string;
  segment: string;
  scopeCode: string;
  originStates: string[];
};

const CFOP_SOURCE = {
  version: "IT 2023.002 v2.00 - publicada em 25/08/2026",
  url: "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=4kyLWvNwhBY=",
  sha256: "B9EE2B29E5FD52F35363B4460568C2984FC294EC92BD6D0CF4AE3BA267CD917B",
};

const MG_ST_SOURCE = {
  version: "Anexo VII do RICMS/MG - atualizado até o Decreto 49.221/2026",
  url: "https://www.fazenda.mg.gov.br/empresas/legislacao_tributaria/ricms2023/anexovii2023.pdf",
  sha256: "397C19D95965272A21953EEF69E179C48F4BFB61588592220F954A862F16A488",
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
  const [ncmRows, pisRows, cofinsRows, cfopRows, mgStRows] = await Promise.all([
    loadJson<NcmSeed[]>("ncm.json"),
    loadJson<CstSeed[]>("cst-pis.json"),
    loadJson<CstSeed[]>("cst-cofins.json"),
    loadJson<CfopSeed[]>("cfop.json"),
    loadJson<MgStSeed[]>("mg-st.json"),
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

  await prisma.cfopReference.createMany({
    data: cfopRows.map((row) => {
      const firstDigit = Number(row.code[0]);
      return {
        ...row,
        direction: firstDigit <= 3 ? "ENTRY" : "EXIT",
        geographicScope: [1, 5].includes(firstDigit) ? "INTERNAL" : [2, 6].includes(firstDigit) ? "INTERSTATE" : "EXTERIOR",
        validFrom: new Date(`${row.validFrom}T00:00:00.000Z`),
        validTo: row.validTo ? new Date(`${row.validTo}T00:00:00.000Z`) : null,
        sourceVersion: CFOP_SOURCE.version,
        sourceUrl: CFOP_SOURCE.url,
        sourceSha256: CFOP_SOURCE.sha256,
      };
    }),
    skipDuplicates: true,
  });

  await prisma.mgStReference.createMany({
    data: mgStRows.map((row) => ({
      ...row,
      validFrom: new Date("2023-07-01T00:00:00.000Z"),
      validTo: null,
      sourceVersion: MG_ST_SOURCE.version,
      sourceUrl: MG_ST_SOURCE.url,
      sourceSha256: MG_ST_SOURCE.sha256,
    })),
    skipDuplicates: true,
  });

  console.log(`Seed concluído: ${ncmRows.length} NCMs, ${cstRows.length} CSTs, ${cfopRows.length} CFOPs e ${mgStRows.length} regras MG/ST.`);
}

main()
  .then(async () => prisma.$disconnect())
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
