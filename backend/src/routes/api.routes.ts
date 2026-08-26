import { CfopDecisionAction, DecisionType, PisCofinsRegime, ProductDestination, ProductOwnership, TaxRegime } from "@prisma/client";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { prisma } from "../lib/prisma.js";
import { DecisionService } from "../services/decision.service.js";
import { CfopDecisionService } from "../services/cfop-decision.service.js";
import { isValidCnpj, normalizeCnpj } from "../services/normalization.service.js";
import { ReferenceDataService } from "../services/reference-data.service.js";
import { SessionService } from "../services/session.service.js";
import { parseNfeXml } from "../services/xml-parser.service.js";

const decisionService = new DecisionService();
const cfopDecisionService = new CfopDecisionService();
const referenceData = new ReferenceDataService();
const sessionService = new SessionService();

const competenceSchema = z.string().regex(/^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/, "Use a competência no formato AAAA-MM.");

const decisionSchema = z.object({
  decision: z.nativeEnum(DecisionType),
  note: z.string().max(1000).optional(),
  ncm: z.string().regex(/^\d{8}$/).optional(),
  pisCst: z.string().regex(/^\d{2}$/).optional(),
  cofinsCst: z.string().regex(/^\d{2}$/).optional(),
  hasSt: z.boolean().optional(),
});

const cfopDecisionSchema = z.object({
  action: z.nativeEnum(CfopDecisionAction),
  destination: z.nativeEnum(ProductDestination).nullable().optional(),
  ownership: z.nativeEnum(ProductOwnership).optional(),
  bookkeepingCfop: z.string().regex(/^\d{4}$/).optional(),
  note: z.string().trim().max(1000).optional(),
});

const activitiesSchema = z.object({
  activities: z.array(z.object({
    cnae: z.string().transform((value) => value.replace(/\D/g, "")).pipe(z.string().regex(/^\d{7}$/)),
    description: z.string().trim().max(300).optional().nullable(),
    isPrimary: z.boolean().default(false),
  })).max(30),
});

const readXmlFiles = async (request: FastifyRequest) => {
  const files: Array<{ fileName: string; buffer: Buffer }> = [];
  for await (const part of request.parts()) {
    if (part.type !== "file") continue;
    if (!part.filename.toLowerCase().endsWith(".xml")) {
      throw new Error(`Arquivo não suportado: ${part.filename}. Envie somente XML.`);
    }
    const buffer = await part.toBuffer();
    if (part.file.truncated) throw new Error(`O arquivo ${part.filename} excede o limite permitido.`);
    files.push({ fileName: part.filename, buffer });
  }
  if (!files.length) throw new Error("Selecione ao menos um XML de NF-e.");
  if (files.length > config.MAX_XML_FILES) throw new Error(`O lote excede o limite de ${config.MAX_XML_FILES} arquivos.`);
  return files;
};

