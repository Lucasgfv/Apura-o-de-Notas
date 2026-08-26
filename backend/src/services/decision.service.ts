import { DecisionType, ItemStatus, Prisma, SuggestionSource } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

export type DecisionInput = {
  decision: DecisionType;
  note?: string;
  ncm?: string;
  pisCst?: string;
  cofinsCst?: string;
  hasSt?: boolean;
};

export class DecisionService {
  async apply(itemId: string, input: DecisionInput) {
    return prisma.$transaction(async (transaction) => {
      const item = await transaction.assessmentItem.findUnique({
        where: { id: itemId },
        include: { import: true },
      });
      if (!item) throw new Error("Item de apuração não encontrado.");

      const beforeData = {
        status: item.status,
        source: item.source,
        ncmXml: item.ncmXml,
        pisCstXml: item.pisCstXml,
        cofinsCstXml: item.cofinsCstXml,
        suggestedNcm: item.suggestedNcm,
        suggestedPisCst: item.suggestedPisCst,
        suggestedCofinsCst: item.suggestedCofinsCst,
        suggestedHasSt: item.suggestedHasSt,
      };

      if (input.decision === DecisionType.REJECT) {
        const updated = await transaction.assessmentItem.update({
          where: { id: itemId },
          data: { status: ItemStatus.REJECTED },
        });
        await transaction.userDecision.create({
          data: {
            itemId,
            decision: input.decision,
            beforeData,
            afterData: { status: updated.status },
            note: input.note,
          },
        });
        return updated;
      }

      const standardNcm = input.ncm ?? item.suggestedNcm;
      const standardPisCst = input.pisCst ?? item.suggestedPisCst;
      const standardCofinsCst = input.cofinsCst ?? item.suggestedCofinsCst;
      if (!standardNcm || !standardPisCst || !standardCofinsCst) {
        throw new Error("A confirmação exige NCM, CST PIS e CST COFINS.");
      }

      const referenceDate = item.import.issueDate ?? new Date();
      const [ncmReference, pisReference, cofinsReference] = await Promise.all([
        transaction.ncmReference.findFirst({
          where: { code: standardNcm, validFrom: { lte: referenceDate }, validTo: { gte: referenceDate } },
        }),
        transaction.cstReference.findFirst({
          where: {
            contribution: "PIS",
            code: standardPisCst,
            OR: [{ validFrom: null }, { validFrom: { lte: referenceDate } }],
            AND: [{ OR: [{ validTo: null }, { validTo: { gte: referenceDate } }] }],
          },
          select: { code: true },
        }),
        transaction.cstReference.findFirst({
          where: {
            contribution: "COFINS",
            code: standardCofinsCst,
            OR: [{ validFrom: null }, { validFrom: { lte: referenceDate } }],
            AND: [{ OR: [{ validTo: null }, { validTo: { gte: referenceDate } }] }],
          },
          select: { code: true },
        }),
      ]);
      if (!ncmReference || !pisReference || !cofinsReference) {
        throw new Error("A classificação não pode ser confirmada porque NCM ou CST não estão vigentes na base de referência.");
      }

      const previousEvidence = item.evidence && typeof item.evidence === "object" && !Array.isArray(item.evidence)
        ? item.evidence as Prisma.JsonObject
        : {};
      const previousWarnings = Array.isArray(previousEvidence.warnings)
        ? previousEvidence.warnings.filter((warning): warning is string => typeof warning === "string")
        : [];
      const manualEvidence = {
        ...previousEvidence,
        officialNcm: {
          code: ncmReference.code,
          formattedCode: ncmReference.formattedCode,
          description: ncmReference.description,
          fullDescription: ncmReference.fullDescription,
          validFrom: ncmReference.validFrom.toISOString().slice(0, 10),
          validTo: ncmReference.validTo.toISOString().slice(0, 10),
          legalAct: `${ncmReference.legalActType} nº ${ncmReference.legalActNumber}/${ncmReference.legalActYear ?? ""}`,
          sourceVersion: ncmReference.sourceVersion,
        },
        warnings: input.decision === DecisionType.EDIT
          ? previousWarnings.filter((warning) => !/NCM|CST|classificação manual/i.test(warning))
          : previousWarnings,
      };

      const updated = await transaction.assessmentItem.update({
        where: { id: itemId },
        data: {
          suggestedNcm: standardNcm,
          suggestedPisCst: standardPisCst,
          suggestedCofinsCst: standardCofinsCst,
          suggestedHasSt: input.hasSt ?? item.suggestedHasSt,
          status: ItemStatus.MANUAL_ADJUSTED,
          source: SuggestionSource.MANUAL,
          confidence: 1,
          divergenceReason: input.note?.trim() || (input.decision === DecisionType.EDIT
            ? "Classificação corrigida manualmente pelo usuário."
            : "Classificação confirmada pelo usuário."),
          evidence: manualEvidence as Prisma.InputJsonValue,
        },
      });

      await transaction.productMemory.upsert({
        where: {
          clientId_normalizedDescription: {
            clientId: item.import.clientId,
            normalizedDescription: item.normalizedDescription,
          },
        },
        update: {
          standardNcm,
          standardPisCst,
          standardCofinsCst,
          hasSt: input.hasSt ?? item.suggestedHasSt ?? false,
          source: SuggestionSource.MANUAL,
          status: "VALIDATED",
          confidence: 1,
        },
        create: {
          clientId: item.import.clientId,
          normalizedDescription: item.normalizedDescription,
          standardNcm,
          standardPisCst,
          standardCofinsCst,
          hasSt: input.hasSt ?? item.suggestedHasSt ?? false,
          source: SuggestionSource.MANUAL,
        },
      });

      await transaction.userDecision.create({
        data: {
          itemId,
          decision: input.decision,
          beforeData: beforeData as Prisma.InputJsonValue,
          afterData: {
            status: updated.status,
            standardNcm,
            standardPisCst,
            standardCofinsCst,
            hasSt: input.hasSt ?? item.suggestedHasSt ?? false,
          },
          note: input.note,
        },
      });
      return updated;
    });
  }
}
