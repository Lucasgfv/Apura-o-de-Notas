import cors from "@fastify/cors";
import multipart from "@fastify/multipart";
import Fastify from "fastify";
import { ZodError } from "zod";
import { config } from "./config.js";
import { apiRoutes } from "./routes/api.routes.js";

export async function createApp() {
  const app = Fastify({
    logger: {
      level: process.env.NODE_ENV === "test" ? "silent" : "info",
    },
  });

  await app.register(cors, {
    origin: config.FRONTEND_ORIGIN,
    methods: ["GET", "POST", "PUT", "OPTIONS"],
  });
  await app.register(multipart, {
    limits: {
      files: config.MAX_XML_FILES,
      fileSize: config.MAX_XML_SIZE_MB * 1024 * 1024,
      fields: 10,
    },
  });
  await app.register(apiRoutes);

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof ZodError) {
      return reply.status(400).send({
        error: "Dados inválidos.",
        details: error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      });
    }

    app.log.error(error);
    const message = error instanceof Error ? error.message : "Erro inesperado.";
    const isClientError = /XML|arquivo|cliente|empresa|sessão|competência|CNPJ|CNAE|item|NCM|CST|CFOP|confirmação|justificativa/i.test(message);
    return reply.status(isClientError ? 400 : 500).send({
      error: isClientError ? message : "Não foi possível concluir a solicitação.",
    });
  });

  return app;
}
