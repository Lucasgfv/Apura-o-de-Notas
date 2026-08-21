import { ContributionType, ItemStatus, SuggestionSource } from "@prisma/client";
import type { AnalyzedItem, Evidence, ParsedNfeItem } from "../types/analysis.js";
import { AiAgentService } from "./ai-agent.service.js";
import { MatcherService } from "./matcher.service.js";
import { isValidNcmFormat, normalizeDescription, normalizeNcm, tokenOverlap } from "./normalization.service.js";
import { ReferenceDataService } from "./reference-data.service.js";

const referenceData = new ReferenceDataService();
const matcher = new MatcherService();
const aiAgent = new AiAgentService();
const MIN_OFFICIAL_TEXT_SCORE = 0.35;

const officialEvidence = (reference: NonNullable<Awaited<ReturnType<ReferenceDataService["findValidNcm"]>>>) => ({
  code: reference.code,
  formattedCode: reference.formattedCode,
  description: reference.description,
  fullDescription: reference.fullDescription,
  validFrom: reference.validFrom.toISOString().slice(0, 10),
  validTo: reference.validTo.toISOString().slice(0, 10),
  legalAct: `${reference.legalActType} nº ${reference.legalActNumber}/${reference.legalActYear ?? ""}`,
  sourceVersion: reference.sourceVersion,
});

const localAnalysis = async (clientId: string, item: ParsedNfeItem, at: Date): Promise<AnalyzedItem> => {
  const [reference, memory, pisValid, cofinsValid] = await Promise.all([
    referenceData.findValidNcm(item.ncm, at),
    matcher.find(clientId, item.productDescription),
    referenceData.isValidCst(ContributionType.PIS, item.pisCst, at),
    referenceData.isValidCst(ContributionType.COFINS, item.cofinsCst, at),
  ]);
  const normalizedDescription = normalizeDescription(item.productDescription);
  const normalizedNcm = normalizeNcm(item.ncm);
  const warnings: string[] = [];
  const evidence: Evidence = { warnings };

  if (reference) evidence.officialNcm = officialEvidence(reference);
  if (!isValidNcmFormat(item.ncm)) warnings.push("NCM com formato inválido: esperado código de oito dígitos.");
  else if (!reference) warnings.push("NCM inexistente ou fora da vigência na data da NF-e.");
  if (!pisValid) warnings.push("CST de PIS ausente ou inválido.");
  if (!cofinsValid) warnings.push("CST de COFINS ausente ou inválido.");

  if (memory) {
    evidence.matchedMemory = {
      id: memory.id,
      normalizedDescription: memory.normalizedDescription,
      similarity: memory.similarity,
      scope: memory.scope,
    };
    const differences: string[] = [];
    if (normalizedNcm !== memory.standardNcm) differences.push("NCM diferente do histórico validado");
    if (item.pisCst !== memory.standardPisCst) differences.push("CST PIS diferente do histórico validado");
    if (item.cofinsCst !== memory.standardCofinsCst) differences.push("CST COFINS diferente do histórico validado");

    return {
      ...item,
      normalizedDescription,
      suggestedNcm: memory.standardNcm,
      suggestedPisCst: memory.standardPisCst,
      suggestedCofinsCst: memory.standardCofinsCst,
      suggestedHasSt: memory.hasSt,
      status: !reference
        ? ItemStatus.INVALID_NCM
        : differences.length
          ? ItemStatus.DIVERGENT
          : ItemStatus.CORRECT,
      source: memory.similarity === 1 ? SuggestionSource.HISTORY_EXACT : SuggestionSource.HISTORY_FUZZY,
      confidence: memory.similarity,
      divergenceReason: differences.join("; ") || null,
      evidence,
    };
  }

  let candidate = null;
  if (!reference || tokenOverlap(item.productDescription, reference.fullDescription) < 0.1) {
    candidate = await referenceData.findNcmSuggestion(item.productDescription, at);
    if (reference && candidate && candidate.code !== reference.code) {
      warnings.push("A descrição possui baixa compatibilidade textual com o NCM informado.");
    }
  }

  const acceptedCandidate = candidate && candidate.score >= MIN_OFFICIAL_TEXT_SCORE ? candidate : null;
  if (acceptedCandidate && !reference) evidence.officialNcm = officialEvidence(acceptedCandidate);
  if (!reference && candidate && !acceptedCandidate) {
    warnings.push("A busca textual não alcançou confiança mínima para sugerir um NCM.");
  }

  const divergenceReason = !reference
    ? warnings[0] ?? "NCM inválido"
    : !pisValid || !cofinsValid
      ? "A tributação informada contém CST ausente ou inválido."
      : acceptedCandidate && acceptedCandidate.code !== reference.code
        ? "A descrição do produto requer revisão da classificação NCM."
        : "NCM vigente, mas ainda sem regra histórica validada para este cliente.";

  return {
    ...item,
    normalizedDescription,
    suggestedNcm: acceptedCandidate?.code ?? reference?.code ?? null,
    suggestedPisCst: item.pisCst,
    suggestedCofinsCst: item.cofinsCst,
    suggestedHasSt: null,
    status: !reference
      ? ItemStatus.INVALID_NCM
      : !pisValid || !cofinsValid
        ? ItemStatus.DIVERGENT
        : ItemStatus.REVIEW,
    source: SuggestionSource.UNRESOLVED,
    confidence: acceptedCandidate?.score ?? null,
    divergenceReason,
    evidence,
  };
};

