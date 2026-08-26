"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, CalendarDays, Check, FileSearch, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { createClient, createSession, detectClient } from "@/lib/api";
import type { AssessmentSessionSummary, Client, ClientDetection, DetectedParty } from "@/lib/types";

const currentCompetence = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
};

const formatCnpj = (value: string | null) => {
  if (!value || value.length !== 14) return value ?? "CNPJ ausente";
  return value.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
};

const formatCompetence = (value: string) => {
  const [year, month] = value.split("-");
  return `${month}/${year}`;
};

type SessionSetupProps = {
  clients: Client[];
  sessions: AssessmentSessionSummary[];
  loading: boolean;
  error?: string;
  onOpen: (sessionId: string) => void;
};

export function SessionSetup({ clients, sessions, loading, error, onOpen }: SessionSetupProps) {
  const queryClient = useQueryClient();
  const [selectedClientId, setSelectedClientId] = useState("");
  const [competence, setCompetence] = useState(currentCompetence);
  const [detection, setDetection] = useState<ClientDetection | null>(null);
  const [selectedRole, setSelectedRole] = useState<"issuer" | "recipient" | null>(null);
  const effectiveClientId = selectedClientId || clients[0]?.id || "";

  const sessionMutation = useMutation({
    mutationFn: () => createSession(effectiveClientId, competence),
    onSuccess: async (session) => {
      await queryClient.invalidateQueries({ queryKey: ["sessions"] });
      onOpen(session.id);
    },
  });

  const detectionMutation = useMutation({
    mutationFn: detectClient,
    onSuccess: (result) => {
      setDetection(result);
      setSelectedRole(null);
      if (result.suggestedCompetence) setCompetence(result.suggestedCompetence);
    },
  });

  const registrationMutation = useMutation({
    mutationFn: async () => {
      if (!detection || !selectedRole) throw new Error("Escolha a empresa antes de confirmar o cadastro.");
      const party: DetectedParty = detection[selectedRole];
      if (!party.cnpj || !party.legalName || !party.validCnpj) throw new Error("A parte escolhida não possui CNPJ válido e razão social.");
      return createClient({ cnpj: party.cnpj, legalName: party.legalName, primaryState: party.state });
    },
    onSuccess: async (client) => {
      await queryClient.invalidateQueries({ queryKey: ["clients"] });
      setSelectedClientId(client.id);
      setDetection(null);
      setSelectedRole(null);
    },
  });

  const mutationError = sessionMutation.error ?? detectionMutation.error ?? registrationMutation.error;

  return (
    <div className="session-landing">
      <section className="session-intro">
        <span className="session-intro-icon"><CalendarDays size={26} /></span>
        <div>
          <p className="eyebrow">Simples Nacional</p>
          <h2>Escolha a empresa e a competência</h2>
          <p>Cada sessão reúne entradas e saídas de uma única empresa no mês selecionado. XMLs incompatíveis serão recusados individualmente.</p>
        </div>
      </section>

      <div className="session-grid">
        <section className="session-card">
          <div className="section-heading">
            <Building2 size={20} />
            <div><h3>Nova sessão</h3><p>Uma sessão existente será reaberta automaticamente.</p></div>
          </div>
          <form onSubmit={(event) => { event.preventDefault(); sessionMutation.mutate(); }}>
            <label className="field-stack">
              <span>Empresa</span>
              <select value={effectiveClientId} onChange={(event) => setSelectedClientId(event.target.value)} disabled={!clients.length}>
                {!clients.length ? <option value="">Cadastre uma empresa pelo XML</option> : null}
                {clients.map((client) => <option key={client.id} value={client.id}>{client.legalName} — {formatCnpj(client.cnpj)}</option>)}
              </select>
            </label>
            <label className="field-stack">
              <span>Competência</span>
              <input type="month" required value={competence} onChange={(event) => setCompetence(event.target.value)} />
            </label>
            <button className="primary-button session-submit" type="submit" disabled={!effectiveClientId || !competence || sessionMutation.isPending}>
              {sessionMutation.isPending ? <LoaderCircle className="spin" size={18} /> : <Check size={18} />}
              Criar ou abrir sessão
            </button>
          </form>
        </section>

        <section className="session-card">
          <div className="section-heading">
            <FileSearch size={20} />
            <div><h3>Cadastrar empresa por XML</h3><p>O arquivo só identifica as partes; nada é gravado sem confirmação.</p></div>
          </div>
          <label className={detectionMutation.isPending ? "secondary-button disabled" : "secondary-button"} htmlFor="company-xml-input">
            {detectionMutation.isPending ? <LoaderCircle className="spin" size={18} /> : <FileSearch size={18} />}
            Identificar emitente e destinatário
          </label>
          <input
            className="hidden-file-input"
            id="company-xml-input"
            type="file"
            accept=".xml,text/xml,application/xml"
            disabled={detectionMutation.isPending}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) detectionMutation.mutate(file);
              event.currentTarget.value = "";
            }}
          />

          {detection ? (
            <div className="party-options" role="radiogroup" aria-label="Escolha a empresa do XML">
              {(["issuer", "recipient"] as const).map((role) => {
                const party = detection[role];
                const disabled = !party.validCnpj || !party.legalName;
                return (
                  <label className={selectedRole === role ? "party-option selected" : "party-option"} key={role}>
                    <input type="radio" name="party" checked={selectedRole === role} disabled={disabled} onChange={() => setSelectedRole(role)} />
                    <span><small>{role === "issuer" ? "Emitente" : "Destinatário"}</small><strong>{party.legalName ?? "Razão social ausente"}</strong><em>{formatCnpj(party.cnpj)}{disabled ? " — inválido" : ""}</em></span>
                  </label>
                );
              })}
              <button className="primary-button" type="button" disabled={!selectedRole || registrationMutation.isPending} onClick={() => registrationMutation.mutate()}>
                {registrationMutation.isPending ? <LoaderCircle className="spin" size={18} /> : <Check size={18} />}
                Confirmar cadastro no Simples Nacional
              </button>
            </div>
          ) : null}
        </section>
      </div>

      {error || mutationError ? <div className="live-message error" role="alert">{error ?? mutationError?.message}</div> : null}

      <section className="existing-sessions">
        <div className="section-heading"><CalendarDays size={20} /><div><h3>Sessões existentes</h3><p>Retome a conferência e acrescente novos lotes.</p></div></div>
        {loading ? <p className="muted-copy">Carregando sessões...</p> : sessions.length ? (
          <div className="session-list">
            {sessions.map((session) => (
              <button key={session.id} type="button" onClick={() => onOpen(session.id)}>
                <span><strong>{session.client.legalName}</strong><small>{formatCnpj(session.client.cnpj)} · Simples Nacional</small></span>
                <span><strong>{formatCompetence(session.competence)}</strong><small>{session.counts.imports} NF-e · {session.counts.items} itens</small></span>
              </button>
            ))}
          </div>
        ) : <p className="muted-copy">Nenhuma sessão criada. Cadastre a empresa e abra a primeira competência.</p>}
      </section>
    </div>
  );
}
