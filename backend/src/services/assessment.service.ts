import { createHash } from "node:crypto";
import { ImportStatus, Prisma, ProductOwnership, type AssessmentItem, type CfopDecision, type NfeImport, type OperationType } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import type { AssessmentItemDto, Evidence, ParsedNfe } from "../types/analysis.js";
import { AnalysisService } from "./analysis.service.js";
import { validateCfopItem } from "./cfop-validation.service.js";

const analysisService = new AnalysisService();

type ItemWithCfopDecisions = AssessmentItem & { cfopDecisions?: CfopDecision[] };

const decimalToNumber = (value: Prisma.Decimal | null): number | null => value === null ? null : value.toNumber();

export const toAssessmentItemDto = (row: ItemWithCfopDecisions, operationType: NfeImport["operationType"]): AssessmentItemDto => ({
  id: row.id,
  importId: row.importId,
  itemNumber: row.itemNumber,
  productCode: row.productCode,
  productDescription: row.productDescription,
  operationType,
  cfop: row.cfop,
  cfopXml: row.cfop,
  cest: row.cest,
  ncmXml: row.ncmXml,
  pisCstXml: row.pisCstXml,
  cofinsCstXml: row.cofinsCstXml,
  icmsCstXml: row.icmsCstXml,
  icmsOrigin: row.icmsOrigin,
  icmsTaxCode: row.icmsTaxCode,
  icmsTaxCodeType: row.icmsTaxCodeType,
  icmsStBase: decimalToNumber(row.icmsStBase),
  icmsStAmount: decimalToNumber(row.icmsStAmount),
  icmsStRetainedBase: decimalToNumber(row.icmsStRetainedBase),
  icmsStRetainedAmount: decimalToNumber(row.icmsStRetainedAmount),
  suggestedNcm: row.suggestedNcm,
  suggestedPisCst: row.suggestedPisCst,
  suggestedCofinsCst: row.suggestedCofinsCst,
  suggestedHasSt: row.suggestedHasSt,
  status: row.status,
  source: row.source,
  confidence: row.confidence,
  divergenceReason: row.divergenceReason,
  evidence: row.evidence as Evidence,
  suggestedBookkeepingCfop: row.suggestedBookkeepingCfop,
  cfopStatus: row.cfopStatus,
  destination: row.destination,
  ownership: row.ownership,
  cfopIssues: Array.isArray(row.cfopIssues) && row.cfopIssues.length
    ? row.cfopIssues as AssessmentItemDto["cfopIssues"]
    : row.cfopStatus === "CONTEXTO_PENDENTE"
      ? [{
          ruleId: "CFOP-LEGACY-ENRICHMENT",
          check: "EXISTENCE_DIRECTION",
          severity: "PENDING_CONTEXT",
          message: "Esta NF-e foi importada antes da análise CFOP detalhada. Reenvie o mesmo XML para completar os indicadores e recalcular somente o CFOP, sem duplicar produtos.",
          source: {
            title: "Tabela oficial de CFOP da NF-e",
            url: "https://www.nfe.fazenda.gov.br/portal/exibirArquivo.aspx?conteudo=4kyLWvNwhBY=",
            version: "IT 2023.002 v2.00 — 25/08/2026",
          },
        }]
      : [],
  cfopDecision: row.cfopDecisions?.[0]
    ? { action: row.cfopDecisions[0].action, note: row.cfopDecisions[0].note, createdAt: row.cfopDecisions[0].createdAt.toISOString() }
    : null,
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
    const [client, cfopReferences, mgStReferences, contextRows] = await Promise.all([
      prisma.client.findUnique({ where: { id: clientId }, include: { activities: true } }),
      prisma.cfopReference.findMany(),
      prisma.mgStReference.findMany(),
      prisma.productContextMemory.findMany({ where: { clientId } }),
    ]);
    if (!client) throw new Error("Empresa não encontrada para validar os CFOPs.");
    const contexts = new Map(contextRows.map((row) => [row.normalizedDescription, row]));
    const cfopAnalyses = analyzed.map((item) => {
      const context = contexts.get(item.normalizedDescription);
      return validateCfopItem({
        item,
        parsed,
        operationType,
        clientState: client.primaryState,
        clientActivities: client.activities,
        destination: context?.destination ?? null,
        ownership: context?.ownership ?? ProductOwnership.UNKNOWN,
        cfopReferences,
        mgStReferences,
      });
    });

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
          issuerState: parsed.issuer.state,
          recipientState: parsed.recipient.state,
          issuerIe: parsed.issuer.stateRegistration,
          recipientIe: parsed.recipient.stateRegistration,
          issuerCrt: parsed.issuerCrt,
          destinationIndicator: parsed.destinationIndicator,
          invoicePurpose: parsed.invoicePurpose,
          finalConsumer: parsed.finalConsumer,
          recipientIeIndicator: parsed.recipientIeIndicator,
          issueDate: parsed.issueDate,
          operationType,
          status: ImportStatus.PROCESSING,
        },
      });
      const created = [];
      for (const [index, item] of analyzed.entries()) {
        const cfopAnalysis = cfopAnalyses[index]!;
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
            icmsOrigin: item.icmsOrigin,
            icmsTaxCode: item.icmsTaxCode,
            icmsTaxCodeType: item.icmsTaxCodeType,
            icmsStBase: item.icmsStBase,
            icmsStAmount: item.icmsStAmount,
            icmsStRetainedBase: item.icmsStRetainedBase,
            icmsStRetainedAmount: item.icmsStRetainedAmount,
            suggestedNcm: item.suggestedNcm,
            suggestedPisCst: item.suggestedPisCst,
            suggestedCofinsCst: item.suggestedCofinsCst,
            suggestedHasSt: item.suggestedHasSt,
            status: item.status,
            source: item.source,
            confidence: item.confidence,
            divergenceReason: item.divergenceReason,
            evidence: item.evidence as Prisma.InputJsonValue,
            suggestedBookkeepingCfop: cfopAnalysis.suggestedBookkeepingCfop,
            cfopStatus: cfopAnalysis.cfopStatus,
            destination: cfopAnalysis.destination,
            ownership: cfopAnalysis.ownership,
            cfopIssues: cfopAnalysis.cfopIssues as unknown as Prisma.InputJsonValue,
            cfopUpdatedAt: new Date(),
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

  async enrichExistingImport(input: {
    importId: string;
    clientId: string;
    fileName: string;
    buffer: Buffer;
    parsed: ParsedNfe;
    operationType: OperationType;
  }) {
    const existing = await prisma.nfeImport.findUnique({
      where: { id: input.importId },
      include: { items: { orderBy: { itemNumber: "asc" } } },
    });
    if (!existing) throw new Error("Importação existente não encontrada para enriquecimento.");

    const parsedItems = [...input.parsed.items].sort((left, right) => left.itemNumber - right.itemNumber);
    const materiallyDifferent = existing.items.length !== parsedItems.length || existing.items.some((row, index) => {
      const parsedItem = parsedItems[index];
      return !parsedItem
        || row.itemNumber !== parsedItem.itemNumber
        || row.productCode !== parsedItem.productCode
        || row.ncmXml.replace(/\D/g, "") !== parsedItem.ncm.replace(/\D/g, "")
        || Boolean(row.cfop && parsedItem.cfop && row.cfop !== parsedItem.cfop);
    });
    if (materiallyDifferent) {
      throw new Error("A mesma chave de NF-e apresenta itens materialmente diferentes; o enriquecimento foi recusado.");
    }

    const [client, cfopReferences, mgStReferences, contextRows] = await Promise.all([
      prisma.client.findUnique({ where: { id: input.clientId }, include: { activities: true } }),
      prisma.cfopReference.findMany(),
      prisma.mgStReference.findMany(),
      prisma.productContextMemory.findMany({ where: { clientId: input.clientId } }),
    ]);
    if (!client) throw new Error("Empresa não encontrada para enriquecer os CFOPs.");
    const contexts = new Map(contextRows.map((row) => [row.normalizedDescription, row]));
    const sha256 = createHash("sha256").update(input.buffer).digest("hex");

    await prisma.$transaction(async (transaction) => {
      await transaction.nfeImport.update({
        where: { id: existing.id },
        data: {
          fileName: input.fileName,
          sha256,
          issuerState: input.parsed.issuer.state,
          recipientState: input.parsed.recipient.state,
          issuerIe: input.parsed.issuer.stateRegistration,
          recipientIe: input.parsed.recipient.stateRegistration,
          issuerCrt: input.parsed.issuerCrt,
          destinationIndicator: input.parsed.destinationIndicator,
          invoicePurpose: input.parsed.invoicePurpose,
          finalConsumer: input.parsed.finalConsumer,
          recipientIeIndicator: input.parsed.recipientIeIndicator,
        },
      });

      for (const [index, row] of existing.items.entries()) {
        const parsedItem = parsedItems[index]!;
        const context = contexts.get(row.normalizedDescription);
        const result = validateCfopItem({
          item: parsedItem,
          parsed: input.parsed,
          operationType: input.operationType,
          clientState: client.primaryState,
          clientActivities: client.activities,
          destination: row.destination ?? context?.destination ?? null,
          ownership: row.ownership !== ProductOwnership.UNKNOWN ? row.ownership : context?.ownership ?? ProductOwnership.UNKNOWN,
          cfopReferences,
          mgStReferences,
        });
        await transaction.assessmentItem.update({
          where: { id: row.id },
          data: {
            cfop: row.cfop ?? parsedItem.cfop,
            cest: parsedItem.cest,
            icmsCstXml: parsedItem.icmsCst,
            icmsOrigin: parsedItem.icmsOrigin,
            icmsTaxCode: parsedItem.icmsTaxCode,
            icmsTaxCodeType: parsedItem.icmsTaxCodeType,
            icmsStBase: parsedItem.icmsStBase,
            icmsStAmount: parsedItem.icmsStAmount,
            icmsStRetainedBase: parsedItem.icmsStRetainedBase,
            icmsStRetainedAmount: parsedItem.icmsStRetainedAmount,
            suggestedBookkeepingCfop: result.suggestedBookkeepingCfop,
            cfopStatus: result.cfopStatus,
            destination: result.destination,
            ownership: result.ownership,
            cfopIssues: result.cfopIssues as unknown as Prisma.InputJsonValue,
            cfopUpdatedAt: new Date(),
          },
        });
      }
    });

    const refreshed = await prisma.nfeImport.findUniqueOrThrow({
      where: { id: existing.id },
      include: {
        items: {
          include: { cfopDecisions: { orderBy: { createdAt: "desc" }, take: 1 } },
          orderBy: { itemNumber: "asc" },
        },
      },
    });
    return {
      importId: refreshed.id,
      fileName: input.fileName,
      nfeKey: refreshed.nfeKey,
      items: refreshed.items.map((row) => toAssessmentItemDto(row, refreshed.operationType)),
    };
  }
}
