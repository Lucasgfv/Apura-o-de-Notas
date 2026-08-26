import { createHash } from "node:crypto";
import { ImportStatus, Prisma, type AssessmentItem, type NfeImport, type OperationType } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import type { AssessmentItemDto, Evidence, ParsedNfe } from "../types/analysis.js";
import { AnalysisService } from "./analysis.service.js";

const analysisService = new AnalysisService();

export const toAssessmentItemDto = (row: AssessmentItem, operationType: NfeImport["operationType"]): AssessmentItemDto => ({
  id: row.id,
  importId: row.importId,
  itemNumber: row.itemNumber,
  productCode: row.productCode,
  productDescription: row.productDescription,
  operationType,
  cfop: row.cfop,
  cest: row.cest,
  ncmXml: row.ncmXml,
  pisCstXml: row.pisCstXml,
  cofinsCstXml: row.cofinsCstXml,
  icmsCstXml: row.icmsCstXml,
  suggestedNcm: row.suggestedNcm,
  suggestedPisCst: row.suggestedPisCst,
  suggestedCofinsCst: row.suggestedCofinsCst,
  suggestedHasSt: row.suggestedHasSt,
  status: row.status,
  source: row.source,
  confidence: row.confidence,
  divergenceReason: row.divergenceReason,
  evidence: row.evidence as Evidence,
});

export class AssessmentService {
  async processParsedFile(input: {
    sessionId: string;
    clientId: string;
    fileName: string;
    buffer: Buffer;
    parsed: ParsedNfe;
    operationType: OperationType;
  }) {
    const { sessionId, clientId, fileName, buffer, parsed, operationType } = input;
    const sha256 = createHash("sha256").update(buffer).digest("hex");
    const analyzed = await analysisService.analyze(clientId, parsed.items, parsed.issueDate);

    return prisma.$transaction(async (transaction) => {
      const importRow = await transaction.nfeImport.create({
        data: {
          sessionId,
          clientId,
          fileName,
          sha256,
          nfeKey: parsed.key,
          issuerCnpj: parsed.issuer.cnpj,
          recipientCnpj: parsed.recipient.cnpj,
          issueDate: parsed.issueDate,
          operationType,
          status: ImportStatus.PROCESSING,
        },
      });
      const created = [];
      for (const item of analyzed) {
        const row = await transaction.assessmentItem.create({
          data: {
            importId: importRow.id,
            itemNumber: item.itemNumber,
            productCode: item.productCode,
            productDescription: item.productDescription,
            normalizedDescription: item.normalizedDescription,
            cfop: item.cfop,
            cest: item.cest,
            ncmXml: item.ncm,
            pisCstXml: item.pisCst,
            cofinsCstXml: item.cofinsCst,
            icmsCstXml: item.icmsCst,
            suggestedNcm: item.suggestedNcm,
            suggestedPisCst: item.suggestedPisCst,
            suggestedCofinsCst: item.suggestedCofinsCst,
            suggestedHasSt: item.suggestedHasSt,
            status: item.status,
            source: item.source,
            confidence: item.confidence,
            divergenceReason: item.divergenceReason,
            evidence: item.evidence as Prisma.InputJsonValue,
          },
        });
        created.push(row);

        if (item.evidence.ai) {
          await transaction.aiAudit.create({
            data: {
              itemId: row.id,
              model: item.evidence.ai.model,
              promptVersion: "fiscal-v1",
              responseId: item.evidence.ai.responseId,
              rawOutput: { reason: item.evidence.ai.reason },
            },
          });
        }
      }

      await transaction.nfeImport.update({
        where: { id: importRow.id },
        data: { status: ImportStatus.COMPLETED, itemCount: created.length },
      });
      await transaction.assessmentSession.update({
        where: { id: sessionId },
        data: { updatedAt: new Date() },
      });

      return {
        importId: importRow.id,
        fileName,
        nfeKey: parsed.key,
        issueDate: parsed.issueDate?.toISOString() ?? null,
        operationType,
        items: created.map((row) => toAssessmentItemDto(row, operationType)),
      };
    });
  }
}
