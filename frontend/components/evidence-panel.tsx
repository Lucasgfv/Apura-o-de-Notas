"use client";

import { AlertTriangle, CheckCircle2, Save, X } from "lucide-react";
import { useState } from "react";
import { buildCorrectionRequest, type CorrectionDraft } from "@/lib/correction";
import { formatNcm, formatPercent } from "@/lib/format";
import type { AssessmentItem, DecisionRequest } from "@/lib/types";
import { StatusIndicator } from "./status-indicator";

const sourceLabel = {
  OFFICIAL: "Tabela NCM oficial",
  HISTORY_EXACT: "Memória fiscal • correspondência exata",
  HISTORY_FUZZY: "Memória fiscal • similaridade",
  AI: "Sugestão assistida por IA",
  MANUAL: "Ajuste manual validado",
  UNRESOLVED: "Aguardando validação",
} as const;

type EvidencePanelProps = {
  item: AssessmentItem | null;
  inline?: boolean;
  busy?: boolean;
  onClose?: () => void;
  onDecision: (request: DecisionRequest) => void;
};

function CorrectionEditor({ item, busy, onSave }: { item: AssessmentItem; busy: boolean; onSave: (request: DecisionRequest) => void }) {
  const [draft, setDraft] = useState<CorrectionDraft>(() => ({
    ncm: item.suggestedNcm ?? item.ncmXml,
    pisCst: item.suggestedPisCst ?? item.pisCstXml ?? "",
    cofinsCst: item.suggestedCofinsCst ?? item.cofinsCstXml ?? "",
    hasSt: item.suggestedHasSt === null ? "" : item.suggestedHasSt ? "true" : "false",
    note: "",
  }));
  const [error, setError] = useState("");

  const update = (field: keyof CorrectionDraft, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setError("");
  };

  return (
    <section className="evidence-section correction-editor">
      <h3>Corrigir classificação</h3>
      <p>Altere os códigos e salve. A correção será validada nas tabelas vigentes e registrada na memória fiscal desta empresa.</p>
      <div className="correction-grid">
        <label><span>NCM correto</span><input aria-label="NCM correto" inputMode="numeric" value={draft.ncm} onChange={(event) => update("ncm", event.target.value)} placeholder="00000000" /></label>
        <label><span>CST PIS</span><input aria-label="CST PIS correto" inputMode="numeric" maxLength={2} value={draft.pisCst} onChange={(event) => update("pisCst", event.target.value)} placeholder="00" /></label>
        <label><span>CST COFINS</span><input aria-label="CST COFINS correto" inputMode="numeric" maxLength={2} value={draft.cofinsCst} onChange={(event) => update("cofinsCst", event.target.value)} placeholder="00" /></label>
        <label><span>ICMS-ST</span><select aria-label="Incidência de ICMS-ST" value={draft.hasSt} onChange={(event) => update("hasSt", event.target.value)}><option value="">Não definido</option><option value="true">Sim</option><option value="false">Não</option></select></label>
      </div>
      <label className="correction-note"><span>Motivo da correção (opcional)</span><textarea value={draft.note} onChange={(event) => update("note", event.target.value)} rows={3} placeholder="Ex.: classificação conferida na documentação do produto" /></label>
      {error ? <div className="correction-error" role="alert">{error}</div> : null}
      <button
        type="button"
        className="primary-button correction-save"
        disabled={busy}
        onClick={() => {
          const result = buildCorrectionRequest(draft);
          if (!result.request) {
            setError(result.error ?? "Revise os códigos informados.");
            return;
          }
          onSave(result.request);
        }}
      >
        <Save size={17} />Salvar correção
      </button>
    </section>
  );
}

export function EvidencePanel({ item, inline = false, busy = false, onClose, onDecision }: EvidencePanelProps) {
  if (!item) return null;
  const official = item.evidence.officialNcm;
  const needsApproval = item.status === "DIVERGENT" || item.status === "INVALID_NCM" || item.status === "REVIEW";
  const canConfirm = needsApproval && Boolean(item.suggestedNcm && item.suggestedPisCst && item.suggestedCofinsCst);

  return (
    <aside className={inline ? "evidence-panel inline" : "evidence-panel"} aria-label={`Evidências de ${item.productDescription}`}>
      <header className="evidence-header">
        <div>
          <h2>{item.productDescription}</h2>
          <StatusIndicator status={item.status} />
        </div>
        {onClose ? <button type="button" className="icon-button" onClick={onClose} aria-label="Fechar evidências"><X size={19} /></button> : null}
      </header>

      <section className="evidence-section">
        <h3>Classificação sugerida</h3>
        <span className="field-label">NCM sugerido</span>
        <code>{formatNcm(item.suggestedNcm)}</code>
        <p>{official?.description ?? "Sem descrição oficial associada."}</p>
        {needsApproval ? (
          <div className="approval-warning"><AlertTriangle size={19} /><span>{canConfirm ? "Sugestão requer aprovação humana" : "Classificação manual necessária"}</span></div>
        ) : (
          <div className="validated-note"><CheckCircle2 size={18} /><span>Regra já validada na memória fiscal</span></div>
        )}
      </section>

      <CorrectionEditor key={item.id} item={item} busy={busy} onSave={onDecision} />

      <section className="evidence-section">
        <h3>Evidência oficial</h3>
        <dl className="evidence-grid">
          <dt>NCM oficial (vigente)</dt><dd><code>{official?.formattedCode ?? formatNcm(item.suggestedNcm)}</code></dd>
          <dt>Descrição</dt><dd>{official?.description ?? "Não disponível"}</dd>
          <dt>Fonte</dt><dd>{official ? `Tabela NCM • vigência ${official.sourceVersion.split("-").reverse().join("/")}` : sourceLabel[item.source]}</dd>
          <dt>Ato legal</dt><dd>{official?.legalAct ?? "Não disponível"}</dd>
          <dt>Confiança</dt><dd className="confidence">{formatPercent(item.confidence)}</dd>
        </dl>
      </section>

      <section className="evidence-section">
        <h3>Comparativo (XML vs. sugerido)</h3>
        <dl className="comparison-grid">
          <dt>NCM no XML</dt><dd><code>{formatNcm(item.ncmXml)}</code></dd>
          <dt>NCM sugerido</dt><dd><code>{formatNcm(item.suggestedNcm)}</code></dd>
          <dt>PIS</dt><dd>{item.pisCstXml ?? "—"} → {item.suggestedPisCst ?? "—"}</dd>
          <dt>COFINS</dt><dd>{item.cofinsCstXml ?? "—"} → {item.suggestedCofinsCst ?? "—"}</dd>
          <dt>Diferença</dt><dd>{item.divergenceReason ?? "Nenhuma divergência identificada."}</dd>
        </dl>
      </section>

      {item.evidence.warnings.length ? (
        <section className="evidence-section warning-list">
          <h3>Pontos de atenção</h3>
          <ul>{item.evidence.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
        </section>
      ) : null}

      <footer className="evidence-actions">
        <button type="button" className="reject-button" disabled={busy} onClick={() => onDecision({ decision: "REJECT" })}>Rejeitar</button>
        <button type="button" className="primary-button" disabled={busy || !canConfirm} onClick={() => onDecision({ decision: "CONFIRM" })}>
          {item.status === "REVIEW" ? "Confirmar classificação" : "Confirmar alteração"}
        </button>
      </footer>
    </aside>
  );
}
