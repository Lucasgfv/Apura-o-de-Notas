"use client";

import { ChevronDown, Download, Filter, Search } from "lucide-react";
import type { CfopCheckStatus, ItemStatus, OperationType } from "@/lib/types";

type ToolbarProps = {
  operation: OperationType;
  onOperationChange: (value: OperationType) => void;
  search: string;
  onSearchChange: (value: string) => void;
  status: "ALL" | ItemStatus;
  onStatusChange: (value: "ALL" | ItemStatus) => void;
  cfopStatus: "ALL" | CfopCheckStatus;
  onCfopStatusChange: (value: "ALL" | CfopCheckStatus) => void;
  onExport: () => void;
};

export function Toolbar({ operation, onOperationChange, search, onSearchChange, status, onStatusChange, cfopStatus, onCfopStatusChange, onExport }: ToolbarProps) {
  return (
    <section className="reconciliation-controls">
      <div className="operation-tabs" role="tablist" aria-label="Tipo de operação">
        <button type="button" role="tab" aria-selected={operation === "ENTRY"} className={operation === "ENTRY" ? "active" : ""} onClick={() => onOperationChange("ENTRY")}>Entradas</button>
        <button type="button" role="tab" aria-selected={operation === "EXIT"} className={operation === "EXIT" ? "active" : ""} onClick={() => onOperationChange("EXIT")}>Saídas</button>
      </div>
      <div className="filter-row">
        <label className="search-control">
          <Search size={18} />
          <span className="sr-only">Buscar produto ou NCM</span>
          <input value={search} onChange={(event) => onSearchChange(event.target.value)} placeholder="Buscar produto ou NCM" />
        </label>
        <label className="select-control">
          <Filter size={17} />
          <span className="sr-only">Filtrar por situação do CFOP</span>
          <select value={cfopStatus} onChange={(event) => onCfopStatusChange(event.target.value as "ALL" | CfopCheckStatus)}>
            <option value="ALL">Situação do CFOP</option>
            <option value="CORRETO">CFOP correto</option>
            <option value="ALERTA">CFOP com alerta</option>
            <option value="DIVERGENTE">CFOP divergente</option>
            <option value="CONTEXTO_PENDENTE">Contexto pendente</option>
          </select>
          <ChevronDown size={16} />
        </label>
        <label className="select-control">
          <Filter size={17} />
          <span className="sr-only">Filtrar por status</span>
          <select value={status} onChange={(event) => onStatusChange(event.target.value as "ALL" | ItemStatus)}>
            <option value="ALL">Filtrar por status</option>
            <option value="CORRECT">Corretos</option>
            <option value="DIVERGENT">Divergentes</option>
            <option value="INVALID_NCM">NCM inválido</option>
            <option value="REVIEW">Requer revisão</option>
            <option value="MANUAL_ADJUSTED">Ajustados</option>
          </select>
          <ChevronDown size={16} />
        </label>
        <button className="export-button" type="button" onClick={onExport}><Download size={17} /><span>Exportar</span><ChevronDown size={15} /></button>
      </div>
    </section>
  );
}
