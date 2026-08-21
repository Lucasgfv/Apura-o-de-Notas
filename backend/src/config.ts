import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().min(1),
  BACKEND_PORT: z.coerce.number().int().positive().default(3333),
  FRONTEND_ORIGIN: z.string().url().default("http://localhost:3000"),
  AI_ENABLED: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
  OPENAI_API_KEY: z.string().optional(),
  OPENAI_MODEL: z.string().default("gpt-5-mini"),
  MAX_XML_FILES: z.coerce.number().int().positive().default(50),
  MAX_XML_SIZE_MB: z.coerce.number().int().positive().default(10),
});

export const config = envSchema.parse(process.env);

