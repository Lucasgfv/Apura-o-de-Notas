"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { BookOpen, CalendarDays, CheckCircle2, CircleHelp, Database, FileCheck2, Search, Settings, ShieldCheck, TableProperties } from "lucide-react";
import { useState } from "react";
import { findNcmReference, getAppSettings, getFiscalMemory, getReferenceSummary } from "@/lib/api";
import { formatNcm, formatPercent } from "@/lib/format";
import type { AssessmentSessionSummary, Client } from "@/lib/types";

const formatCnpj = (value: string) => value.length === 14
  ? value.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5")
  : value;

const formatCompetence = (value: string) => value.split("-").reverse().join("/");

function ModuleHeader({ icon: Icon, eyebrow, title, description }: { icon: typeof BookOpen; eyebrow: string; title: string; description: string }) {
  return (
    <header className="module-header">
      <span><Icon size={24} /></span>
      <div><p>{eyebrow}</p><h2>{title}</h2><small>{description}</small></div>
    </header>
  );
}

export function AssessmentsView({ sessions, loading, onOpen, onNew }: { sessions: AssessmentSessionSummary[]; loading: boolean; onOpen: (id: string) => void; onNew: () => void }) {
  return (
    <div className="module-page">
      <ModuleHeader icon={FileCheck2} eyebrow="Histórico" title="Apurações" description="Reabra uma sessão existente ou inicie uma nova competência." />
      <div className="module-actions"><button type="button" className="primary-button" onClick={onNew}><CalendarDays size={18} />Nova apuração</button></div>
      {loading ? <div className="empty-state"><strong>Carregando apurações...</strong></div> : sessions.length ? (
        <div className="records-table-wrap">
          <table className="records-table"><thead><tr><th>Empresa</th><th>Competência</th><th>NF-e</th><th>Produtos</th><th>Atualizada em</th><th /></tr></thead>
            <tbody>{sessions.map((session) => <tr key={session.id}><td><strong>{session.client.legalName}</strong><small>{formatCnpj(session.client.cnpj)} · Simples Nacional</small></td><td>{formatCompetence(session.competence)}</td><td>{session.counts.imports}</td><td>{session.counts.items}</td><td>{new Date(session.updatedAt).toLocaleString("pt-BR")}</td><td><button type="button" className="secondary-button compact" onClick={() => onOpen(session.id)}>Abrir</button></td></tr>)}</tbody>
          </table>
        </div>
      ) : <div className="empty-state"><strong>Nenhuma apuração encontrada</strong><span>Crie uma sessão para a primeira empresa e competência.</span><button type="button" className="primary-button" onClick={onNew}>Criar primeira apuração</button></div>}
    </div>
  );
}

export function FiscalMemoryView({ clients, initialClientId }: { clients: Client[]; initialClientId?: string | null }) {
  const [selectedClientId, setSelectedClientId] = useState(initialClientId ?? clients[0]?.id ?? "");
  const effectiveClientId = selectedClientId || clients[0]?.id || "";
  const memoryQuery = useQuery({ queryKey: ["memory", effectiveClientId], queryFn: () => getFiscalMemory(effectiveClientId), enabled: Boolean(effectiveClientId) });

  return (
    <div className="module-page">
      <ModuleHeader icon={BookOpen} eyebrow="Regras validadas" title="Memória fiscal" description="Classificações confirmadas ficam restritas à empresa que originou a decisão." />
      <label className="module-select"><span>Empresa</span><select value={effectiveClientId} onChange={(event) => setSelectedClientId(event.target.value)} disabled={!clients.length}>{!clients.length ? <option value="">Nenhuma empresa cadastrada</option> : null}{clients.map((client) => <option key={client.id} value={client.id}>{client.legalName} — {formatCnpj(client.cnpj)}</option>)}</select></label>
      {memoryQuery.isLoading ? <div className="empty-state"><strong>Carregando memória...</strong></div> : memoryQuery.error ? <div className="live-message error" role="alert">{memoryQuery.error.message}</div> : memoryQuery.data?.length ? (
        <div className="records-table-wrap"><table className="records-table"><thead><tr><th>Produto normalizado</th><th>NCM</th><th>PIS</th><th>COFINS</th><th>ST</th><th>Confiança</th><th>Atualização</th></tr></thead><tbody>{memoryQuery.data.map((entry) => <tr key={entry.id}><td><strong>{entry.normalizedDescription}</strong><small>{entry.source === "MANUAL" ? "Validado manualmente" : "Histórico confirmado"}</small></td><td><code>{formatNcm(entry.standardNcm)}</code></td><td>{entry.standardPisCst}</td><td>{entry.standardCofinsCst}</td><td>{entry.hasSt ? "Sim" : "Não"}</td><td>{formatPercent(entry.confidence)}</td><td>{new Date(entry.updatedAt).toLocaleString("pt-BR")}</td></tr>)}</tbody></table></div>
      ) : <div className="empty-state"><BookOpen size={28} /><strong>Nenhuma regra validada</strong><span>Ao salvar uma correção ou confirmar uma classificação, ela aparecerá aqui.</span></div>}
    </div>
  );
}

