import { createHash } from "node:crypto";
import { ImportStatus, Prisma, type NfeImport } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import type { AssessmentItemDto, Evidence } from "../types/analysis.js";
import { AnalysisService } from "./analysis.service.js";
import { parseNfeXml } from "./xml-parser.service.js";

const analysisService = new AnalysisService();

const toDto = (row: Awaited<ReturnType<typeof prisma.assessmentItem.create>>, operationType: NfeImport["operationType"]): AssessmentItemDto => ({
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
  async processFile(clientId: string, fileName: string, buffer: Buffer) {
    const parsed = parseNfeXml(buffer);
    const sha256 = createHash("sha256").update(buffer).digest("hex");
    const importRow = await prisma.nfeImport.create({
      data: {
        clientId,
        fileName,
        sha256,
        nfeKey: parsed.key,
        issueDate: parsed.issueDate,
        operationType: parsed.operationType,
        status: ImportStatus.PROCESSING,
      },
    });

    try {
      const analyzed = await analysisService.analyze(clientId, parsed.items, parsed.issueDate);
      const created = [];
      for (const item of analyzed) {
        const row = await prisma.assessmentItem.create({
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
          await prisma.aiAudit.create({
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

      await prisma.nfeImport.update({
        where: { id: importRow.id },
        data: { status: ImportStatus.COMPLETED, itemCount: created.length },
      });

      return {
        importId: importRow.id,
        fileName,
        nfeKey: parsed.key,
        issueDate: parsed.issueDate?.toISOString() ?? null,
        operationType: parsed.operationType,
        items: created.map((row) => toDto(row, parsed.operationType)),
      };
    } catch (error) {
      await prisma.nfeImport.update({
        where: { id: importRow.id },
        data: {
          status: ImportStatus.FAILED,
          errorMessage: error instanceof Error ? error.message : "Falha desconhecida",
        },
      });
      throw error;
    }
  }

  async recent(clientId: string): Promise<AssessmentItemDto[]> {
    const rows = await prisma.assessmentItem.findMany({
      where: { import: { clientId } },
      include: { import: { select: { operationType: true } } },
      orderBy: { createdAt: "desc" },
      take: 200,
    });
    return rows.map(({ import: parent, ...row }) => toDto(row, parent.operationType));
  }
}

