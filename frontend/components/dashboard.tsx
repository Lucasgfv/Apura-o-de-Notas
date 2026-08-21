"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCheck } from "lucide-react";
import { useDeferredValue, useMemo, useState } from "react";
import { decideItem, getClients, uploadXmlFiles } from "@/lib/api";
import { demoItems } from "@/lib/demo-data";
import { digitsOnly, formatNcm, taxRegimeLabel } from "@/lib/format";
import type { AssessmentItem, ItemStatus, OperationType } from "@/lib/types";
import { AppShell } from "./app-shell";
import { EvidencePanel } from "./evidence-panel";
import { MobileReconciliationList } from "./mobile-reconciliation-list";
import { ReconciliationTable } from "./reconciliation-table";
import { SummaryBar } from "./summary-bar";
import { Toolbar } from "./toolbar";
import { UploadZone } from "./upload-zone";

const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;

export function Dashboard() {
  const [items, setItems] = useState<AssessmentItem[]>(demoItems);
  const [selectedId, setSelectedId] = useState<string | null>("demo-milho");
  const [operation, setOperation] = useState<OperationType>("ENTRY");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [status, setStatus] = useState<"ALL" | ItemStatus>("ALL");
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [message, setMessage] = useState("");

  const clientsQuery = useQuery({ queryKey: ["clients"], queryFn: getClients });
  const activeClient = clientsQuery.data?.[0];
  const clientLabel = activeClient
    ? `${activeClient.legalName} • ${taxRegimeLabel(activeClient.taxRegime)}`
    : "Mercado Central • Lucro Presumido";

  const uploadMutation = useMutation({
    mutationFn: (files: File[]) => {
      if (!activeClient) throw new Error("O backend ou o cadastro do cliente ainda não está disponível.");
      return uploadXmlFiles(activeClient.id, files);
    },
    onSuccess: (uploaded) => {
      setItems(uploaded);
      setSelectedId(uploaded.find((item) => item.status !== "CORRECT")?.id ?? uploaded[0]?.id ?? null);
      setOperation(uploaded[0]?.operationType ?? "ENTRY");
      setChecked(new Set());
      setMessage(`${uploaded.length} itens processados com rastreabilidade.`);
    },
  });

  const decisionMutation = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "CONFIRM" | "REJECT" }) => decideItem(id, decision),
  });

  const visibleItems = useMemo(() => {
    const query = deferredSearch.trim().toLocaleUpperCase("pt-BR");
    const digits = digitsOnly(query);
    return items.filter((item) => {
      if (item.operationType !== operation) return false;
      if (status !== "ALL" && item.status !== status) return false;
      if (!query) return true;
      return item.productDescription.toLocaleUpperCase("pt-BR").includes(query)
        || digitsOnly(item.ncmXml).includes(digits)
        || digitsOnly(item.suggestedNcm ?? "").includes(digits);
    });
  }, [deferredSearch, items, operation, status]);

  const selectedItem = items.find((item) => item.id === selectedId) ?? null;
  const safeForBulk = visibleItems.filter((item) => checked.has(item.id) && (item.source === "HISTORY_EXACT" || item.source === "HISTORY_FUZZY"));

  const applyDecision = async (id: string, decision: "CONFIRM" | "REJECT") => {
    try {
      if (!id.startsWith("demo-")) await decisionMutation.mutateAsync({ id, decision });
      setItems((current) => current.map((item) => item.id === id
        ? { ...item, status: decision === "CONFIRM" ? "MANUAL_ADJUSTED" : "REJECTED", source: decision === "CONFIRM" ? "MANUAL" : item.source }
        : item));
      setMessage(decision === "CONFIRM" ? "Alteração confirmada e gravada na memória fiscal." : "Sugestão rejeitada e decisão auditada.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível registrar a decisão.");
    }
  };

  const approveBulk = async () => {
    for (const item of safeForBulk) await applyDecision(item.id, "CONFIRM");
    setChecked(new Set());
  };

  const toggleAll = () => {
    setChecked((current) => visibleItems.every((item) => current.has(item.id))
      ? new Set()
      : new Set(visibleItems.map((item) => item.id)));
  };

  const exportCsv = () => {
    const header = ["Produto", "NCM XML", "NCM sugerido", "PIS XML", "PIS sugerido", "COFINS XML", "COFINS sugerido", "Status"];
    const rows = visibleItems.map((item) => [
      item.productDescription, formatNcm(item.ncmXml), formatNcm(item.suggestedNcm), item.pisCstXml,
      item.suggestedPisCst, item.cofinsCstXml, item.suggestedCofinsCst, item.status,
    ]);
    const csv = [header, ...rows].map((row) => row.map(csvCell).join(";")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "apuracao-fiscal.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage("Relatório CSV exportado.");
  };

  return (
    <AppShell
      clientLabel={clientLabel}
      onNewAnalysis={() => document.getElementById("xml-input")?.click()}
      onUnavailable={(label) => setMessage(`${label}: módulo preparado para a próxima etapa do projeto.`)}
      aside={(
        <EvidencePanel
          item={selectedItem}
          busy={decisionMutation.isPending}
          onClose={() => setSelectedId(null)}
          onDecision={(decision) => selectedItem ? void applyDecision(selectedItem.id, decision) : undefined}
        />
      )}
    >
      <UploadZone busy={uploadMutation.isPending} onFiles={(files) => uploadMutation.mutate(files)} />
      <SummaryBar items={items.filter((item) => item.operationType === operation)} />
      <Toolbar
        operation={operation}
        onOperationChange={setOperation}
        search={search}
        onSearchChange={setSearch}
        status={status}
        onStatusChange={setStatus}
        onExport={exportCsv}
      />

      {safeForBulk.length ? (
        <div className="bulk-bar">
          <span>{safeForBulk.length} itens idênticos ao histórico selecionados</span>
          <button type="button" onClick={() => void approveBulk()}><CheckCheck size={18} />Aprovar histórico</button>
        </div>
      ) : null}

      {message || uploadMutation.error ? (
        <div className="live-message" role="status">{uploadMutation.error?.message ?? message}</div>
      ) : null}

      {visibleItems.length ? (
        <>
          <ReconciliationTable
            items={visibleItems}
            selectedId={selectedId}
            checked={checked}
            onSelect={setSelectedId}
            onToggle={(id) => setChecked((current) => {
              const next = new Set(current);
              if (next.has(id)) next.delete(id); else next.add(id);
              return next;
            })}
            onToggleAll={toggleAll}
          />
          <MobileReconciliationList
            items={visibleItems}
            selectedId={selectedId}
            busy={decisionMutation.isPending}
            onSelect={(id) => setSelectedId(id || null)}
            onDecision={(id, decision) => void applyDecision(id, decision)}
          />
        </>
      ) : (
        <div className="empty-state"><strong>Nenhum item encontrado</strong><span>Ajuste a busca, o status ou o tipo de operação.</span></div>
      )}
    </AppShell>
  );
}