export function ReferencesView() {
  const [code, setCode] = useState("");
  const summaryQuery = useQuery({ queryKey: ["reference-summary"], queryFn: getReferenceSummary });
  const searchMutation = useMutation({ mutationFn: () => findNcmReference(code) });
  const reference = searchMutation.data?.reference;

  return (
    <div className="module-page">
      <ModuleHeader icon={TableProperties} eyebrow="Base fiscal" title="Referências" description="Consulte a NCM vigente e acompanhe a carga das tabelas de PIS e COFINS." />
      <div className="reference-metrics"><article><Database size={21} /><strong>{summaryQuery.data?.ncm.toLocaleString("pt-BR") ?? "—"}</strong><span>NCMs</span></article><article><TableProperties size={21} /><strong>{summaryQuery.data?.cstPis ?? "—"}</strong><span>CST PIS</span></article><article><TableProperties size={21} /><strong>{summaryQuery.data?.cstCofins ?? "—"}</strong><span>CST COFINS</span></article><article><ShieldCheck size={21} /><strong>{summaryQuery.data?.version ?? "—"}</strong><span>Versão da base</span></article></div>
      <form className="reference-search" onSubmit={(event) => { event.preventDefault(); searchMutation.mutate(); }}><label><span>Consultar NCM</span><div><input aria-label="Código NCM" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Ex.: 2402.20.00" /><button type="submit" className="primary-button" disabled={!code.trim() || searchMutation.isPending}><Search size={17} />Consultar</button></div></label></form>
      {searchMutation.error ? <div className="live-message error" role="alert">{searchMutation.error.message}</div> : searchMutation.data ? reference ? (
        <article className="reference-result"><span className="validated-note"><CheckCircle2 size={18} />NCM vigente encontrado</span><h3><code>{reference.formattedCode}</code> {reference.description}</h3><p>{reference.fullDescription}</p><dl><dt>Vigência</dt><dd>{new Date(reference.validFrom).toLocaleDateString("pt-BR")} a {new Date(reference.validTo).toLocaleDateString("pt-BR")}</dd><dt>Ato legal</dt><dd>{reference.legalActType} nº {reference.legalActNumber}/{reference.legalActYear ?? "—"}</dd><dt>Fonte</dt><dd>{reference.sourceVersion}</dd></dl></article>
      ) : <div className="empty-state"><strong>NCM não encontrado ou fora da vigência atual</strong><span>Confira se o código possui oito dígitos.</span></div> : null}
    </div>
  );
}

export function SettingsView() {
  const settingsQuery = useQuery({ queryKey: ["app-settings"], queryFn: getAppSettings });
  const settings = settingsQuery.data;
  return (
    <div className="module-page">
      <ModuleHeader icon={Settings} eyebrow="Ambiente local" title="Configurações" description="Parâmetros operacionais ativos nesta instalação." />
      {settingsQuery.isLoading ? <div className="empty-state"><strong>Carregando configurações...</strong></div> : settingsQuery.error ? <div className="live-message error">{settingsQuery.error.message}</div> : settings ? <div className="settings-grid"><article><span>Regime das empresas</span><strong>Simples Nacional</strong><small>Não há seletor de outros regimes nesta versão.</small></article><article><span>Lote de XML</span><strong>Até {settings.maxXmlFiles} arquivos</strong><small>Máximo de {settings.maxXmlSizeMb} MB por arquivo.</small></article><article><span>Agente de IA</span><strong>{settings.aiEnabled ? `Ativo · ${settings.aiModel}` : "Desativado"}</strong><small>O motor local continua disponível.</small></article><article><span>Validação humana</span><strong>Obrigatória</strong><small>Nenhuma sugestão alimenta a memória sem confirmação.</small></article></div> : null}
    </div>
  );
}

export function HelpView() {
  return (
    <div className="module-page">
      <ModuleHeader icon={CircleHelp} eyebrow="Guia rápido" title="Ajuda" description="Fluxo recomendado para conferir produtos sem misturar empresas ou competências." />
      <div className="help-steps"><article><span>1</span><div><h3>Crie ou abra uma apuração</h3><p>Selecione a empresa e a competência. O mesmo par sempre reabre a sessão existente.</p></div></article><article><span>2</span><div><h3>Importe os XMLs</h3><p>Arquivos de outra empresa ou mês serão recusados individualmente; duplicados serão identificados.</p></div></article><article><span>3</span><div><h3>Abra o produto</h3><p>Clique na linha ou no ícone de olho para ver evidências e comparar XML com a sugestão.</p></div></article><article><span>4</span><div><h3>Corrija antes de confirmar</h3><p>Informe NCM, CST PIS, CST COFINS e ST no formulário “Corrigir classificação”, depois salve.</p></div></article><article><span>5</span><div><h3>Consulte a memória</h3><p>A correção validada passa a ser reutilizada somente para a mesma empresa.</p></div></article></div>
      <div className="help-warning"><ShieldCheck size={22} /><div><strong>Responsabilidade fiscal</strong><p>O programa apoia a conferência, mas a validação normativa e humana continua obrigatória.</p></div></div>
    </div>
  );
}
