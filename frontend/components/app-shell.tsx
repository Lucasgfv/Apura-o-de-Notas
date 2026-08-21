"use client";

import {
  BarChart3,
  BookOpen,
  Building2,
  ChevronDown,
  CircleHelp,
  FileCheck2,
  Menu,
  Plus,
  Settings,
  TableProperties,
} from "lucide-react";
import type { ReactNode } from "react";

const navigation = [
  { label: "Nova análise", icon: Plus, active: true },
  { label: "Apurações", icon: FileCheck2 },
  { label: "Memória fiscal", icon: BookOpen },
  { label: "Referências", icon: TableProperties },
];

type AppShellProps = {
  children: ReactNode;
  aside: ReactNode;
  clientLabel: string;
  onNewAnalysis: () => void;
  onUnavailable: (label: string) => void;
};

function Brand() {
  return (
    <div className="brand" aria-label="Apuração Fiscal">
      <span className="brand-mark"><BarChart3 size={21} strokeWidth={2.2} /></span>
      <span>Apuração Fiscal</span>
    </div>
  );
}

export function AppShell({ children, aside, clientLabel, onNewAnalysis, onUnavailable }: AppShellProps) {
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Brand />
        <nav className="primary-nav" aria-label="Navegação principal">
          {navigation.map(({ label, icon: Icon, active }) => (
            <button
              className={active ? "nav-item active" : "nav-item"}
              key={label}
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={active ? onNewAnalysis : () => onUnavailable(label)}
            >
              <Icon size={19} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-spacer" />
        <nav className="secondary-nav" aria-label="Suporte">
          <button type="button" className="nav-item" onClick={() => onUnavailable("Configurações")}>
            <Settings size={19} /><span>Configurações</span>
          </button>
          <button type="button" className="nav-item" onClick={() => onUnavailable("Ajuda")}>
            <CircleHelp size={19} /><span>Ajuda</span>
          </button>
        </nav>
        <button className="account-switcher" type="button" onClick={() => onUnavailable("Perfil do escritório")}>
          <span className="avatar">EC</span>
          <span><strong>Escritório Contábil</strong><small>Administrador</small></span>
          <ChevronDown size={16} />
        </button>
      </aside>

      <section className="workspace">
        <header className="topbar">
          <div className="mobile-brand"><Brand /></div>
          <h1>Apuração de produtos</h1>
          <button className="client-switcher" type="button" onClick={() => onUnavailable("Seleção de cliente")}>
            <Building2 size={18} />
            <span>{clientLabel}</span>
            <ChevronDown size={16} />
          </button>
          <button className="primary-button new-analysis-button" type="button" onClick={onNewAnalysis}>
            <Plus size={20} /><span>Nova análise</span>
          </button>
          <button className="mobile-menu" type="button" aria-label="Abrir menu" onClick={() => onUnavailable("Menu")}>
            <Menu size={25} />
          </button>
        </header>
        <div className="workspace-body">
          <main className="main-content">{children}</main>
          {aside}
        </div>
      </section>
    </div>
  );
}

