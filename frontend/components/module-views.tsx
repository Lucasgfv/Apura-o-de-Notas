"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BookOpen, CalendarDays, CheckCircle2, CircleHelp, Database, FileCheck2, Plus, Save, Search, Settings, ShieldCheck, TableProperties, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { findCfopReference, findNcmReference, getAppSettings, getClientActivities, getFiscalMemory, getReferenceSummary, putClientActivities } from "@/lib/api";
import { formatNcm, formatPercent } from "@/lib/format";
import type { AssessmentSessionSummary, Client } from "@/lib/types";

const destinationLabel = { RESALE: "Revenda", INDUSTRIALIZATION: "Industrialização", USE_CONSUMPTION: "Uso/consumo", FIXED_ASSET: "Ativo", OTHER: "Outro" } as const;
const ownershipLabel = { OWN_PRODUCTION: "Produção própria", THIRD_PARTY: "Terceiros", UNKNOWN: "Não definido" } as const;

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
        <div className="records-table-wrap"><table className="records-table"><thead><tr><th>Produto normalizado</th><th>NCM</th><th>PIS</th><th>COFINS</th><th>ST</th><th>Destinação</th><th>Natureza</th><th>Confiança</th><th>Atualização</th></tr></thead><tbody>{memoryQuery.data.map((entry) => <tr key={entry.id}><td><strong>{entry.normalizedDescription}</strong><small>{entry.source === "MANUAL" ? "Validado manualmente" : "Histórico confirmado"}</small></td><td><code>{entry.standardNcm ? formatNcm(entry.standardNcm) : "—"}</code></td><td>{entry.standardPisCst ?? "—"}</td><td>{entry.standardCofinsCst ?? "—"}</td><td>{entry.hasSt === null ? "—" : entry.hasSt ? "Sim" : "Não"}</td><td>{entry.destination ? destinationLabel[entry.destination] : "Não definida"}</td><td>{ownershipLabel[entry.ownership]}</td><td>{entry.confidence === null ? "—" : formatPercent(entry.confidence)}</td><td>{new Date(entry.updatedAt).toLocaleString("pt-BR")}</td></tr>)}</tbody></table></div>
      ) : <div className="empty-state"><BookOpen size={28} /><strong>Nenhuma regra validada</strong><span>Ao salvar uma correção ou confirmar uma classificação, ela aparecerá aqui.</span></div>}
    </div>
  );
}

