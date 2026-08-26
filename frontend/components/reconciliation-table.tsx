"use client";

import { Eye, MoreVertical } from "lucide-react";
import { formatNcm } from "@/lib/format";
import type { AssessmentItem } from "@/lib/types";
import { StatusIndicator } from "./status-indicator";

type ReconciliationTableProps = {
  items: AssessmentItem[];
  selectedId: string | null;
  checked: Set<string>;
  onSelect: (id: string) => void;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
};

function TaxValue({ current, suggested }: { current: string | null; suggested: string | null }) {
  const changed = current !== suggested && suggested !== null;
  return (
    <span className="tax-value">
      <strong>{current ?? "—"}</strong>
      <small className={changed ? "changed" : ""}>{changed ? `→ ${suggested}` : "TXT + 1"}</small>
    </span>
  );
}

const cfopStatusLabel = {
  CORRETO: "Correto",
  ALERTA: "Alerta",
  DIVERGENTE: "Divergente",
  CONTEXTO_PENDENTE: "Contexto pendente",
} as const;

export function ReconciliationTable({ items, selectedId, checked, onSelect, onToggle, onToggleAll }: ReconciliationTableProps) {
  return (
    <section className="desktop-table-wrap" aria-label="Tabela de reconciliação fiscal">
      <table className="reconciliation-table">
        <thead>
          <tr>
            <th className="check-column"><input type="checkbox" aria-label="Selecionar todos" checked={items.length > 0 && items.every((item) => checked.has(item.id))} onChange={onToggleAll} /></th>
            <th>Produto</th>
            <th>NCM • XML / sugerido</th>
            <th>CFOP • XML / escrituração</th>
            <th>PIS • XML / sugerido</th>
            <th>COFINS • XML / sugerido</th>
            <th>ST</th>
            <th>Status</th>
            <th className="action-column">Ação</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const ncmChanged = formatNcm(item.ncmXml) !== formatNcm(item.suggestedNcm);
            return (
              <tr
                key={item.id}
                className={selectedId === item.id ? "selected" : ""}
                tabIndex={0}
                onClick={() => onSelect(item.id)}
                onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") onSelect(item.id); }}
              >
                <td onClick={(event) => event.stopPropagation()}><input type="checkbox" aria-label={`Selecionar ${item.productDescription}`} checked={checked.has(item.id)} onChange={() => onToggle(item.id)} /></td>
                <td><strong className="product-name">{item.productDescription}</strong><small>{item.productCode}</small></td>
                <td><span className="ncm-comparison"><code>{formatNcm(item.ncmXml)}</code><code className={ncmChanged ? "changed" : ""}>{ncmChanged ? formatNcm(item.suggestedNcm) : "—"}</code></span></td>
                <td><span className="ncm-comparison"><code>{item.cfopXml ?? "—"}</code><code className={item.suggestedBookkeepingCfop ? "changed" : ""}>{item.suggestedBookkeepingCfop ?? "—"}</code><small className={`cfop-status ${item.cfopStatus.toLowerCase()}`}>{cfopStatusLabel[item.cfopStatus]}</small></span></td>
                <td><TaxValue current={item.pisCstXml} suggested={item.suggestedPisCst} /></td>
                <td><TaxValue current={item.cofinsCstXml} suggested={item.suggestedCofinsCst} /></td>
                <td>{item.suggestedHasSt === null ? "—" : item.suggestedHasSt ? "Sim" : "Não"}</td>
                <td><StatusIndicator status={item.status} /></td>
                <td>
                  <span className="row-actions">
                    <button type="button" aria-label={`Ver evidências de ${item.productDescription}`} onClick={(event) => { event.stopPropagation(); onSelect(item.id); }}><Eye size={18} /></button>
                    <button type="button" aria-label="Mais ações" onClick={(event) => event.stopPropagation()}><MoreVertical size={17} /></button>
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <footer className="table-footer">
        <span>{items.length} itens</span>
        <span>Linhas por página: <button type="button">25</button></span>
        <span>1–{items.length} de {items.length}</span>
        <span className="pagination-current">1</span>
      </footer>
    </section>
  );
}