export async function apiRoutes(app: FastifyInstance) {
  app.get("/health", async (_request, reply) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return { status: "healthy", database: "connected" };
    } catch {
      return reply.status(503).send({ status: "unhealthy", database: "disconnected" });
    }
  });

  app.get("/api/clients", async () => prisma.client.findMany({ orderBy: { legalName: "asc" } }));

  app.get("/api/clients/:clientId/memory", async (request) => {
    const params = z.object({ clientId: z.string().uuid() }).parse(request.params);
    const client = await prisma.client.findUnique({ where: { id: params.clientId }, select: { id: true } });
    if (!client) throw new Error("Empresa não encontrada para consultar a memória fiscal.");
    const [classifications, contexts] = await Promise.all([
      prisma.productMemory.findMany({ where: { clientId: params.clientId } }),
      prisma.productContextMemory.findMany({ where: { clientId: params.clientId } }),
    ]);
    const byDescription = new Map<string, Record<string, unknown>>();
    for (const entry of classifications) byDescription.set(entry.normalizedDescription, {
      id: entry.id,
      normalizedDescription: entry.normalizedDescription,
      standardNcm: entry.standardNcm,
      standardPisCst: entry.standardPisCst,
      standardCofinsCst: entry.standardCofinsCst,
      hasSt: entry.hasSt,
      source: entry.source,
      confidence: entry.confidence,
      updatedAt: entry.updatedAt,
      destination: null,
      ownership: "UNKNOWN",
    });
    for (const context of contexts) {
      const current = byDescription.get(context.normalizedDescription) ?? {
        id: context.id,
        normalizedDescription: context.normalizedDescription,
        standardNcm: null,
        standardPisCst: null,
        standardCofinsCst: null,
        hasSt: null,
        source: "MANUAL",
        confidence: null,
        updatedAt: context.updatedAt,
      };
      byDescription.set(context.normalizedDescription, { ...current, destination: context.destination, ownership: context.ownership, updatedAt: context.updatedAt });
    }
    return [...byDescription.values()].sort((left, right) => String(left.normalizedDescription).localeCompare(String(right.normalizedDescription), "pt-BR"));
  });

  app.get("/api/clients/:clientId/activities", async (request) => {
    const params = z.object({ clientId: z.string().uuid() }).parse(request.params);
    const client = await prisma.client.findUnique({ where: { id: params.clientId }, select: { id: true } });
    if (!client) throw new Error("Empresa não encontrada para consultar CNAEs.");
    return prisma.clientActivity.findMany({ where: { clientId: params.clientId }, orderBy: [{ isPrimary: "desc" }, { cnae: "asc" }] });
  });

  app.put("/api/clients/:clientId/activities", async (request) => {
    const params = z.object({ clientId: z.string().uuid() }).parse(request.params);
    const input = activitiesSchema.parse(request.body);
    if (new Set(input.activities.map((entry) => entry.cnae)).size !== input.activities.length) throw new Error("Não repita o mesmo CNAE.");
    if (input.activities.filter((entry) => entry.isPrimary).length > 1) throw new Error("Marque no máximo um CNAE como principal.");
    const client = await prisma.client.findUnique({ where: { id: params.clientId }, select: { id: true } });
    if (!client) throw new Error("Empresa não encontrada para salvar CNAEs.");
    await prisma.$transaction(async (transaction) => {
      await transaction.clientActivity.deleteMany({ where: { clientId: params.clientId } });
      if (input.activities.length) await transaction.clientActivity.createMany({ data: input.activities.map((entry) => ({ clientId: params.clientId, ...entry, description: entry.description || null })) });
    });
    return prisma.clientActivity.findMany({ where: { clientId: params.clientId }, orderBy: [{ isPrimary: "desc" }, { cnae: "asc" }] });
  });

  app.post("/api/clients/detect", async (request) => {
    const files = await readXmlFiles(request);
    if (files.length !== 1) throw new Error("Envie exatamente um XML para identificar a empresa.");
    const file = files[0]!;
    const parsed = parseNfeXml(file.buffer);
    return {
      fileName: file.fileName,
      issuer: { ...parsed.issuer, validCnpj: parsed.issuer.cnpj ? isValidCnpj(parsed.issuer.cnpj) : false },
      recipient: { ...parsed.recipient, validCnpj: parsed.recipient.cnpj ? isValidCnpj(parsed.recipient.cnpj) : false },
      suggestedCompetence: parsed.competence,
      nfeKey: parsed.key,
    };
  });

  app.post("/api/clients", async (request, reply) => {
    const input = z.object({
      cnpj: z.string().min(1),
      legalName: z.string().trim().min(2).max(200),
      primaryState: z.string().trim().length(2).toUpperCase().optional().nullable(),
    }).parse(request.body);
    const cnpj = normalizeCnpj(input.cnpj);
    if (!isValidCnpj(cnpj)) throw new Error("O CNPJ informado é inválido.");
    const existing = await prisma.client.findUnique({ where: { cnpj } });
    const client = await prisma.client.upsert({
      where: { cnpj },
      update: {
        legalName: input.legalName,
        primaryState: input.primaryState ?? null,
        taxRegime: TaxRegime.SIMPLES_NACIONAL,
        pisCofinsRegime: PisCofinsRegime.SIMPLES_NACIONAL,
      },
      create: {
        cnpj,
        legalName: input.legalName,
        primaryState: input.primaryState ?? null,
        taxRegime: TaxRegime.SIMPLES_NACIONAL,
        pisCofinsRegime: PisCofinsRegime.SIMPLES_NACIONAL,
      },
    });
    return reply.status(existing ? 200 : 201).send(client);
  });

  app.get("/api/sessions", async () => sessionService.list());

  app.post("/api/sessions", async (request, reply) => {
    const input = z.object({ clientId: z.string().uuid(), competence: competenceSchema }).parse(request.body);
    const session = await sessionService.createOrOpen(input.clientId, input.competence);
    return reply.status(201).send(session);
  });

  app.get("/api/sessions/:sessionId", async (request) => {
    const params = z.object({ sessionId: z.string().uuid() }).parse(request.params);
    return sessionService.get(params.sessionId);
  });

  app.post("/api/sessions/:sessionId/imports", async (request, reply) => {
    const params = z.object({ sessionId: z.string().uuid() }).parse(request.params);
    const files = await readXmlFiles(request);
    const result = await sessionService.importBatch(params.sessionId, files);
    return reply.status(201).send(result);
  });

  app.get("/api/references/summary", async () => referenceData.summary());

  app.get("/api/references/ncm", async (request) => {
    const query = z.object({
      code: z.string().min(1),
      at: z.string().date().optional(),
    }).parse(request.query);
    const reference = await referenceData.findValidNcm(query.code, query.at ? new Date(`${query.at}T12:00:00.000Z`) : new Date());
    return { reference };
  });

  app.get("/api/references/cfop", async (request) => {
    const query = z.object({ code: z.string().min(1), at: z.string().date().optional() }).parse(request.query);
    const normalizedCode = query.code.replace(/\D/g, "");
    const reference = await referenceData.findValidCfop(normalizedCode, query.at ? new Date(`${query.at}T12:00:00.000Z`) : new Date());
    return {
      reference,
      structurallyValid: /^\d{4}$/.test(normalizedCode) && /^[123567]/.test(normalizedCode),
      semanticCoverage: Boolean(reference),
    };
  });

  app.get("/api/settings", async () => ({
    taxRegime: "SIMPLES_NACIONAL",
    aiEnabled: config.AI_ENABLED,
    aiModel: config.OPENAI_MODEL,
    maxXmlFiles: config.MAX_XML_FILES,
    maxXmlSizeMb: config.MAX_XML_SIZE_MB,
    humanValidationRequired: true,
  }));

  app.post("/api/items/:itemId/decision", async (request) => {
    const params = z.object({ itemId: z.string().uuid() }).parse(request.params);
    const input = decisionSchema.parse(request.body);
    return decisionService.apply(params.itemId, input);
  });

  app.post("/api/items/:itemId/cfop-decision", async (request) => {
    const params = z.object({ itemId: z.string().uuid() }).parse(request.params);
    return cfopDecisionService.apply(params.itemId, cfopDecisionSchema.parse(request.body));
  });
}