export function ReferencesView() {
  const [code, setCode] = useState("");
  const [cfopCode, setCfopCode] = useState("");
  const summaryQuery = useQuery({ queryKey: ["reference-summary"], queryFn: getReferenceSummary });
  const searchMutation = useMutation({ mutationFn: () => findNcmReference(code) });
  const cfopMutation = useMutation({ mutationFn: () => findCfopReference(cfopCode) });
  const reference = searchMutation.data?.reference;

  return (
    <div className="module-page">
      <ModuleHeader icon={TableProperties} eyebrow="Base fiscal" title="Referências" description="Consulte NCM e as famílias de CFOP com cobertura semântica, sempre pela vigência da operação." />
      <div className="reference-metrics"><article><Database size={21} /><strong>{summaryQuery.data?.ncm.toLocaleString("pt-BR") ?? "—"}</strong><span>NCMs</span></article><article><TableProperties size={21} /><strong>{summaryQuery.data?.cfop ?? "—"}</strong><span>CFOPs cobertos</span></article><article><TableProperties size={21} /><strong>{summaryQuery.data?.mgSt ?? "—"}</strong><span>Regras MG/ST</span></article><article><ShieldCheck size={21} /><strong>{summaryQuery.data?.version ?? "—"}</strong><span>Versão da base</span></article></div>
      <form className="reference-search" onSubmit={(event) => { event.preventDefault(); searchMutation.mutate(); }}><label><span>Consultar NCM</span><div><input aria-label="Código NCM" value={code} onChange={(event) => setCode(event.target.value)} placeholder="Ex.: 2402.20.00" /><button type="submit" className="primary-button" disabled={!code.trim() || searchMutation.isPending}><Search size={17} />Consultar</button></div></label></form>
      {searchMutation.error ? <div className="live-message error" role="alert">{searchMutation.error.message}</div> : searchMutation.data ? reference ? (
        <article className="reference-result"><span className="validated-note"><CheckCircle2 size={18} />NCM vigente encontrado</span><h3><code>{reference.formattedCode}</code> {reference.description}</h3><p>{reference.fullDescription}</p><dl><dt>Vigência</dt><dd>{new Date(reference.validFrom).toLocaleDateString("pt-BR")} a {new Date(reference.validTo).toLocaleDateString("pt-BR")}</dd><dt>Ato legal</dt><dd>{reference.legalActType} nº {reference.legalActNumber}/{reference.legalActYear ?? "—"}</dd><dt>Fonte</dt><dd>{reference.sourceVersion}</dd></dl></article>
      ) : <div className="empty-state"><strong>NCM não encontrado ou fora da vigência atual</strong><span>Confira se o código possui oito dígitos.</span></div> : null}
      <form className="reference-search" onSubmit={(event) => { event.preventDefault(); cfopMutation.mutate(); }}><label><span>Consultar CFOP</span><div><input aria-label="Código CFOP" value={cfopCode} onChange={(event) => setCfopCode(event.target.value.replace(/\D/g, "").slice(0, 4))} placeholder="Ex.: 6102" /><button type="submit" className="primary-button" disabled={!cfopCode.trim() || cfopMutation.isPending}><Search size={17} />Consultar</button></div></label></form>
      {cfopMutation.error ? <div className="live-message error" role="alert">{cfopMutation.error.message}</div> : cfopMutation.data ? cfopMutation.data.reference ? (
        <article className="reference-result"><span className="validated-note"><CheckCircle2 size={18} />CFOP com cobertura semântica</span><h3><code>{cfopMutation.data.reference.code}</code> {cfopMutation.data.reference.description}</h3><dl><dt>Direção</dt><dd>{cfopMutation.data.reference.direction === "ENTRY" ? "Entrada" : "Saída"}</dd><dt>Abrangência</dt><dd>{cfopMutation.data.reference.geographicScope}</dd><dt>Vigência</dt><dd>{new Date(cfopMutation.data.reference.validFrom).toLocaleDateString("pt-BR")} a {cfopMutation.data.reference.validTo ? new Date(cfopMutation.data.reference.validTo).toLocaleDateString("pt-BR") : "vigente"}</dd><dt>Fonte</dt><dd><a href={cfopMutation.data.reference.sourceUrl} target="_blank" rel="noreferrer">{cfopMutation.data.reference.sourceVersion}</a></dd></dl></article>
      ) : <div className="empty-state"><strong>{cfopMutation.data.structurallyValid ? "CFOP estruturalmente válido, sem cobertura semântica nesta versão" : "CFOP inválido"}</strong><span>{cfopMutation.data.structurallyValid ? "A validação ficará como contexto pendente e exige consulta à tabela oficial." : "Use quatro dígitos iniciados por 1, 2, 3, 5, 6 ou 7."}</span></div> : null}
    </div>
  );
}

