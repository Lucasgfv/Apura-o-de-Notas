"use client";

import { AlertTriangle, CheckCircle2, X } from "lucide-react";
import { formatNcm, formatPercent } from "@/lib/format";
import type { AssessmentItem } from "@/lib/types";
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
  onDecision: (decision: "CONFIRM" | "REJECT") => void;
};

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
        <button type="button" className="reject-button" disabled={busy} onClick={() => onDecision("REJECT")}>Rejeitar</button>
        <button type="button" className="primary-button" disabled={busy || !canConfirm} onClick={() => onDecision("CONFIRM")}>
          {item.status === "REVIEW" ? "Confirmar classificação" : "Confirmar alteração"}
        </button>
      </footer>
    </aside>
  );
}