export class AnalysisService {
  async analyze(clientId: string, items: ParsedNfeItem[], issueDate: Date | null): Promise<AnalyzedItem[]> {
    const at = issueDate ?? new Date();
    const local = await Promise.all(items.map((item) => localAnalysis(clientId, item, at)));
    const unresolved = local.filter((item) => item.source === SuggestionSource.UNRESOLVED);
    const suggestions = await aiAgent.suggest(clientId, unresolved);
    if (!suggestions.length) return local;

    const byItem = new Map(suggestions.map((suggestion) => [suggestion.itemNumber, suggestion]));
    return Promise.all(local.map(async (item) => {
      const suggestion = byItem.get(item.itemNumber);
      if (!suggestion) return item;

      const [suggestedReference, pisValid, cofinsValid] = await Promise.all([
        referenceData.findValidNcm(suggestion.suggestedNcm, at),
        referenceData.isValidCst(ContributionType.PIS, suggestion.suggestedPisCst, at),
        referenceData.isValidCst(ContributionType.COFINS, suggestion.suggestedCofinsCst, at),
      ]);
      if (!suggestedReference || !pisValid || !cofinsValid) {
        item.evidence.warnings.push("A sugestão da IA foi descartada porque NCM ou CST não constam como vigentes nas bases de referência.");
        return item;
      }

      const originalNcm = normalizeNcm(item.ncm);
      const hasDifference = originalNcm !== suggestion.suggestedNcm
        || item.pisCst !== suggestion.suggestedPisCst
        || item.cofinsCst !== suggestion.suggestedCofinsCst;

      return {
        ...item,
        suggestedNcm: suggestion.suggestedNcm,
        suggestedPisCst: suggestion.suggestedPisCst,
        suggestedCofinsCst: suggestion.suggestedCofinsCst,
        suggestedHasSt: suggestion.hasSt,
        status: item.status === ItemStatus.INVALID_NCM
          ? ItemStatus.INVALID_NCM
          : hasDifference
            ? ItemStatus.DIVERGENT
            : ItemStatus.REVIEW,
        source: SuggestionSource.AI,
        confidence: suggestion.confidence,
        divergenceReason: suggestion.reason,
        evidence: {
          ...item.evidence,
          ai: {
            model: suggestion.model,
            responseId: suggestion.responseId,
            reason: suggestion.reason,
          },
        },
      };
    }));
  }
}