export function SettingsView({ clients, initialClientId }: { clients: Client[]; initialClientId?: string | null }) {
  const queryClient = useQueryClient();
  const [selectedClientId, setSelectedClientId] = useState(initialClientId ?? clients[0]?.id ?? "");
  const effectiveClientId = selectedClientId || clients[0]?.id || "";
  const activitiesQuery = useQuery({ queryKey: ["activities", effectiveClientId], queryFn: () => getClientActivities(effectiveClientId), enabled: Boolean(effectiveClientId) });
  const [activities, setActivities] = useState<Array<{ cnae: string; description: string; isPrimary: boolean }>>([]);
  const [activityMessage, setActivityMessage] = useState("");
  useEffect(() => {
    if (activitiesQuery.data) setActivities(activitiesQuery.data.map((entry) => ({ cnae: entry.cnae, description: entry.description ?? "", isPrimary: entry.isPrimary })));
  }, [activitiesQuery.data]);
  const saveActivities = useMutation({
    mutationFn: () => putClientActivities(effectiveClientId, activities.map((entry) => ({ ...entry, description: entry.description || null }))),
    onSuccess: async () => { setActivityMessage("CNAEs salvos. Eles serão usados apenas como evidência auxiliar nas próximas análises CFOP."); await queryClient.invalidateQueries({ queryKey: ["activities", effectiveClientId] }); },
    onError: (error) => setActivityMessage(error instanceof Error ? error.message : "Não foi possível salvar os CNAEs."),
  });
  const settingsQuery = useQuery({ queryKey: ["app-settings"], queryFn: getAppSettings });
  const settings = settingsQuery.data;
  return (
    <div className="module-page">
      <ModuleHeader icon={Settings} eyebrow="Ambiente local" title="Configurações" description="Parâmetros operacionais ativos nesta instalação." />
      {settingsQuery.isLoading ? <div className="empty-state"><strong>Carregando configurações...</strong></div> : settingsQuery.error ? <div className="live-message error">{settingsQuery.error.message}</div> : settings ? <div className="settings-grid"><article><span>Regime das empresas</span><strong>Simples Nacional</strong><small>Não há seletor de outros regimes nesta versão.</small></article><article><span>Lote de XML</span><strong>Até {settings.maxXmlFiles} arquivos</strong><small>Máximo de {settings.maxXmlSizeMb} MB por arquivo.</small></article><article><span>Agente de IA</span><strong>{settings.aiEnabled ? `Ativo · ${settings.aiModel}` : "Desativado"}</strong><small>O motor local continua disponível.</small></article><article><span>Validação humana</span><strong>Obrigatória</strong><small>Nenhuma sugestão de CFOP altera o XML ou é confirmada automaticamente.</small></article></div> : null}
      <section className="activities-settings">
        <h3>CNAEs da empresa</h3><p>CNAE é evidência auxiliar para própria/terceiros; nunca será tratado como prova isolada.</p>
        <label className="module-select"><span>Empresa</span><select value={effectiveClientId} onChange={(event) => { setSelectedClientId(event.target.value); setActivityMessage(""); }} disabled={!clients.length}>{!clients.length ? <option value="">Nenhuma empresa cadastrada</option> : null}{clients.map((client) => <option key={client.id} value={client.id}>{client.legalName} — {formatCnpj(client.cnpj)}</option>)}</select></label>
        {activities.map((entry, index) => <div className="activity-row" key={`${index}-${entry.cnae}`}><input aria-label={`CNAE ${index + 1}`} inputMode="numeric" value={entry.cnae} onChange={(event) => setActivities((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, cnae: event.target.value.replace(/\D/g, "").slice(0, 7) } : row))} placeholder="0000000" /><input aria-label={`Descrição do CNAE ${index + 1}`} value={entry.description} onChange={(event) => setActivities((current) => current.map((row, rowIndex) => rowIndex === index ? { ...row, description: event.target.value } : row))} placeholder="Descrição opcional" /><label><input type="radio" name="primary-cnae" checked={entry.isPrimary} onChange={() => setActivities((current) => current.map((row, rowIndex) => ({ ...row, isPrimary: rowIndex === index })))} />Principal</label><button type="button" className="icon-button" aria-label={`Remover CNAE ${entry.cnae || index + 1}`} onClick={() => setActivities((current) => current.filter((_, rowIndex) => rowIndex !== index))}><Trash2 size={17} /></button></div>)}
        <div className="module-actions"><button type="button" className="secondary-button" disabled={!effectiveClientId} onClick={() => setActivities((current) => [...current, { cnae: "", description: "", isPrimary: current.length === 0 }])}><Plus size={17} />Adicionar CNAE</button><button type="button" className="primary-button" disabled={!effectiveClientId || saveActivities.isPending || activities.some((entry) => entry.cnae.length !== 7)} onClick={() => saveActivities.mutate()}><Save size={17} />Salvar CNAEs</button></div>
        {activityMessage ? <div className="live-message" role="status">{activityMessage}</div> : null}
      </section>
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
