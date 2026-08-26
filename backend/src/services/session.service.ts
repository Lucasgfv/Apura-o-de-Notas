import { OperationType, Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import type { AssessmentItemDto, ParsedNfe } from "../types/analysis.js";
import { isValidCnpj } from "./normalization.service.js";
import { AssessmentService, toAssessmentItemDto } from "./assessment.service.js";
import { parseNfeXml } from "./xml-parser.service.js";

const assessmentService = new AssessmentService();

export type RejectionCode = "COMPANY_MISMATCH" | "COMPETENCE_MISMATCH" | "INVALID_NFE" | "PROCESSING_FAILED";

export type SessionValidation =
  | { valid: true; operationType: OperationType }
  | { valid: false; code: Exclude<RejectionCode, "PROCESSING_FAILED">; message: string; detectedCnpj?: string; detectedCompetence?: string };

export const competenceToDate = (competence: string): Date => new Date(`${competence}-01T00:00:00.000Z`);
export const dateToCompetence = (date: Date): string => date.toISOString().slice(0, 7);

export const validateParsedNfeForSession = (
  parsed: ParsedNfe,
  clientCnpj: string,
  competence: string,
): SessionValidation => {
  if (!parsed.key || !/^\d{44}$/.test(parsed.key)) {
    return { valid: false, code: "INVALID_NFE", message: "A NF-e não possui uma chave válida de 44 dígitos." };
  }
  if (!parsed.issueDate || !parsed.competence) {
    return { valid: false, code: "INVALID_NFE", message: "A NF-e não possui uma data de emissão válida." };
  }
  if (!parsed.items.length) {
    return { valid: false, code: "INVALID_NFE", message: "A NF-e não possui itens de produto." };
  }
  for (const party of [parsed.issuer, parsed.recipient]) {
    if (party.cnpj && !isValidCnpj(party.cnpj)) {
      return {
        valid: false,
        code: "INVALID_NFE",
        message: `A NF-e contém CNPJ inválido: ${party.cnpj}.`,
        detectedCnpj: party.cnpj,
      };
    }
  }
  if (!parsed.issuer.cnpj && !parsed.recipient.cnpj) {
    return { valid: false, code: "INVALID_NFE", message: "A NF-e não possui emitente ou destinatário identificável por CNPJ." };
  }

  const issuerMatches = parsed.issuer.cnpj === clientCnpj;
  const recipientMatches = parsed.recipient.cnpj === clientCnpj;
  if (issuerMatches === recipientMatches) {
    const detected = [parsed.issuer.cnpj, parsed.recipient.cnpj].filter(Boolean).join(", ");
    return {
      valid: false,
      code: issuerMatches ? "INVALID_NFE" : "COMPANY_MISMATCH",
      message: issuerMatches
        ? "O mesmo CNPJ aparece como emitente e destinatário; a direção da operação é ambígua."
        : "O CNPJ da empresa selecionada não consta como emitente nem destinatário.",
      ...(detected ? { detectedCnpj: detected } : {}),
    };
  }
  if (parsed.competence !== competence) {
    return {
      valid: false,
      code: "COMPETENCE_MISMATCH",
      message: `A NF-e pertence à competência ${parsed.competence}, não à sessão ${competence}.`,
      detectedCompetence: parsed.competence,
    };
  }

  return { valid: true, operationType: issuerMatches ? OperationType.EXIT : OperationType.ENTRY };
};

export class SessionService {
  async list() {
    const sessions = await prisma.assessmentSession.findMany({
      include: {
        client: true,
        imports: { select: { itemCount: true, status: true } },
      },
      orderBy: { updatedAt: "desc" },
    });
    return sessions.map(({ imports, ...session }) => ({
      ...session,
      competence: dateToCompetence(session.competence),
      counts: {
        imports: imports.length,
        items: imports.reduce((total, entry) => total + entry.itemCount, 0),
      },
    }));
  }

  async createOrOpen(clientId: string, competence: string) {
    const client = await prisma.client.findUnique({ where: { id: clientId } });
    if (!client) throw new Error("Empresa não encontrada para criar a sessão.");
    const session = await prisma.assessmentSession.upsert({
      where: { clientId_competence: { clientId, competence: competenceToDate(competence) } },
      update: {},
      create: { clientId, competence: competenceToDate(competence) },
      include: { client: true },
    });
    return { ...session, competence: dateToCompetence(session.competence) };
  }

  async get(sessionId: string) {
    const session = await prisma.assessmentSession.findUnique({
      where: { id: sessionId },
      include: {
        client: true,
        imports: {
          include: { items: { include: { cfopDecisions: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { itemNumber: "asc" } } },
          orderBy: { createdAt: "asc" },
        },
      },
    });
    if (!session) throw new Error("Sessão de apuração não encontrada.");
    const items = session.imports.flatMap((entry) => entry.items.map((item) => toAssessmentItemDto(item, entry.operationType)));
    return {
      ...session,
      competence: dateToCompetence(session.competence),
      imports: session.imports.map(({ items: _items, ...entry }) => entry),
      items,
    };
  }

  async importBatch(sessionId: string, files: Array<{ fileName: string; buffer: Buffer }>) {
    const session = await prisma.assessmentSession.findUnique({
      where: { id: sessionId },
      include: { client: true },
    });
    if (!session) throw new Error("Sessão de apuração não encontrada.");
    const competence = dateToCompetence(session.competence);
    const processed: AssessmentItemDto[] = [];
    const enriched: AssessmentItemDto[] = [];
    const rejected: Array<{ fileName: string; code: RejectionCode; message: string; detectedCnpj?: string; detectedCompetence?: string }> = [];
    const duplicates: Array<{ fileName: string; nfeKey: string; existingSessionId: string; existingCompetence: string }> = [];
    let processedFiles = 0;
    let enrichedFiles = 0;

    for (const file of files) {
      let parsed: ParsedNfe;
      try {
        parsed = parseNfeXml(file.buffer);
      } catch (error) {
        rejected.push({
          fileName: file.fileName,
          code: "INVALID_NFE",
          message: error instanceof Error ? error.message : "XML de NF-e inválido.",
        });
        continue;
      }

      const validation = validateParsedNfeForSession(parsed, session.client.cnpj, competence);
      if (!validation.valid) {
        rejected.push({
          fileName: file.fileName,
          code: validation.code,
          message: validation.message,
          ...(validation.detectedCnpj ? { detectedCnpj: validation.detectedCnpj } : {}),
          ...(validation.detectedCompetence ? { detectedCompetence: validation.detectedCompetence } : {}),
        });
        continue;
      }

      const existing = await prisma.nfeImport.findUnique({
        where: { clientId_nfeKey: { clientId: session.clientId, nfeKey: parsed.key! } },
        include: { session: { select: { competence: true } } },
      });
      if (existing) {
        if (existing.sessionId === sessionId) {
          try {
            const result = await assessmentService.enrichExistingImport({
              importId: existing.id,
              clientId: session.clientId,
              fileName: file.fileName,
              buffer: file.buffer,
              parsed,
              operationType: validation.operationType,
            });
            enriched.push(...result.items);
            enrichedFiles += 1;
          } catch (error) {
            rejected.push({
              fileName: file.fileName,
              code: "PROCESSING_FAILED",
              message: error instanceof Error ? error.message : "Falha ao enriquecer a NF-e já importada.",
              detectedCnpj: session.client.cnpj,
              detectedCompetence: parsed.competence ?? undefined,
            });
          }
        } else {
          duplicates.push({
            fileName: file.fileName,
            nfeKey: parsed.key!,
            existingSessionId: existing.sessionId,
            existingCompetence: dateToCompetence(existing.session.competence),
          });
        }
        continue;
      }

      try {
        const result = await assessmentService.processParsedFile({
          sessionId,
          clientId: session.clientId,
          fileName: file.fileName,
          buffer: file.buffer,
          parsed,
          operationType: validation.operationType,
        });
        processed.push(...result.items);
        processedFiles += 1;
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          const duplicate = await prisma.nfeImport.findUnique({
            where: { clientId_nfeKey: { clientId: session.clientId, nfeKey: parsed.key! } },
            include: { session: { select: { competence: true } } },
          });
          if (duplicate) {
            duplicates.push({
              fileName: file.fileName,
              nfeKey: parsed.key!,
              existingSessionId: duplicate.sessionId,
              existingCompetence: dateToCompetence(duplicate.session.competence),
            });
            continue;
          }
        }
        rejected.push({
          fileName: file.fileName,
          code: "PROCESSING_FAILED",
          message: error instanceof Error ? error.message : "Falha ao processar a NF-e.",
          detectedCnpj: session.client.cnpj,
          detectedCompetence: parsed.competence ?? undefined,
        });
      }
    }

    return {
      processed,
      enriched,
      rejected,
      duplicates,
      summary: {
        received: files.length,
        processedFiles,
        rejectedFiles: rejected.length,
        duplicateFiles: duplicates.length,
        processedItems: processed.length,
        enrichedFiles,
      },
    };
  }
}
