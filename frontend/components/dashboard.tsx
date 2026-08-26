"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCheck } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { decideItem, getClients, getSession, getSessions, uploadSessionXmlFiles } from "@/lib/api";
import { digitsOnly, formatNcm } from "@/lib/format";
import type { AppView, BatchImportResult, DecisionRequest, ItemStatus, OperationType } from "@/lib/types";
import { AppShell } from "./app-shell";
import { BatchResult } from "./batch-result";
import { EvidencePanel } from "./evidence-panel";
import { MobileReconciliationList } from "./mobile-reconciliation-list";
import { AssessmentsView, FiscalMemoryView, HelpView, ReferencesView, SettingsView } from "./module-views";
import { ReconciliationTable } from "./reconciliation-table";
import { SessionSetup } from "./session-setup";
import { SummaryBar } from "./summary-bar";
import { Toolbar } from "./toolbar";
import { UploadZone } from "./upload-zone";

const csvCell = (value: unknown) => `"${String(value ?? "").replaceAll('"', '""')}"`;

const sessionOptionLabel = (legalName: string, cnpj: string, competence: string) => {
  const [year, month] = competence.split("-");
  return `${legalName} · ${cnpj} · ${month}/${year} · Simples Nacional`;
};

export function Dashboard() {
  const queryClient = useQueryClient();
  const [activeView, setActiveView] = useState<AppView>("ANALYSIS");
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [operation, setOperation] = useState<OperationType>("ENTRY");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [status, setStatus] = useState<"ALL" | ItemStatus>("ALL");
  const [checked, setChecked] = useState<Set<string>>(() => new Set());
  const [message, setMessage] = useState("");
  const [batchResult, setBatchResult] = useState<BatchImportResult | null>(null);

  const clientsQuery = useQuery({ queryKey: ["clients"], queryFn: getClients });
  const sessionsQuery = useQuery({ queryKey: ["sessions"], queryFn: getSessions });
  const sessionQuery = useQuery({
    queryKey: ["session", activeSessionId],
    queryFn: () => getSession(activeSessionId!),
    enabled: Boolean(activeSessionId),
  });

  const items = sessionQuery.data?.items ?? [];
  const sessions = sessionsQuery.data ?? [];
  const selectedItem = items.find((item) => item.id === selectedId) ?? null;

  useEffect(() => {
    if (sessionQuery.data?.id === activeSessionId) {
      setOperation(sessionQuery.data.items[0]?.operationType ?? "ENTRY");
    }
  }, [activeSessionId, sessionQuery.data?.id]);

  const uploadMutation = useMutation({
    mutationFn: (files: File[]) => {
      if (!activeSessionId) throw new Error("Selecione uma sessão antes de importar os XMLs.");
      return uploadSessionXmlFiles(activeSessionId, files);
    },
    onSuccess: async (result) => {
      setBatchResult(result);
      setSelectedId(result.processed.find((item) => item.status !== "CORRECT")?.id ?? result.processed[0]?.id ?? selectedId);
      if (result.processed[0]) setOperation(result.processed[0].operationType);
      setChecked(new Set());
      setMessage(`${result.summary.processedItems} item(ns) acrescentados à sessão.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["session", activeSessionId] }),
        queryClient.invalidateQueries({ queryKey: ["sessions"] }),
      ]);
    },
  });

  const decisionMutation = useMutation({
    mutationFn: ({ id, request }: { id: string; request: DecisionRequest }) => decideItem(id, request),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["session", activeSessionId] }),
        queryClient.invalidateQueries({ queryKey: ["memory"] }),
      ]);
    },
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

  const safeForBulk = visibleItems.filter((item) => checked.has(item.id) && (item.source === "HISTORY_EXACT" || item.source === "HISTORY_FUZZY"));

  const applyDecision = async (id: string, request: DecisionRequest) => {
    try {
      await decisionMutation.mutateAsync({ id, request });
      setMessage(request.decision === "REJECT"
        ? "Sugestão rejeitada e decisão auditada."
        : request.decision === "EDIT"
          ? "Correção validada, salva no produto e registrada na memória fiscal desta empresa."
          : "Classificação confirmada na memória fiscal desta empresa.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Não foi possível registrar a decisão.");
    }
  };

  const approveBulk = async () => {
    for (const item of safeForBulk) await applyDecision(item.id, { decision: "CONFIRM" });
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
    anchor.download = `apuracao-${sessionQuery.data?.client.cnpj ?? "fiscal"}-${sessionQuery.data?.competence ?? "sessao"}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage("Relatório CSV exportado.");
  };

  const openSession = (sessionId: string) => {
    setActiveView("ANALYSIS");
    setActiveSessionId(sessionId);
    setSelectedId(null);
    setChecked(new Set());
    setBatchResult(null);
    setMessage("");
  };

  const sessionControl = (
    <label className="client-switcher session-switcher">
      <Building2 size={18} />
      <span className="sr-only">Sessão ativa</span>
      <select value={activeSessionId ?? ""} onChange={(event) => event.target.value ? openSession(event.target.value) : startNewSession()}>
        <option value="">Selecionar sessão</option>
        {sessions.map((session) => <option key={session.id} value={session.id}>{sessionOptionLabel(session.client.legalName, session.client.cnpj, session.competence)}</option>)}
      </select>
    </label>
  );

  const startNewSession = () => {
    setActiveView("ANALYSIS");
    setActiveSessionId(null);
    setSelectedId(null);
    setBatchResult(null);
    setMessage("");
  };

  const currentSession = sessions.find((session) => session.id === activeSessionId);
  const viewTitle: Record<AppView, string> = {
    ANALYSIS: "Apuração de produtos",
    ASSESSMENTS: "Apurações",
    MEMORY: "Memória fiscal",
    REFERENCES: "Referências fiscais",
    SETTINGS: "Configurações",
    HELP: "Ajuda",
  };

  if (activeView !== "ANALYSIS") {
    const moduleContent = activeView === "ASSESSMENTS"
      ? <AssessmentsView sessions={sessions} loading={sessionsQuery.isLoading} onOpen={openSession} onNew={startNewSession} />
      : activeView === "MEMORY"
        ? <FiscalMemoryView clients={clientsQuery.data ?? []} initialClientId={currentSession?.clientId ?? null} />
        : activeView === "REFERENCES"
          ? <ReferencesView />
          : activeView === "SETTINGS"
            ? <SettingsView />
            : <HelpView />;
    return (
      <AppShell sessionControl={sessionControl} title={viewTitle[activeView]} activeView={activeView} onNewAnalysis={startNewSession} onNavigate={setActiveView} aside={null}>
        {moduleContent}
      </AppShell>
    );
  }

  if (!activeSessionId) {
    const loading = clientsQuery.isLoading || sessionsQuery.isLoading;
    const error = clientsQuery.error?.message ?? sessionsQuery.error?.message;
    return (
      <AppShell
        sessionControl={sessionControl}
        title={viewTitle.ANALYSIS}
        activeView={activeView}
        onNewAnalysis={startNewSession}
        onNavigate={setActiveView}
        aside={null}
      >
        <SessionSetup clients={clientsQuery.data ?? []} sessions={sessions} loading={loading} error={error} onOpen={openSession} />
      </AppShell>
    );
  }

  return (
    <AppShell
      sessionControl={sessionControl}
      title={viewTitle.ANALYSIS}
      activeView={activeView}
      onNewAnalysis={startNewSession}
      onNavigate={setActiveView}
      aside={(
        <EvidencePanel
          item={selectedItem}
          busy={decisionMutation.isPending}
          onClose={() => setSelectedId(null)}
          onDecision={(request) => selectedItem ? void applyDecision(selectedItem.id, request) : undefined}
        />
      )}
    >
      {sessionQuery.isLoading ? <div className="empty-state"><strong>Carregando sessão...</strong></div> : null}
      {sessionQuery.error ? <div className="live-message error" role="alert">{sessionQuery.error.message}</div> : null}
      {sessionQuery.data ? (
        <>
          <div className="active-session-banner">
            <span><strong>{sessionQuery.data.client.legalName}</strong><small>CNPJ {sessionQuery.data.client.cnpj} · Simples Nacional</small></span>
            <span><small>Competência</small><strong>{sessionQuery.data.competence.split("-").reverse().join("/")}</strong></span>
          </div>
          <UploadZone busy={uploadMutation.isPending} onFiles={(files) => uploadMutation.mutate(files)} />
          {batchResult ? <BatchResult result={batchResult} /> : null}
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

          {message || uploadMutation.error ? <div className="live-message" role="status">{uploadMutation.error?.message ?? message}</div> : null}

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
                onDecision={(id, request) => void applyDecision(id, request)}
              />
            </>
          ) : (
            <div className="empty-state"><strong>Nenhum item nesta visualização</strong><span>Importe XMLs válidos ou ajuste a operação e os filtros.</span></div>
          )}
        </>
      ) : null}
    </AppShell>
  );
}
