import { DecisionType } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { config } from "../config.js";
import { prisma } from "../lib/prisma.js";
import { AssessmentService } from "../services/assessment.service.js";
import { DecisionService } from "../services/decision.service.js";
import { ReferenceDataService } from "../services/reference-data.service.js";

const assessmentService = new AssessmentService();
const decisionService = new DecisionService();
const referenceData = new ReferenceDataService();

const decisionSchema = z.object({
  decision: z.nativeEnum(DecisionType),
  note: z.string().max(1000).optional(),
  ncm: z.string().regex(/^\d{8}$/).optional(),
  pisCst: z.string().regex(/^\d{2}$/).optional(),
  cofinsCst: z.string().regex(/^\d{2}$/).optional(),
  hasSt: z.boolean().optional(),
});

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

  app.get("/api/references/summary", async () => referenceData.summary());

  app.get("/api/assessments/recent", async (request) => {
    const query = z.object({ clientId: z.string().uuid() }).parse(request.query);
    return assessmentService.recent(query.clientId);
  });

  app.post("/api/assessments/upload", async (request, reply) => {
    const fields: Record<string, string> = {};
    const files: Array<{ fileName: string; buffer: Buffer }> = [];

    for await (const part of request.parts()) {
      if (part.type === "file") {
        if (!part.filename.toLowerCase().endsWith(".xml")) {
          throw new Error(`Arquivo não suportado: ${part.filename}. Envie somente XML.`);
        }
        const buffer = await part.toBuffer();
        if (part.file.truncated) throw new Error(`O arquivo ${part.filename} excede o limite permitido.`);
        files.push({ fileName: part.filename, buffer });
      } else {
        fields[part.fieldname] = String(part.value);
      }
    }

    if (!files.length) throw new Error("Selecione ao menos um XML de NF-e.");
    if (files.length > config.MAX_XML_FILES) throw new Error(`O lote excede o limite de ${config.MAX_XML_FILES} arquivos.`);

    let clientId = fields.clientId;
    if (!clientId) {
      clientId = (await prisma.client.findFirst({ select: { id: true } }))?.id;
    }
    if (!clientId) throw new Error("Nenhum cliente cadastrado para receber a apuração.");

    const imports = [];
    for (const file of files) {
      imports.push(await assessmentService.processFile(clientId, file.fileName, file.buffer));
    }

    return reply.status(201).send({
      imports,
      items: imports.flatMap((entry) => entry.items),
    });
  });

  app.post("/api/items/:itemId/decision", async (request) => {
    const params = z.object({ itemId: z.string().uuid() }).parse(request.params);
    const input = decisionSchema.parse(request.body);
    return decisionService.apply(params.itemId, input);
  });
}

