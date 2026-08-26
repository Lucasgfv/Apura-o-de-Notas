"use client";

import { ChevronDown, ChevronUp } from "lucide-react";
import { formatNcm } from "@/lib/format";
import type { AssessmentItem, CfopDecisionRequest, DecisionRequest } from "@/lib/types";
import { EvidencePanel } from "./evidence-panel";
import { StatusIndicator } from "./status-indicator";

type MobileListProps = {
  items: AssessmentItem[];
  selectedId: string | null;
  busy: boolean;
  onSelect: (id: string) => void;
  onDecision: (id: string, request: DecisionRequest) => void;
  onCfopDecision: (id: string, request: CfopDecisionRequest) => void;
};

export function MobileReconciliationList({ items, selectedId, busy, onSelect, onDecision, onCfopDecision }: MobileListProps) {
  return (
    <section className="mobile-list" aria-label="Itens da reconciliação">
      {items.map((item) => {
        const open = selectedId === item.id;
        return (
          <article className={open ? "mobile-row open" : "mobile-row"} key={item.id}>
            <button type="button" className="mobile-row-summary" onClick={() => onSelect(open ? "" : item.id)} aria-expanded={open}>
              <StatusIndicator status={item.status} compact />
              <span className="mobile-product"><strong>{item.productDescription}</strong><code>{formatNcm(item.ncmXml)}</code><small>NCM sugerido: <em>{formatNcm(item.suggestedNcm)}</em></small></span>
              <span><small>PIS</small><strong>{item.pisCstXml ?? "—"}</strong><em>{item.suggestedPisCst && item.suggestedPisCst !== item.pisCstXml ? `→ ${item.suggestedPisCst}` : "TXT + 1"}</em></span>
              <span><small>COFINS</small><strong>{item.cofinsCstXml ?? "—"}</strong><em>{item.suggestedCofinsCst && item.suggestedCofinsCst !== item.cofinsCstXml ? `→ ${item.suggestedCofinsCst}` : "TXT + 1"}</em></span>
              <span><small>ST</small><strong>{item.suggestedHasSt === null ? "—" : item.suggestedHasSt ? "Sim" : "Não"}</strong></span>
              <span><small>CFOP XML → escrituração</small><strong>{item.cfopXml ?? "—"} → {item.suggestedBookkeepingCfop ?? "—"}</strong><em>{item.cfopStatus.replaceAll("_", " ")}</em></span>
              <span className="mobile-status-text"><StatusIndicator status={item.status} /></span>
              {open ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </button>
            {open ? <EvidencePanel item={item} inline busy={busy} onDecision={(request) => onDecision(item.id, request)} onCfopDecision={(request) => onCfopDecision(item.id, request)} /> : null}
          </article>
        );
      })}
    </section>
  );
}
