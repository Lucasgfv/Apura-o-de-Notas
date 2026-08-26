import {
  CfopDecisionAction,
  IcmsTaxCodeType,
  OperationType,
  Prisma,
  ProductDestination,
  ProductOwnership,
} from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import type { ParsedNfe, ParsedNfeItem } from "../types/analysis.js";
import { toAssessmentItemDto } from "./assessment.service.js";
import { validateCfopItem } from "./cfop-validation.service.js";

export type CfopDecisionInput = {
  action: CfopDecisionAction;
  destination?: ProductDestination | null;
  ownership?: ProductOwnership;
  bookkeepingCfop?: string;
  note?: string;
};

const issueDateRaw = (date: Date | null) => date?.toISOString().slice(0, 10) ?? null;

export class CfopDecisionService {
  async apply(itemId: string, input: CfopDecisionInput) {
    const item = await prisma.assessmentItem.findUnique({
      where: { id: itemId },
      include: { import: { include: { client: { include: { activities: true } } } } },
    });
    if (!item) throw new Error("Item de apuração não encontrado.");
    if (input.action === CfopDecisionAction.KEEP_INFORMED && !input.note?.trim()) {
      throw new Error("Informe uma justificativa para manter um CFOP divergente ou em alerta.");
    }
    if (input.action === CfopDecisionAction.EDIT && !/^\d{4}$/.test(input.bookkeepingCfop ?? "")) {
      throw new Error("A edição exige um CFOP de escrituração com quatro dígitos.");
    }
    if (input.action === CfopDecisionAction.CONFIRM_SUGGESTION && !item.suggestedBookkeepingCfop) {
      throw new Error("Não há sugestão de CFOP de escrituração para confirmar.");
    }

    const destination = input.destination === undefined ? item.destination : input.destination;
    const ownership = input.ownership ?? item.ownership;
    const parsedItem: ParsedNfeItem = {
      itemNumber: item.itemNumber,
      productCode: item.productCode,
      productDescription: item.productDescription,
      ncm: item.ncmXml,
      cfop: item.cfop,
      cest: item.cest,
      pisCst: item.pisCstXml,
      cofinsCst: item.cofinsCstXml,
      icmsCst: item.icmsCstXml,
      icmsOrigin: item.icmsOrigin,
      icmsTaxCode: item.icmsTaxCode,
      icmsTaxCodeType: item.icmsTaxCodeType ?? IcmsTaxCodeType.UNKNOWN,
      icmsStBase: item.icmsStBase?.toNumber() ?? null,
      icmsStAmount: item.icmsStAmount?.toNumber() ?? null,
      icmsStRetainedBase: item.icmsStRetainedBase?.toNumber() ?? null,
      icmsStRetainedAmount: item.icmsStRetainedAmount?.toNumber() ?? null,
    };
    const rawDate = issueDateRaw(item.import.issueDate);
    const parsed: ParsedNfe = {
      key: item.import.nfeKey,
      issueDate: item.import.issueDate,
      issueDateRaw: rawDate,
      competence: rawDate?.slice(0, 7) ?? null,
      declaredOperationType: item.cfop && /^[123]/.test(item.cfop) ? OperationType.ENTRY : OperationType.EXIT,
      destinationIndicator: item.import.destinationIndicator,
      invoicePurpose: item.import.invoicePurpose,
      finalConsumer: item.import.finalConsumer,
      recipientIeIndicator: item.import.recipientIeIndicator,
      issuerCrt: item.import.issuerCrt,
      issuer: { cnpj: item.import.issuerCnpj, legalName: null, state: item.import.issuerState, stateRegistration: item.import.issuerIe },
      recipient: { cnpj: item.import.recipientCnpj, legalName: null, state: item.import.recipientState, stateRegistration: item.import.recipientIe },
      items: [parsedItem],
    };
    const [cfopReferences, mgStReferences] = await Promise.all([
      prisma.cfopReference.findMany(),
      prisma.mgStReference.findMany(),
    ]);
    const validation = validateCfopItem({
      item: parsedItem,
      parsed,
      operationType: item.import.operationType,
      clientState: item.import.client.primaryState,
      clientActivities: item.import.client.activities,
      destination,
      ownership,
      cfopReferences,
      mgStReferences,
    });
    const bookkeepingCfop = input.action === CfopDecisionAction.EDIT
      ? input.bookkeepingCfop!
      : validation.suggestedBookkeepingCfop;
    const beforeData = {
      cfopXml: item.cfop,
      suggestedBookkeepingCfop: item.suggestedBookkeepingCfop,
      cfopStatus: item.cfopStatus,
      destination: item.destination,
      ownership: item.ownership,
    };

    await prisma.$transaction(async (transaction) => {
      await transaction.productContextMemory.upsert({
        where: { clientId_normalizedDescription: { clientId: item.import.clientId, normalizedDescription: item.normalizedDescription } },
        update: { destination, ownership },
        create: { clientId: item.import.clientId, normalizedDescription: item.normalizedDescription, destination, ownership },
      });
      await transaction.assessmentItem.update({
        where: { id: itemId },
        data: {
          destination,
          ownership,
          suggestedBookkeepingCfop: bookkeepingCfop,
          cfopStatus: validation.cfopStatus,
          cfopIssues: validation.cfopIssues as unknown as Prisma.InputJsonValue,
          cfopUpdatedAt: new Date(),
        },
      });
      await transaction.cfopDecision.create({
        data: {
          itemId,
          action: input.action,
          beforeData: beforeData as Prisma.InputJsonValue,
          afterData: {
            cfopXml: item.cfop,
            suggestedBookkeepingCfop: bookkeepingCfop,
            cfopStatus: validation.cfopStatus,
            destination,
            ownership,
          },
          note: input.note?.trim() || null,
        },
      });
    });

    const updated = await prisma.assessmentItem.findUniqueOrThrow({
      where: { id: itemId },
      include: { cfopDecisions: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    return toAssessmentItemDto(updated, item.import.operationType);
  }
}
