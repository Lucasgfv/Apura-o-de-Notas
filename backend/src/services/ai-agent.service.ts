import OpenAI from "openai";
import { config } from "../config.js";
import { prisma } from "../lib/prisma.js";
import type { ParsedNfeItem } from "../types/analysis.js";

export type AiSuggestion = {
  itemNumber: number;
  suggestedNcm: string;
  suggestedPisCst: string;
  suggestedCofinsCst: string;
  hasSt: boolean | null;
  confidence: number;
  reason: string;
  responseId?: string;
  model: string;
  usage?: { inputTokens?: number; outputTokens?: number };
};

const responseSchema = {
  type: "object",
  additionalProperties: false,
  properties: {
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          itemNumber: { type: "integer" },
          suggestedNcm: { type: "string", pattern: "^[0-9]{8}$" },
          suggestedPisCst: { type: "string", pattern: "^[0-9]{2}$" },
          suggestedCofinsCst: { type: "string", pattern: "^[0-9]{2}$" },
          hasSt: { anyOf: [{ type: "boolean" }, { type: "null" }] },
          confidence: { type: "number", minimum: 0, maximum: 1 },
          reason: { type: "string" },
        },
        required: ["itemNumber", "suggestedNcm", "suggestedPisCst", "suggestedCofinsCst", "hasSt", "confidence", "reason"],
      },
    },
  },
  required: ["items"],
} as const;

export class AiAgentService {
  private readonly client = config.AI_ENABLED && config.OPENAI_API_KEY
    ? new OpenAI({ apiKey: config.OPENAI_API_KEY })
    : null;

  async suggest(clientId: string, items: ParsedNfeItem[]): Promise<AiSuggestion[]> {
    if (!this.client || items.length === 0) return [];

    const examples = await prisma.productMemory.findMany({
      where: { clientId, status: "VALIDATED" },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: {
        normalizedDescription: true,
        standardNcm: true,
        standardPisCst: true,
        standardCofinsCst: true,
        hasSt: true,
      },
    });

    const response = await this.client.responses.create({
      model: config.OPENAI_MODEL,
      store: false,
      instructions: [
        "Você auxilia um revisor fiscal brasileiro, mas não substitui fonte normativa nem aprovação humana.",
        "A empresa analisada é optante do Simples Nacional.",
        "Use somente a memória fiscal validada da própria empresa e mantenha todas as sugestões sujeitas à validação humana.",
        "Retorne somente sugestões no schema informado.",
        "O NCM deve ter exatamente oito dígitos. Não invente códigos fora da NCM.",
        "Se a incidência de ICMS-ST não puder ser determinada sem UF/CEST/operação, use null em hasSt.",
        "Explique de forma objetiva a divergência entre descrição e XML.",
      ].join(" "),
      input: JSON.stringify({ examples, items }),
      text: {
        format: {
          type: "json_schema",
          name: "fiscal_suggestions",
          strict: true,
          schema: responseSchema,
        },
      },
    });

    const parsed = JSON.parse(response.output_text) as { items: Omit<AiSuggestion, "model">[] };
    return parsed.items.map((item) => ({
      ...item,
      model: config.OPENAI_MODEL,
      responseId: response.id,
      usage: {
        inputTokens: response.usage?.input_tokens,
        outputTokens: response.usage?.output_tokens,
      },
    }));
  }
}
