"use client";

import { BarChart3, BookOpen, ChevronDown, CircleHelp, FileCheck2, Menu, Plus, Settings, TableProperties, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { AppView } from "@/lib/types";

const navigation: Array<{ label: string; icon: typeof Plus; view: AppView }> = [
  { label: "Nova análise", icon: Plus, view: "ANALYSIS" },
  { label: "Apurações", icon: FileCheck2, view: "ASSESSMENTS" },
  { label: "Memória fiscal", icon: BookOpen, view: "MEMORY" },
  { label: "Referências", icon: TableProperties, view: "REFERENCES" },
];

const support: Array<{ label: string; icon: typeof Settings; view: AppView }> = [
  { label: "Configurações", icon: Settings, view: "SETTINGS" },
  { label: "Ajuda", icon: CircleHelp, view: "HELP" },
];

type AppShellProps = {
  children: ReactNode;
  aside: ReactNode;
  sessionControl: ReactNode;
  title: string;
  activeView: AppView;
  onNewAnalysis: () => void;
  onNavigate: (view: AppView) => void;
};

function Brand() {
  return <div className="brand" aria-label="Apuração Fiscal"><span className="brand-mark"><BarChart3 size={21} strokeWidth={2.2} /></span><span>Apuração Fiscal</span></div>;
}

export function AppShell({ children, aside, sessionControl, title, activeView, onNewAnalysis, onNavigate }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = (view: AppView) => {
    setMobileOpen(false);
    if (view === "ANALYSIS") onNewAnalysis(); else onNavigate(view);
  };

  const renderNavigation = (entries: typeof navigation) => entries.map(({ label, icon: Icon, view }) => (
    <button className={activeView === view ? "nav-item active" : "nav-item"} key={label} type="button" aria-current={activeView === view ? "page" : undefined} onClick={() => navigate(view)}>
      <Icon size={19} /><span>{label}</span>
    </button>
  ));

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="primary-nav" aria-label="Navegação principal">{renderNavigation(navigation)}</nav>
        <div className="sidebar-spacer" />
        <nav className="secondary-nav" aria-label="Suporte">{renderNavigation(support)}</nav>
        <button className="account-switcher" type="button" onClick={() => navigate("SETTINGS")}>
          <span className="avatar">EC</span><span><strong>Escritório Contábil</strong><small>Administrador</small></span><ChevronDown size={16} />
        </button>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="mobile-brand"><Brand /></div>
          <h1>{title}</h1>
          {sessionControl}
          <button className="primary-button new-analysis-button" type="button" onClick={onNewAnalysis}><Plus size={20} /><span>Nova análise</span></button>
          <button className="mobile-menu" type="button" aria-label={mobileOpen ? "Fechar menu" : "Abrir menu"} aria-expanded={mobileOpen} onClick={() => setMobileOpen((open) => !open)}>{mobileOpen ? <X size={25} /> : <Menu size={25} />}</button>
        </header>
        {mobileOpen ? (
          <div className="mobile-menu-backdrop" role="presentation" onClick={() => setMobileOpen(false)}>
            <nav className="mobile-navigation" aria-label="Menu móvel" onClick={(event) => event.stopPropagation()}>
              <div className="mobile-navigation-header"><Brand /><button type="button" className="icon-button" aria-label="Fechar menu" onClick={() => setMobileOpen(false)}><X size={20} /></button></div>
              {renderNavigation(navigation)}
              <div className="mobile-navigation-separator" />
              {renderNavigation(support)}
            </nav>
          </div>
        ) : null}
        <div className="workspace-body"><main className="main-content">{children}</main>{aside}</div>
      </section>
    </div>
  );
}
