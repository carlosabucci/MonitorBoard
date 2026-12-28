import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  LayoutGrid, Inbox as IcoInbox, SquareCheck, Folder, CalendarDays, Users, UserPlus,
  ChartColumn, Briefcase, Wallet, Target, Activity as IcoActivity, Bell, Megaphone,
  MessageSquare, Settings, type LucideIcon,
} from "lucide-react";
import "./App.css";
import "./casca.css";
import {
  type User, type Message, type Task, type Notification,
  type TeamMember, type Activity, type Project, type OKR,
  type Announcement, type Stats, type CalendarEvent, type InboxMessage,
  type TaskChartDay, type MessageChartDay,
  createTask, fetchCalendarEvents, calendarApi, messagesApi,
  usersApi, invitesApi, authApi, preferencesApi, TokenStore,
  fetchStats, fetchMessages, fetchTasks, fetchNotifications,
  fetchTeam, fetchActivity, fetchProjects, fetchOKRs, fetchAnnouncements,
  type ApiUser, type InviteCode, type InviteStats, type UserPreferences,
  type ApiSession,
  feedbackApi, type Feedback, type FeedbackAccessUser, type FeedbackStatus,
  type CreateFeedbackDto,
} from "./api";
import { enable as autostartEnable, disable as autostartDisable, isEnabled as autostartIsEnabled } from "@tauri-apps/plugin-autostart";
import { invoke } from "@tauri-apps/api/core";

//TEMP
import { check } from "@tauri-apps/plugin-updater";
if (import.meta.env.DEV) {
  (window as any).__checkUpdate = check;
}

type AppTheme =
  // Base
  | "light" | "dark" | "system"
  // Dark
  | "midnight" | "ocean" | "forest" | "rose" | "nord"
  | "glass" | "aurora" | "carbon" | "mesh"
  | "crimson" | "dracula" | "catppuccin" | "gruvbox" | "tokyo"
  | "cyberpunk" | "void" | "neon" | "onyx" | "cobalt"
  | "emerald" | "monokai" | "slate" | "sunset" | "copper"
  // Light
  | "warm" | "sepia" | "high-contrast"
  | "sakura" | "lavender" | "mint" | "ivory" | "sand"
  // Custom
  | "custom";
import { useAutoSync } from "./useAutoSync";
import { useUpdater, type UpdaterState } from "./hooks/useUpdater";

import { canAccessPage, filterNavLinks } from "./permissions";
import { AuthScreen } from "./AuthScreen";
import { PageTodo } from "./PageTodo";
import { PageInbox } from "./PageInbox";
import { PageNotification } from "./PageNotification";
import { PageCalendar } from "./PageCalendar";
import { PageFinances } from "./PageFinances";
import { PageReports } from "./PageReports";
import { PageProjects } from "./PageProjects";
import { PageOKR } from "./PageOkr";
import { PageHiring } from "./PageHiring";
import { PagePulse }  from "./Pagepulse";
import { Painel, type PainelTarefa } from "./Painel";
import { Tarefas, type TarefaItem } from "./Tarefas";
import { Projetos, type ProjetoItem } from "./Projetos";
import { Relatorios } from "./Relatorios";
import { Financeiro } from "./Financeiro";
import { Calendario, type EventoCalendario } from "./Calendario";
import { Inbox, type MensagemInbox } from "./Inbox";
import { Notificacoes, type Notificacao, type TipoNotificacao } from "./Notificacoes";
import { Equipe, type MembroEquipe, type PapelEquipe } from "./Equipe";
import { Okrs, type ObjetivoOkr } from "./Okrs";
import { Pulse } from "./Pulse";
import { Comunicados, type Comunicado } from "./Comunicados";
import { Preferencias } from "./Preferencias";
import { Gestao, type Convite } from "./Gestao";
import { Feedback as TelaFeedback, type Relato, type AcessoFeedback } from "./Feedback";
import { Recrutamento } from "./Recrutamento";

/**
 * Interruptor da troca de telas.
 *
 * As telas refeitas com o kit convivem com as antigas enquanto a ligação com a
 * API não termina (#286). Ligado, o app mostra as novas; desligado, volta às
 * antigas sem tocar em mais nada. Quando todas as telas estiverem ligadas e
 * com dado real, as antigas saem do repo e este interruptor vai junto.
 */
const TELAS_NOVAS = true;

/**
 * Telas novas que já mostram dados reais (#286).
 *
 * Enquanto uma tela nova ainda depender de dado de exemplo, ela não entra: o
 * app mostra a tela antiga, com dado real, em vez de um desenho bonito com
 * número inventado. Quando o mapeamento da tela entra, o nome dela entra aqui.
 */
const TELAS_COM_DADOS_REAIS: ReadonlySet<string> = new Set([
  "overview",
  "todo",
  "projects",
  "team",
  "notifications",
  "okr",
  "calendar",
  "announcements",
  "inbox",
  "settings",
  "management",
  "feedback",
]);

const telaNova = (pagina: string): boolean => TELAS_NOVAS && TELAS_COM_DADOS_REAIS.has(pagina);

/**
 * Temas escuros do app. O ui-kit usa `data-mb-tema="escuro"` para trocar os
 * próprios tokens, então a lista mora aqui, num lugar só: quem pintar o app
 * de escuro também pinta o kit.
 */
const TEMAS_ESCUROS: string[] = [
  "dark", "midnight", "nord", "ocean", "forest",
  "rose", "glass", "aurora", "carbon", "crimson",
];

type Page = "overview" | "inbox" | "todo" | "notifications" | "calendar" | "team" | "projects" | "okr" | "reports" | "announcements" | "settings" | "finances" | "hiring" | "pulse" | "management" | "feedback";
type Role = "admin" | "employee";
type SettingsTab = "conta" | "seguranca" | "notificacoes" | "aparencia" | "privacidade" | "integracoes";

// ─── RBAC: CARGOS & PERMISSÕES ───────────────────────────────────────────────
type RoleName =
  | "owner" | "admin" | "manager" | "tech_lead"
  | "hr" | "recruiter" | "finance" | "legal"
  | "senior_dev" | "senior_designer" | "senior_pm"
  | "team_lead" | "devops" | "data_analyst" | "qa_engineer"
  | "employee" | "junior_dev" | "junior_designer" | "junior_pm"
  | "intern" | "pending";

type Permission =
  | "view:payroll" | "view:finance_reports" | "view:hr_notes"
  | "view:audit_logs" | "view:security_events" | "view:team_performance"
  | "view:org_chart" | "view:inbox_team" | "create:okr" | "edit:okr"
  | "manage:roles" | "manage:users" | "manage:integrations"
  | "approve:deploy" | "approve:pr" | "invite:member" | "offboard:member";

const ROLE_PERMISSIONS: Record<RoleName, Permission[] | ["*"]> = {
  owner:            ["*"],
  admin:            ["view:payroll","view:finance_reports","view:hr_notes","view:audit_logs","view:security_events","view:team_performance","view:org_chart","view:inbox_team","create:okr","edit:okr","manage:roles","manage:users","manage:integrations","approve:deploy","approve:pr","invite:member","offboard:member"],
  manager:          ["view:team_performance","view:org_chart","create:okr","approve:deploy","approve:pr","invite:member"],
  tech_lead:        ["view:org_chart","approve:deploy","approve:pr"],
  hr:               ["view:payroll","view:hr_notes","view:team_performance","invite:member","offboard:member"],
  recruiter:        ["view:hr_notes","invite:member"],
  finance:          ["view:payroll","view:finance_reports"],
  legal:            ["view:audit_logs","view:security_events"],
  senior_dev:       ["approve:pr","approve:deploy"],
  senior_designer:  ["approve:pr"],
  senior_pm:        ["view:team_performance","create:okr","approve:pr"],
  team_lead:        ["view:team_performance","view:org_chart","approve:pr"],
  devops:           ["approve:deploy","view:audit_logs","view:security_events"],
  data_analyst:     ["view:finance_reports","view:team_performance"],
  qa_engineer:      ["approve:pr"],
  employee:         [],
  junior_dev:       [],
  junior_designer:  [],
  junior_pm:        [],
  intern:           [],
  pending:          [],
};

const ROLE_META: Record<RoleName, { label: string; color: string; bg: string; sidebarColor: string }> = {
  owner:           { label: "Owner",           color: "#fff",          bg: "linear-gradient(135deg,#1d1d1f,#3a3a3c)",  sidebarColor: "#f5f5f7"      },
  admin:           { label: "Administrador",   color: "var(--blue)",   bg: "var(--blue-tint)",                         sidebarColor: "var(--blue)"  },
  manager:         { label: "Manager",         color: "var(--orange)", bg: "var(--orange-tint)",                       sidebarColor: "var(--orange)"},
  tech_lead:       { label: "Tech Lead",       color: "var(--indigo)", bg: "rgba(88,86,214,0.12)",                     sidebarColor: "var(--indigo)"},
  hr:              { label: "RH / Pessoas",    color: "var(--purple)", bg: "var(--purple-tint)",                       sidebarColor: "var(--purple)"},
  recruiter:       { label: "Recrutamento",    color: "var(--teal)",   bg: "rgba(50,173,230,0.12)",                    sidebarColor: "var(--teal)"  },
  finance:         { label: "Financeiro",      color: "var(--green)",  bg: "var(--green-tint)",                        sidebarColor: "var(--green)" },
  legal:           { label: "Jurídico",        color: "var(--red)",    bg: "var(--red-tint)",                          sidebarColor: "var(--red)"   },
  senior_dev:      { label: "Senior Dev",      color: "var(--teal)",   bg: "rgba(50,173,230,0.12)",                    sidebarColor: "var(--teal)"  },
  senior_designer: { label: "Senior Design",  color: "var(--purple)", bg: "var(--purple-tint)",                       sidebarColor: "var(--purple)"},
  senior_pm:       { label: "Senior PM",       color: "var(--orange)", bg: "var(--orange-tint)",                       sidebarColor: "var(--orange)"},
  team_lead:       { label: "Team Lead",       color: "var(--green)",  bg: "var(--green-tint)",                        sidebarColor: "var(--green)" },
  devops:          { label: "DevOps",          color: "var(--red)",    bg: "var(--red-tint)",                          sidebarColor: "var(--red)"   },
  data_analyst:    { label: "Data Analyst",    color: "var(--blue)",   bg: "var(--blue-tint)",                         sidebarColor: "var(--blue)"  },
  qa_engineer:     { label: "QA Engineer",     color: "var(--indigo)", bg: "rgba(88,86,214,0.12)",                     sidebarColor: "var(--indigo)"},
  employee:        { label: "Funcionário",     color: "var(--green)",  bg: "var(--green-tint)",                        sidebarColor: "var(--green)" },
  junior_dev:      { label: "Junior Dev",      color: "var(--teal)",   bg: "rgba(50,173,230,0.10)",                    sidebarColor: "var(--teal)"  },
  junior_designer: { label: "Junior Design",   color: "var(--purple)", bg: "var(--purple-tint)",                       sidebarColor: "var(--purple)"},
  junior_pm:       { label: "Junior PM",       color: "var(--orange)", bg: "var(--orange-tint)",                       sidebarColor: "var(--orange)"},
  intern:          { label: "Estagiário",      color: "var(--text3)",  bg: "var(--surface-inset)",                     sidebarColor: "var(--text3)" },
  pending:         { label: "Aguardando cargo",color: "var(--text4)",  bg: "var(--surface-inset)",                     sidebarColor: "var(--text4)" },
};

function hasPermission(roleName: RoleName, perm: Permission): boolean {
  const perms = ROLE_PERMISSIONS[roleName];
  return perms[0] === "*" || (perms as Permission[]).includes(perm);
}



// ─── ICON ────────────────────────────────────────────────────────────────────
// Glifos preenchidos da navegação. O mockup usa ícones sólidos, e a linha
// fina do conjunto antigo deixava o menu com cara de rascunho.
const ICONES_CHEIOS: Record<string, React.ReactElement> = {
  "layout-grid": <><rect x="3" y="3" width="7.6" height="7.6" rx="1.6"/><rect x="13.4" y="3" width="7.6" height="7.6" rx="1.6"/><rect x="3" y="13.4" width="7.6" height="7.6" rx="1.6"/><rect x="13.4" y="13.4" width="7.6" height="7.6" rx="1.6"/></>,
  "mail": <><path d="M2 6.6V18a2.4 2.4 0 0 0 2.4 2.4h15.2A2.4 2.4 0 0 0 22 18V6.6l-9.1 5.7a1.8 1.8 0 0 1-1.8 0L2 6.6z"/><path d="M2.6 4.8A2.4 2.4 0 0 1 4.4 4h15.2a2.4 2.4 0 0 1 1.8.8L12 11 2.6 4.8z"/></>,
  "check-square": <path fillRule="evenodd" d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm11.3 4.3-5.6 6.3-2.6-2.5a1.1 1.1 0 0 0-1.6 1.5l3.4 3.3a1.1 1.1 0 0 0 1.6-.05l6.4-7.1a1.1 1.1 0 0 0-1.6-1.5z"/>,
  "folder": <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h3.9a2 2 0 0 1 1.6.8l1 1.4h6.5A2.5 2.5 0 0 1 21 8.7v9.8A2.5 2.5 0 0 1 18.5 21h-13A2.5 2.5 0 0 1 3 18.5v-12z"/>,
  "calendar": <path fillRule="evenodd" d="M8 2a1 1 0 0 1 1 1v1h6V3a1 1 0 1 1 2 0v1h1.5A2.5 2.5 0 0 1 21 6.5v11A2.5 2.5 0 0 1 18.5 20h-13A2.5 2.5 0 0 1 3 17.5v-11A2.5 2.5 0 0 1 5.5 4H7V3a1 1 0 0 1 1-1zM5 9v8.5c0 .3.2.5.5.5h13c.3 0 .5-.2.5-.5V9H5z"/>,
  "users": <><path d="M9 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 9.5c3.6 0 6.5 1.9 6.5 4.2V19a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-2.3c0-2.3 2.9-4.2 6.5-4.2z"/><path d="M17 5a3.2 3.2 0 0 1 0 6.4 3.2 3.2 0 0 1 0-6.4zm0 7.8c2.6.3 4.5 1.8 4.5 3.7V19a1 1 0 0 1-1 1h-2.6v-2.3c0-1.7-.9-3.3-2.4-4.5.5-.2 1-.3 1.5-.4z"/></>,
  "user-plus": <><path d="M9.4 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm0 9.5c3.6 0 6.5 1.9 6.5 4.2V19a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-2.3c0-2.3 2.9-4.2 6.5-4.2z"/><path d="M19 2.4a1 1 0 0 1 1 1v1.8h1.8a1 1 0 1 1 0 2H20v1.8a1 1 0 1 1-2 0V7.2h-1.8a1 1 0 1 1 0-2H18V3.4a1 1 0 0 1 1-1z"/></>,
  "bar-chart-2": <><rect x="3" y="12" width="4.6" height="9" rx="1.6"/><rect x="9.7" y="4" width="4.6" height="17" rx="1.6"/><rect x="16.4" y="8" width="4.6" height="13" rx="1.6"/></>,
  "briefcase": <path fillRule="evenodd" d="M9 3h6a2 2 0 0 1 2 2v1h3A2.5 2.5 0 0 1 22.5 8.5V11h-21V8.5A2.5 2.5 0 0 1 4 6h3V5a2 2 0 0 1 2-2zm0 2v1h6V5H9zM1.5 13h21v5.5A2.5 2.5 0 0 1 20 21H4a2.5 2.5 0 0 1-2.5-2.5V13z"/>,
  "target": <path fillRule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 3.2a6.8 6.8 0 1 0 0 13.6 6.8 6.8 0 0 0 0-13.6zm0 3.2a3.6 3.6 0 1 1 0 7.2 3.6 3.6 0 0 1 0-7.2z"/>,
  "zap": <path d="M13.6 2.2 4.4 12.5a1 1 0 0 0 .8 1.7h4.6l-1.4 7.6a1 1 0 0 0 1.8.8l9.2-10.3a1 1 0 0 0-.8-1.7h-4.6l1.4-7.6a1 1 0 0 0-1.8-.8z"/>,
  "ticket": <path d="M4 5h16a2 2 0 0 1 2 2v2.2a2.8 2.8 0 0 0 0 5.6V17a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-2.2a2.8 2.8 0 0 0 0-5.6V7a2 2 0 0 1 2-2z"/>,
  "bell": <path d="M12 2a6.5 6.5 0 0 0-6.5 6.5c0 6.2-2.4 7.9-2.4 7.9a1 1 0 0 0 .6 1.8h16.6a1 1 0 0 0 .6-1.8s-2.4-1.7-2.4-7.9A6.5 6.5 0 0 0 12 2zm0 19.6a2.6 2.6 0 0 1-2.5-2h5a2.6 2.6 0 0 1-2.5 2z"/>,
  "megaphone": <path d="M20.5 2.3 8.6 8H5a3 3 0 0 0-3 3v1a3 3 0 0 0 3 3h1.2l1.6 5.2a1.4 1.4 0 0 0 2.7-.8l-1.3-4.3 11.3 5.4a1 1 0 0 0 1.4-.9V3.2a1 1 0 0 0-1.4-.9z"/>,
  "alert-circle": <path fillRule="evenodd" d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20zm0 4.6a1.2 1.2 0 0 0-1.2 1.3l.4 5.4a.8.8 0 0 0 1.6 0l.4-5.4A1.2 1.2 0 0 0 12 6.6zm0 9.2a1.3 1.3 0 1 0 0 2.6 1.3 1.3 0 0 0 0-2.6z"/>,
  "message-square": <path d="M4 3h16a2.5 2.5 0 0 1 2.5 2.5v9A2.5 2.5 0 0 1 20 17h-6.6l-4.1 3.6a1 1 0 0 1-1.6-.8V17H4a2.5 2.5 0 0 1-2.5-2.5v-9A2.5 2.5 0 0 1 4 3z"/>,
};


// Glifo de alternar a barra lateral, desenhado a partir da referência do
// sidebar-toggle-icon: retângulo externo preenchido, painel interno vazado na
// cor do fundo da sidebar. Fechado = coluna estreita, aberto = painel largo.
const ALT_CONTORNO = "M11 3H13C16.7712 3 18.6569 3 19.8284 4.17157C21 5.34315 21 7.22876 21 11V13C21 16.7712 21 18.6569 19.8284 19.8284C18.6569 21 16.7712 21 13 21H11C7.2288 21 5.3431 21 4.1716 19.8284C3 18.6569 3 16.7712 3 13V11C3 7.22876 3 5.34315 4.1716 4.17157C5.3431 3 7.2288 3 11 3Z";
const ALT_PAINEL_FECHADO = "M10 5.5 C10 4.793 10 4.439 9.780 4.220 C9.560 4 9.207 4 8.5 4 H8.5 C6.379 4 5.318 4 4.659 4.659 C4 5.318 4 6.379 4 8.5 V15.5 C4 17.621 4 18.682 4.659 19.341 C5.318 20 6.379 20 8.5 20 H8.5 C9.207 20 9.561 20 9.780 19.780 C10 19.561 10 19.207 10 18.5 V5.5 Z";
const ALT_PAINEL_ABERTO = "M14 6 C14 5.057 14 4.586 13.707 4.293 C13.414 4 12.943 4 12 4 H10 C7.172 4 5.757 4 4.879 4.879 C4 5.757 4 7.172 4 10 V14 C4 16.828 4 18.243 4.879 19.121 C5.757 20 7.172 20 10 20 H12 C12.943 20 13.414 20 13.707 19.707 C14 19.414 14 18.943 14 18 V6 Z";

function IconeAlternarSidebar({ aberto, size = 16 }: { aberto: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d={ALT_CONTORNO} fill="currentColor" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />
      <path d={aberto ? ALT_PAINEL_ABERTO : ALT_PAINEL_FECHADO} fill="var(--casca-fundo)" />
    </svg>
  );
}


// Quatro glifos do menu desenhados a partir do mockup: caixa de entrada, as
// quatro barras dos relatórios, o cartão do financeiro e a maleta da gestão.
// Entram antes dos ícones de biblioteca, só na navegação (filled).
const ICONES_MENU: Record<string, React.ReactElement> = {
  "layout-grid": <>
    <rect x="2.8" y="2.8" width="8.2" height="8.2" rx="3" />
    <rect x="13" y="2.8" width="8.2" height="8.2" rx="3" />
    <rect x="2.8" y="13" width="8.2" height="8.2" rx="3" />
    <rect x="13" y="13" width="8.2" height="8.2" rx="3" />
  </>,
  "mail": <>
    <rect x="2" y="4.6" width="20" height="15" rx="4.6" />
    <path d="M2 11.8h4.6c.8 2.3 2.5 3.5 5 3.5s4.2-1.2 5-3.5H22" />
  </>,
  "check-square": <>
    <rect x="2.8" y="2.8" width="18.4" height="18.4" rx="5.6" />
    <path d="m7.8 12.3 3 3.1 5.4-6" strokeWidth={1.7} />
  </>,
  "folder": <>
    <path d="M2.8 19.8V7.2a2.2 2.2 0 0 1 2.2-2.2h2.6l2.2 2.8h9.2a2.2 2.2 0 0 1 2.2 2.2v9.8a2.2 2.2 0 0 1-2.2 2.2H5a2.2 2.2 0 0 1-2.2-2.2z" />
  </>,
  "calendar": <>
    <path d="M8.2 2.4v2.8M15.8 2.4v2.8" />
    <rect x="2.9" y="4.6" width="18.2" height="16.2" rx="4" />
    <path d="M2.9 9.5h18.2" strokeWidth={1.75} />
    <circle cx="7.4" cy="16.1" r="1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="16.1" r="1" fill="currentColor" stroke="none" />
    <circle cx="16.6" cy="16.1" r="1" fill="currentColor" stroke="none" />
  </>,
  "users": <>
    <circle cx="9" cy="7.6" r="4" />
    <path d="M2.4 20.4v-1.5a4.5 4.5 0 0 1 4.5-4.5h4.2a4.5 4.5 0 0 1 4.5 4.5v1.5" />
    <path d="M16.6 4.2a4 4 0 0 1 0 7.6" />
    <path d="M18.4 14.6a4.4 4.4 0 0 1 3.2 4.3v1.5" />
  </>,
  "user-plus": <>
    <circle cx="9" cy="7.4" r="3.9" />
    <path d="M2.6 20.4v-1.4a4.6 4.6 0 0 1 4.6-4.6h2.6" />
    <path d="M18.8 13.9v6.4M15.6 17.1h6.4" strokeWidth={1.3} />
  </>,
  "bar-chart-2": <>
    <path d="M5.4 20.4v-7.2" strokeWidth={3.6} />
    <path d="M12 20.4V6.6" strokeWidth={3.6} />
    <path d="M18.6 20.4v-10" strokeWidth={3.6} />
  </>,
  "briefcase": <>
    <rect x="2" y="5.6" width="20" height="13" rx="3.9" />
    <path d="M5.4 12.1h5" />
    <path d="M10.4 9 15.8 12.1 10.4 15.2" strokeWidth={1.7} />
  </>,
  "target": <>
    <circle cx="12" cy="12" r="9.4" strokeWidth={1.5} />
    <circle cx="12" cy="12" r="5.2" strokeWidth={1.45} />
    <circle cx="12" cy="12" r="1.7" fill="currentColor" stroke="none" />
  </>,
  "zap": <>
    <path d="M1.8 13.6h3.6l2.2-6.4 3.6 12.4 2.4-6h6.4" strokeWidth={1.7} />
  </>,
  "ticket": <>
    <rect x="2" y="8.8" width="20" height="12" rx="3.5" />
    <path d="M9.6 8.8V7.3a2.4 2.4 0 0 1 2.4-2.4h0a2.4 2.4 0 0 1 2.4 2.4v1.5" />
    <path d="M2 13.2h20" />
  </>,
};

// Conjunto da navegação: glifos preenchidos e arredondados, no estilo do mockup.
const ICONES_NAV: Record<string, LucideIcon> = {
  "layout-grid": LayoutGrid,
  "mail": IcoInbox,
  "check-square": SquareCheck,
  "folder": Folder,
  "calendar": CalendarDays,
  "users": Users,
  "user-plus": UserPlus,
  "bar-chart-2": ChartColumn,
  "briefcase": Wallet,
  "target": Target,
  "zap": IcoActivity,
  "ticket": Briefcase,
  "bell": Bell,
  "megaphone": Megaphone,
  "message-square": MessageSquare,
  "settings": Settings,
};

function Icon({ name, size = 15, sw = 1.5, filled = false }: { name: string; size?: number; sw?: number; filled?: boolean }) {
  const icons: Record<string, React.ReactElement> = {
    "layout-dashboard": <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    "layout-grid":      <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    "mail":             <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></>,
    "check-square":     <><path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
    "bell":             <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></>,
    "calendar":         <><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></>,
    "users":            <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    "folder":           <><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></>,
    "target":           <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>,
    "bar-chart-2":      <><path d="M18 20V10M12 20V4M6 20v-6"/></>,
    "megaphone":        <><path d="m3 11 19-9-9 19-2-8-8-2z"/></>,
    "settings":         <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></>,
    "more-horizontal":  <><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></>,
    "search":           <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></>,
    "moon":             <><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></>,
    "sun":              <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></>,
    "user-circle":      <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/></>,
    "x":                <><path d="M18 6 6 18M6 6l12 12"/></>,
    "plus":             <><path d="M5 12h14M12 5v14"/></>,
    "chevron-right":    <><path d="m9 18 6-6-6-6"/></>,
    "chevron-left":     <><path d="m15 18-6-6 6-6"/></>,
    "check-circle":     <><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></>,
    "alert-circle":     <><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></>,
    "message-square":   <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>,
    "file-text":        <><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14,2 14,8 20,8"/><path d="M10 13H8M16 17H8M16 13h-2"/></>,
    "user":             <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    "lock":             <><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></>,
    "globe":            <><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></>,
    "palette":          <><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></>,
    "shield":           <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
    "download":         <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>,
    "eye":              <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>,
    "eye-off":          <><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><path d="m1 1 22 22"/></>,
    "arrow-left":       <><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></>,
    "check":            <><path d="M20 6 9 17l-5-5"/></>,
    "shield-check":     <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></>,
    "briefcase":        <><rect x="2" y="7" width="20" height="14" rx="2" ry="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/></>,
    "menu":             <><path d="M3 12h18M3 6h18M3 18h18"/></>,
    "log-out":          <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></>,
    "trash-2":          <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
    "key":              <><circle cx="7.5" cy="15.5" r="5.5"/><path d="m21 2-9.6 9.6"/><path d="m15.5 7.5 3 3L22 7l-3-3"/></>,
    "smartphone":       <><rect x="5" y="2" width="14" height="20" rx="2" ry="2"/><path d="M12 18h.01"/></>,
    "zap":              <><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></>,
    "sliders":          <><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></>,
    "link":             <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></>,
    "clock":            <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
    "edit":             <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
    "camera":           <><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></>,
    "sort-desc":        <><path d="M11 11h4M11 15h7M11 19h10"/><path d="M9 7 6 4 3 7"/><path d="M6 4v16"/></>,
    "user-plus":        <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></>,
    "smile":            <><circle cx="12" cy="12" r="10"/><path d="M8 13s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></>,
    "star":             <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
    "ticket":           <><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z"/></>,
    "copy":             <><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></>,
    "ban":              <><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></>,
    "refresh-cw":       <><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></>,
    "user-check":       <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/></>,
    "user-x":           <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="17" y1="8" x2="23" y2="14"/><line x1="23" y1="8" x2="17" y2="14"/></>,
    "loader":           <><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></>,
    "activity":         <><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></>,
    "hash":             <><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/></>,
    "log-in":           <><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></>,
    "message-circle":   <><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></>,
    "at-sign":          <><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></>,
    "alert-triangle":   <><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></>,
    "monitor":          <><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></>,
    "shield-off":       <><path d="M19.69 14a6.9 6.9 0 0 0 .31-2V5l-8-3-3.16 1.18"/><path d="M4.73 4.73L4 5v7c0 6 8 10 8 10a20.29 20.29 0 0 0 5.62-4.38"/><line x1="1" y1="1" x2="23" y2="23"/></>,
    "droplet":          <><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></>,
    "contrast":         <><circle cx="12" cy="12" r="10"/><path d="M12 2v20M12 2a10 10 0 0 1 0 20"/></>,
    "sunrise":          <><path d="M17 18a5 5 0 0 0-10 0"/><line x1="12" y1="2" x2="12" y2="9"/><line x1="4.22" y1="10.22" x2="5.64" y2="11.64"/><line x1="1" y1="18" x2="3" y2="18"/><line x1="21" y1="18" x2="23" y2="18"/><line x1="18.36" y1="11.64" x2="19.78" y2="10.22"/><line x1="23" y1="22" x2="1" y2="22"/><polyline points="8 6 12 2 16 6"/></>,
    "send":             <><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></>,
    "wifi":             <><path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></>,
    "git-branch":       <><line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/></>,
    "toggle-left":      <><rect x="1" y="5" width="22" height="14" rx="7" ry="7"/><circle cx="8" cy="12" r="3"/></>,
    "toggle-right":     <><rect x="1" y="5" width="22" height="14" rx="7" ry="7"/><circle cx="16" cy="12" r="3"/></>,
    "external-link":    <><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></>,
    "webhook":          <><path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2"/><path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1a4 4 0 1 1 6.89-4.06"/><path d="m12 6 3.13 5.73C15.66 12.7 16.9 13 18 13a4 4 0 0 1 0 8"/></>,
    "image":            <><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></>,
  };
  const MenuIcon = filled ? ICONES_MENU[name] : undefined;
  if (MenuIcon) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
        {MenuIcon}
      </svg>
    );
  }
  const NavIcon = filled ? ICONES_NAV[name] : undefined;
  if (NavIcon) return <NavIcon size={size} strokeWidth={2.1} />;
  const cheio = filled ? ICONES_CHEIOS[name] : undefined;
  const d = icons[name];
  if (cheio) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="none">
        {cheio}
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {d ?? null}
    </svg>
  );
}

// ─── TOGGLE ──────────────────────────────────────────────────────────────────
function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return <div className={`toggle${on ? " on" : ""}`} onClick={onToggle} />;
}

// ─── ACTIVITY TEXT ────────────────────────────────────────────────────────────
function renderActivityText(text: string) {
  const parts: React.ReactElement[] = [];
  const segs = text.split(/\{([^}]+)\}/g);
  segs.forEach((s, i) => {
    if (i % 2 === 0) { if (s) parts.push(<span key={i}>{s}</span>); }
    else parts.push(<strong key={i}>{s}</strong>);
  });
  return parts;
}

// ─── MODAL BASE ───────────────────────────────────────────────────────────────
function Modal({ open, onClose, title, children, maxWidth = 500 }: {
  open: boolean; onClose: () => void; title: string;
  children: React.ReactNode; maxWidth?: number;
}) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth }}>
        <div className="modal-head">
          <div className="modal-title">{title}</div>
          <div className="modal-close" onClick={onClose}><Icon name="x" size={13} sw={2} /></div>
        </div>
        {children}
      </div>
    </div>
  );
}

// ─── CONFIRM MODAL ────────────────────────────────────────────────────────────
function ConfirmModal({ open, onClose, onConfirm, title, message, danger = false }: {
  open: boolean; onClose: () => void; onConfirm: () => void;
  title: string; message: string; danger?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} maxWidth={420}>
      <div className="modal-body">
        <p style={{ fontSize: 13.5, color: "var(--text3)", lineHeight: 1.65 }}>{message}</p>
      </div>
      <div className="modal-foot">
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancelar</button>
        <button
          className="btn btn-sm"
          style={{ background: danger ? "var(--red)" : "var(--blue)", color: "#fff", border: "none" }}
          onClick={() => { onConfirm(); onClose(); }}
        >
          {danger ? "Excluir" : "Confirmar"}
        </button>
      </div>
    </Modal>
  );
}


// ─── NOVA TAREFA MODAL ────────────────────────────────────────────────────────
// Ícones SVG inline para categorias (sem emojis)
const TAG_ICONS: Record<string, React.ReactElement> = {
  Dev:     <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>,
  Design:  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></svg>,
  Urgente: <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>,
  Reunião: <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>,
  Mkt:     <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m3 11 19-9-9 19-2-8-8-2z"/></svg>,
  Geral:   <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>,
};

const TAG_OPTIONS = [
  { label: "Dev",     cls: "tag-dev",     color: "var(--teal)"   },
  { label: "Design",  cls: "tag-design",  color: "var(--purple)" },
  { label: "Urgente", cls: "tag-urgent",  color: "var(--red)"    },
  { label: "Reunião", cls: "tag-meeting", color: "var(--orange)" },
  { label: "Mkt",     cls: "tag-mkt",     color: "var(--indigo)" },
  { label: "Geral",   cls: "tag-default", color: "var(--text3)"  },
];

type PriorityKey = "low" | "medium" | "high" | "urgent";

// Ícones SVG para prioridades
const PRIORITY_ICONS: Record<PriorityKey, React.ReactElement> = {
  low:    <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m19 9-7 7-7-7"/></svg>,
  medium: <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><line x1="5" y1="12" x2="19" y2="12"/></svg>,
  high:   <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m5 15 7-7 7 7"/></svg>,
  urgent: <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
};

const PRIORITY_OPTIONS: { key: PriorityKey; label: string; color: string; bg: string }[] = [
  { key: "low",    label: "Baixa",   color: "var(--text3)",  bg: "var(--surface-inset)"  },
  { key: "medium", label: "Normal",  color: "var(--blue)",   bg: "var(--blue-tint)"      },
  { key: "high",   label: "Alta",    color: "var(--orange)", bg: "var(--orange-tint)"    },
  { key: "urgent", label: "Crítica", color: "var(--red)",    bg: "var(--red-tint)"       },
];

// ── Componente picker de pills estilo Apple ──────────────────────────────────
function PillPicker<T extends string>({
  label, options, value, onChange,
}: {
  label: string;
  options: { key: T; label: string; color?: string; bg?: string; svgIcon?: React.ReactElement }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="mf">
      <label className="mf-label">{label}</label>
      <div style={{
        display: "flex", flexWrap: "wrap", gap: 6, padding: "9px 10px",
        background: "var(--surface-inset)", borderRadius: 10,
        border: "1.5px solid var(--input-border)",
      }}>
        {options.map(o => {
          const active = value === o.key;
          return (
            <button
              key={o.key}
              type="button"
              onClick={() => onChange(o.key)}
              style={{
                display: "flex", alignItems: "center", gap: 5,
                padding: "5px 11px", borderRadius: 20, border: "none",
                cursor: "pointer", fontSize: 12.5, fontWeight: active ? 700 : 500,
                fontFamily: "var(--font)",
                background: active ? (o.bg || "var(--blue-tint)") : "transparent",
                color: active ? (o.color || "var(--blue)") : "var(--text3)",
                boxShadow: active
                  ? `0 0 0 1.5px ${o.color || "var(--blue)"}40, inset 0 1px 0 rgba(255,255,255,0.25)`
                  : "none",
                transition: "all 0.16s cubic-bezier(0.2,0.8,0.2,1)",
                transform: active ? "scale(1.04)" : "scale(1)",
              }}
            >
              {o.svgIcon && (
                <span style={{ display: "flex", alignItems: "center", opacity: active ? 1 : 0.55 }}>
                  {o.svgIcon}
                </span>
              )}
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Picker de membros estilo Apple (rolagem por cargo) ───────────────────────
function MemberPicker({
  team, value, onChange,
}: {
  team: TeamMember[]; value: string; onChange: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = team.find(m => m.id === value) || null;

  const membersByRole = team.reduce<Record<string, TeamMember[]>>((acc, m) => {
    const k = m.role || "Outros";
    if (!acc[k]) acc[k] = [];
    acc[k].push(m);
    return acc;
  }, {});
  const roleGroups = Object.entries(membersByRole).sort(([a], [b]) => a.localeCompare(b));

  const filtered = search.trim()
    ? team.filter(m =>
        m.name.toLowerCase().includes(search.toLowerCase()) ||
        m.role.toLowerCase().includes(search.toLowerCase()) ||
        m.dept.toLowerCase().includes(search.toLowerCase())
      )
    : null;

  return (
    <div className="mf" style={{ position: "relative" }}>
      <label className="mf-label">Responsável</label>

      {/* Trigger button */}
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        style={{
          width: "100%", display: "flex", alignItems: "center", gap: 10,
          padding: selected ? "8px 12px" : "10px 14px",
          background: "var(--input-bg)", border: `1.5px solid ${open ? "var(--blue)" : "var(--input-border)"}`,
          borderRadius: 8, cursor: "pointer", textAlign: "left",
          boxShadow: open ? "0 0 0 3px var(--blue-glow)" : "inset 0 1px 2px rgba(0,0,0,0.04)",
          transition: "all 0.18s cubic-bezier(0.2,0.8,0.2,1)",
        }}
      >
        {selected ? (
          <>
            <div style={{
              width: 30, height: 30, borderRadius: "50%", background: selected.avatarGradient,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 11, fontWeight: 800, color: "#fff", flexShrink: 0,
            }}>{selected.initials}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", letterSpacing: "-0.02em" }}>
                {selected.name}
              </div>
              <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 1 }}>
                {selected.role} · {selected.dept}
              </div>
            </div>
            <div style={{
              fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 6,
              background: selected.roleBg, color: selected.roleColor, flexShrink: 0,
            }}>{selected.role}</div>
          </>
        ) : (
          <span style={{ fontSize: 13.5, color: "var(--text4)", flex: 1 }}>
            Selecionar responsável...
          </span>
        )}
        <svg width={14} height={14} viewBox="0 0 24 24" fill="none"
          stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
          style={{ color: "var(--text4)", flexShrink: 0, transform: open ? "rotate(180deg)" : "rotate(0)", transition: "transform 0.2s" }}>
          <path d="m6 9 6 6 6-6"/>
        </svg>
      </button>

      {/* Dropdown */}
      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0, zIndex: 600,
          background: "var(--glass-bg-heavy)", backdropFilter: "blur(40px) saturate(200%)",
          WebkitBackdropFilter: "blur(40px) saturate(200%)",
          border: "1px solid var(--glass-border)",
          borderRadius: 14, boxShadow: "0 16px 48px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.08)",
          overflow: "hidden",
          animation: "modalIn 0.2s cubic-bezier(0.2,0.8,0.2,1) both",
        }}>
          {/* Busca */}
          <div style={{ padding: "10px 10px 6px", borderBottom: "1px solid var(--divider-subtle)" }}>
            <div style={{
              display: "flex", alignItems: "center", gap: 7,
              background: "var(--input-bg)", border: "1px solid var(--input-border)",
              borderRadius: 8, padding: "7px 10px",
            }}>
              <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor"
                strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
                style={{ color: "var(--text4)", flexShrink: 0 }}>
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
              </svg>
              <input
                type="text" placeholder="Buscar por nome ou cargo..."
                value={search} onChange={e => setSearch(e.target.value)}
                autoFocus
                style={{
                  flex: 1, border: "none", background: "transparent",
                  font: "13px var(--font)", color: "var(--text)", outline: "none",
                }}
              />
              {search && (
                <button type="button" onClick={() => setSearch("")}
                  style={{ border: "none", background: "none", color: "var(--text4)", cursor: "pointer", padding: 0, lineHeight: 1 }}>
                  ✕
                </button>
              )}
            </div>
          </div>

          {/* Lista */}
          <div style={{ maxHeight: 260, overflowY: "auto", padding: "4px 0" }}>
            {/* Opção "nenhum" */}
            <button type="button"
              onClick={() => { onChange(""); setOpen(false); setSearch(""); }}
              style={{
                width: "100%", display: "flex", alignItems: "center", gap: 10,
                padding: "8px 12px", border: "none", background: "transparent",
                cursor: "pointer", fontFamily: "var(--font)",
                transition: "background 0.1s",
              }}
              onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
              onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
            >
              <div style={{
                width: 30, height: 30, borderRadius: "50%",
                background: "var(--surface-inset)", border: "1.5px dashed var(--divider)",
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 14, color: "var(--text4)",
              }}>—</div>
              <span style={{ fontSize: 13, color: "var(--text4)" }}>Sem responsável</span>
            </button>

            {filtered ? (
              filtered.length === 0
                ? <div style={{ padding: "16px 12px", textAlign: "center", fontSize: 12.5, color: "var(--text4)" }}>Nenhum resultado</div>
                : filtered.map(m => (
                  <MemberRow key={m.id} member={m} selected={value === m.id}
                    onSelect={() => { onChange(m.id); setOpen(false); setSearch(""); }} />
                ))
            ) : (
              roleGroups.map(([roleName, members]) => (
                <div key={roleName}>
                  <div style={{
                    padding: "6px 12px 3px",
                    fontSize: 10, fontWeight: 700, color: "var(--text4)",
                    letterSpacing: "0.07em", textTransform: "uppercase",
                  }}>{roleName}</div>
                  {members.map(m => (
                    <MemberRow key={m.id} member={m} selected={value === m.id}
                      onSelect={() => { onChange(m.id); setOpen(false); setSearch(""); }} />
                  ))}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function MemberRow({ member: m, selected, onSelect }: { member: TeamMember; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" onClick={onSelect}
      style={{
        width: "100%", display: "flex", alignItems: "center", gap: 10,
        padding: "8px 12px", border: "none",
        background: selected ? "var(--blue-tint)" : "transparent",
        cursor: "pointer", fontFamily: "var(--font)", transition: "background 0.1s",
      }}
      onMouseEnter={e => { if (!selected) e.currentTarget.style.background = "var(--hover-tint)"; }}
      onMouseLeave={e => { if (!selected) e.currentTarget.style.background = "transparent"; }}
    >
      <div style={{ position: "relative", flexShrink: 0, width: 30, height: 30 }}>
        <div style={{
          width: 30, height: 30, borderRadius: "50%", background: m.avatarGradient,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: 11, fontWeight: 800, color: "#fff", overflow: "hidden",
        }}>
          {m.initials}
        </div>
        <div style={{
          position: "absolute", bottom: -1, right: -1,
          width: 9, height: 9, borderRadius: "50%",
          background: m.status === "online" ? "var(--green)" : m.status === "away" ? "var(--orange)" : "var(--text4)",
          border: "1.5px solid var(--glass-bg-heavy)",
        }} />
      </div>
      <div style={{ flex: 1, minWidth: 0, textAlign: "left" }}>
        <div style={{ fontSize: 13, fontWeight: selected ? 700 : 600, color: selected ? "var(--blue)" : "var(--text)", letterSpacing: "-0.02em" }}>
          {m.name}
        </div>
        <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 1 }}>{m.dept}</div>
      </div>
      <div style={{
        fontSize: 10.5, fontWeight: 700, padding: "2px 7px", borderRadius: 5,
        background: m.roleBg, color: m.roleColor, flexShrink: 0,
      }}>{m.role}</div>
      {selected && (
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth={2.5}
          strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
          <path d="M20 6 9 17l-5-5"/>
        </svg>
      )}
    </button>
  );
}


// ── Modal principal ───────────────────────────────────────────────────────────
function NewTaskModal({ open, onClose, onAdd, team }: {
  open: boolean; onClose: () => void;
  onAdd: (task: Task) => void; team: TeamMember[];
}) {
  const [title, setTitle]           = useState("");
  const [description, setDescription] = useState("");
  const [tag, setTag]               = useState<string>("Dev");
  const [date, setDate]             = useState("");
  const [assignee, setAssignee]     = useState("");
  const [priority, setPriority]     = useState<PriorityKey>("medium");
  const [err, setErr]               = useState("");
  const [syncStatus, setSyncStatus] = useState<"idle"|"syncing"|"ok"|"fail">("idle");

  const reset = () => {
    setTitle(""); setDescription(""); setTag("Dev"); setDate("");
    setAssignee(""); setPriority("medium"); setErr(""); setSyncStatus("idle");
  };

  const tagOption  = TAG_OPTIONS.find(t => t.label === tag) || TAG_OPTIONS[0];
  const priorityOpt = PRIORITY_OPTIONS.find(p => p.key === priority)!;
  const selectedMember = team.find(m => m.id === assignee) || null;

  const handleAdd = async () => {
    setErr("");
    if (!title.trim()) { setErr("Informe o título da tarefa."); return; }

    // Sem UI otimista: a API responde com a tarefa real (UUID do banco).
    // Isso evita duplicatas — o front só adiciona quando o banco confirmou.
    setSyncStatus("syncing");
    try {
      const created = await createTask({
        title:       title.trim(),
        tag,
        tagClass:    tagOption.cls,
        priority,
        description: description.trim() || undefined,
        assigneeId:  assignee || undefined,
        dueDate:     date ? new Date(date + "T00:00:00").toISOString() : undefined,
      });
      setSyncStatus("ok");
      onAdd(created);  // tarefa real com UUID do banco — zero duplicata
      reset();
      onClose();
    } catch (e: any) {
      setSyncStatus("fail");
      setErr("Falha ao criar tarefa. Tente novamente.");
      console.error("[Tasks] Falha ao persistir no banco:", e?.message);
    }
  };

  // Indicador de sincronização flutuante (aparece após fechar o modal)
  const syncBanner = syncStatus !== "idle" && !open ? (
    <div style={{
      position: "fixed", bottom: 24, left: "50%", transform: "translateX(-50%)",
      zIndex: 9999, padding: "10px 18px",
      background: syncStatus === "fail" ? "var(--red-tint)" : syncStatus === "ok" ? "var(--green-tint)" : "var(--blue-tint)",
      border: `1px solid ${syncStatus === "fail" ? "rgba(255,59,48,.3)" : syncStatus === "ok" ? "rgba(40,205,65,.3)" : "rgba(0,113,227,.2)"}`,
      color: syncStatus === "fail" ? "var(--red)" : syncStatus === "ok" ? "var(--green)" : "var(--blue)",
      borderRadius: 10, fontSize: 12.5, fontWeight: 600,
      display: "flex", alignItems: "center", gap: 7,
      backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
      boxShadow: "0 4px 20px rgba(0,0,0,0.12)",
      animation: "modalIn 0.25s cubic-bezier(0.2,0.8,0.2,1) both",
      whiteSpace: "nowrap",
    }}>
      {syncStatus === "syncing" && (
        <span style={{ width: 11, height: 11, borderRadius: "50%", border: "2px solid currentColor", borderTopColor: "transparent", display: "inline-block", animation: "spin 0.6s linear infinite" }} />
      )}
      {syncStatus === "ok" && (
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
      )}
      {syncStatus === "fail" && (
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
      )}
      {syncStatus === "syncing" && "Sincronizando com o banco..."}
      {syncStatus === "ok"      && "Tarefa salva no banco"}
      {syncStatus === "fail"    && "Erro ao salvar — dados locais preservados"}
    </div>
  ) : null;

  return (
    <>
      {syncBanner}
      <Modal open={open} onClose={() => { reset(); onClose(); }} title="Nova Tarefa" maxWidth={500}>
        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 0 }}>

          {/* Título */}
          <div className="mf">
            <label className="mf-label">Título</label>
            <input
              className="mf-input" type="text"
              placeholder="Ex: Revisar PRs do sprint #15"
              value={title} onChange={e => setTitle(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleAdd()}
              autoFocus
            />
          </div>

          {/* Descrição */}
          <div className="mf">
            <label className="mf-label">
              Descrição&nbsp;<span style={{ color: "var(--text4)", fontWeight: 400, textTransform: "none" }}>opcional</span>
            </label>
            <textarea
              className="mf-input" rows={2}
              placeholder="Detalhes ou contexto..."
              value={description} onChange={e => setDescription(e.target.value)}
              style={{ resize: "vertical", minHeight: 52 }}
            />
          </div>

          {/* Categoria — pill picker com SVG */}
          <PillPicker
            label="Categoria"
            options={TAG_OPTIONS.map(t => ({
              key: t.label, label: t.label,
              color: t.color, bg: t.color + "18",
              svgIcon: TAG_ICONS[t.label],
            }))}
            value={tag}
            onChange={v => setTag(v)}
          />

          {/* Prioridade — pill picker com SVG */}
          <PillPicker
            label="Prioridade"
            options={PRIORITY_OPTIONS.map(p => ({
              key: p.key, label: p.label,
              color: p.color, bg: p.bg,
              svgIcon: PRIORITY_ICONS[p.key],
            }))}
            value={priority}
            onChange={v => setPriority(v as PriorityKey)}
          />

          {/* Data de entrega */}
          <div className="mf">
            <label className="mf-label">
              Data de entrega&nbsp;<span style={{ color: "var(--text4)", fontWeight: 400, textTransform: "none" }}>opcional</span>
            </label>
            <input
              className="mf-input" type="date" value={date}
              onChange={e => setDate(e.target.value)}
              min={new Date().toISOString().split("T")[0]}
            />
          </div>

          {/* Responsável — custom picker agrupado por cargo */}
          <MemberPicker team={team} value={assignee} onChange={setAssignee} />

          {/* Resumo rápido */}
          {(tag || priority || date || assignee) && (
            <div style={{
              marginTop: 2, padding: "9px 12px", borderRadius: 8,
              background: "var(--surface-inset)", border: "1px solid var(--divider-subtle)",
              display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center",
            }}>
              <span style={{ fontSize: 11, color: "var(--text4)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.06em", marginRight: 2 }}>Resumo</span>
              <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, padding: "2px 8px", borderRadius: 20, background: tagOption.color + "18", color: tagOption.color }}>
                {TAG_ICONS[tag]}
                {tag}
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, fontWeight: 600, padding: "2px 8px", borderRadius: 20, background: priorityOpt.bg, color: priorityOpt.color }}>
                {PRIORITY_ICONS[priority]}
                {priorityOpt.label}
              </span>
              {date && (
                <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, color: "var(--text3)", fontWeight: 500 }}>
                  <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
                  {new Date(date + "T00:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}
                </span>
              )}
              {selectedMember && (
                <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11.5, color: "var(--text3)", fontWeight: 500 }}>
                  <div style={{ width: 16, height: 16, borderRadius: "50%", background: selectedMember.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, fontWeight: 800, color: "#fff" }}>
                    {selectedMember.initials}
                  </div>
                  {selectedMember.name.split(" ")[0]}
                </span>
              )}
            </div>
          )}

          {err && (
            <div className="auth-err-row" style={{ marginTop: 8 }}>
              <Icon name="alert-circle" size={14} sw={1.5} /><span>{err}</span>
            </div>
          )}
        </div>

        <div className="modal-foot">
          <button className="btn btn-secondary btn-sm" onClick={() => { reset(); onClose(); }} disabled={syncStatus === "syncing"}>Cancelar</button>
          <button className="btn btn-primary btn-sm" onClick={handleAdd} disabled={syncStatus === "syncing"} style={{ opacity: syncStatus === "syncing" ? 0.7 : 1 }}>
            {syncStatus === "syncing"
              ? <><span style={{ width: 11, height: 11, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.5)", borderTopColor: "#fff", display: "inline-block", animation: "spin 0.6s linear infinite" }} /> Criando...</>
              : <><Icon name="plus" size={13} />Adicionar tarefa</>}
          </button>
        </div>
      </Modal>
    </>
  );
}

// ─── EDITAR PERFIL MODAL ──────────────────────────────────────────────────────
function EditProfileModal({ open, onClose, user, onSave }: {
  open: boolean; onClose: () => void;
  user: User; onSave: (name: string, dept: string) => void;
}) {
  const [name, setName] = useState(user.name);
  const [dept, setDept] = useState(user.dept);
  const [phone, setPhone] = useState("");
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    if (!name.trim()) return;
    onSave(name.trim(), dept.trim() || user.dept);
    setSaved(true);
    setTimeout(() => { setSaved(false); onClose(); }, 900);
  };

  return (
    <Modal open={open} onClose={onClose} title="Editar Perfil" maxWidth={460}>
      <div className="modal-body">
        <div style={{ display: "flex", justifyContent: "center", marginBottom: 20 }}>
          <div style={{ position: "relative", width: 72, height: 72 }}>
            <div style={{ width: 72, height: 72, borderRadius: "50%", background: user.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, fontWeight: 700, color: "#fff" }}>{user.initials}</div>
            <div style={{ position: "absolute", bottom: 0, right: 0, width: 24, height: 24, borderRadius: "50%", background: "var(--blue)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}>
              <Icon name="camera" size={12} sw={2} />
            </div>
          </div>
        </div>
        <div className="mf">
          <label className="mf-label">Nome completo</label>
          <input className="mf-input" value={name} onChange={e => setName(e.target.value)} />
        </div>
        <div className="mf">
          <label className="mf-label">Departamento / Cargo</label>
          <input className="mf-input" value={dept} onChange={e => setDept(e.target.value)} />
        </div>
        <div className="mf">
          <label className="mf-label">Telefone</label>
          <input className="mf-input" placeholder="(11) 99999-0000" value={phone} onChange={e => setPhone(e.target.value)} />
        </div>
        <div className="mf">
          <label className="mf-label">Email</label>
          <input className="mf-input" defaultValue="usuario@inserth.com" disabled style={{ opacity: 0.55 }} />
        </div>
      </div>
      <div className="modal-foot">
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancelar</button>
        <button className="btn btn-sm" style={{ background: saved ? "var(--green)" : "var(--blue)", color: "#fff", border: "none", gap: 5, display: "flex", alignItems: "center", padding: "0 14px", borderRadius: 8, fontSize: 13, fontWeight: 600, height: 32, cursor: "pointer" }} onClick={handleSave}>
          {saved ? <><Icon name="check" size={13} sw={2.5} />Salvo!</> : "Salvar"}
        </button>
      </div>
    </Modal>
  );
}

// ─── SEGURANÇA MODAL ──────────────────────────────────────────────────────────
function SecurityModal({ open, onClose, user, onUserUpdate }: {
  open: boolean; onClose: () => void;
  user: User; onUserUpdate: (updates: Partial<User>) => void;
}) {
  // ── Senha ──────────────────────────────────────────────────────────────────
  const [cur, setCur]     = useState(""); const [np, setNp] = useState(""); const [np2, setNp2] = useState("");
  const [showCur, setShowCur] = useState(false); const [showNp, setShowNp] = useState(false);
  const [pwErr, setPwErr] = useState(""); const [pwOk, setPwOk]   = useState(false);
  const [pwLoading, setPwLoading] = useState(false);

  // ── 2FA ────────────────────────────────────────────────────────────────────
  type TwofaStep = "idle" | "qr" | "disabling";
  const [twofaStep, setTwofaStep]       = useState<TwofaStep>("idle");
  const [qrCode,    setQrCode]          = useState("");
  const [totpInput, setTotpInput]       = useState("");
  const [twofaErr,  setTwofaErr]        = useState("");
  const [twofaLoading, setTwofaLoading] = useState(false);

  // Reset ao fechar
  useEffect(() => {
    if (!open) {
      setCur(""); setNp(""); setNp2(""); setPwErr(""); setPwOk(false); setPwLoading(false);
      setTwofaStep("idle"); setQrCode(""); setTotpInput(""); setTwofaErr(""); setTwofaLoading(false);
    }
  }, [open]);

  // ── Alterar senha ──────────────────────────────────────────────────────────
  const handleSavePassword = async () => {
    setPwErr(""); setPwOk(false);
    if (!cur)           { setPwErr("Informe a senha atual."); return; }
    if (np.length < 8)  { setPwErr("Nova senha: mínimo 8 caracteres."); return; }
    if (np !== np2)     { setPwErr("As senhas não coincidem."); return; }
    setPwLoading(true);
    try {
      await authApi.changePassword({ currentPassword: cur, newPassword: np });
      setPwOk(true);
      setTimeout(() => { setPwOk(false); setCur(""); setNp(""); setNp2(""); }, 3000);
    } catch (e: any) {
      setPwErr(e?.message ?? "Erro ao alterar senha. Verifique a senha atual.");
    } finally {
      setPwLoading(false);
    }
  };

  // ── 2FA: iniciar setup (OFF → ON) ─────────────────────────────────────────
  const handleStart2FASetup = async () => {
    setTwofaLoading(true); setTwofaErr("");
    try {
      const result = await authApi.setup2FA();
      setQrCode(result.qrCode);
      setTotpInput("");
      setTwofaStep("qr");
    } catch (e: any) {
      setTwofaErr(e?.message ?? "Erro ao iniciar configuração 2FA.");
    } finally {
      setTwofaLoading(false);
    }
  };

  // ── 2FA: confirmar ativação ────────────────────────────────────────────────
  const handleEnable2FA = async () => {
    if (totpInput.length !== 6) { setTwofaErr("Código deve ter 6 dígitos."); return; }
    setTwofaLoading(true); setTwofaErr("");
    try {
      await authApi.enable2FA(totpInput);
      onUserUpdate({ twoFactorEnabled: true });
      setTwofaStep("idle"); setTotpInput("");
    } catch (e: any) {
      setTwofaErr(e?.message ?? "Código inválido. Tente novamente.");
    } finally {
      setTwofaLoading(false);
    }
  };

  // ── 2FA: desativar (ON → OFF) ─────────────────────────────────────────────
  const handleDisable2FA = async () => {
    if (totpInput.length !== 6) { setTwofaErr("Código deve ter 6 dígitos."); return; }
    setTwofaLoading(true); setTwofaErr("");
    try {
      await authApi.disable2FA(totpInput);
      onUserUpdate({ twoFactorEnabled: false });
      setTwofaStep("idle"); setTotpInput("");
    } catch (e: any) {
      setTwofaErr(e?.message ?? "Código inválido. Tente novamente.");
    } finally {
      setTwofaLoading(false);
    }
  };

  const twofa = user.twoFactorEnabled;

  return (
    <Modal open={open} onClose={onClose} title="Segurança da Conta" maxWidth={480}>
      <div className="modal-body">

        {/* ── Alterar Senha ── */}
        <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)", marginBottom: 10 }}>Alterar senha</div>
        <div className="mf">
          <label className="mf-label">Senha atual</label>
          <div style={{ position: "relative" }}>
            <input className="mf-input" type={showCur ? "text" : "password"} placeholder="••••••••" value={cur}
              onChange={e => setCur(e.target.value)} style={{ paddingRight: 40 }} />
            <button className="auth-pass-eye" style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)" }}
              onClick={() => setShowCur(v => !v)}>
              <Icon name={showCur ? "eye-off" : "eye"} size={14} sw={1.5} />
            </button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="mf">
            <label className="mf-label">Nova senha</label>
            <div style={{ position: "relative" }}>
              <input className="mf-input" type={showNp ? "text" : "password"} placeholder="Mínimo 8 chars" value={np}
                onChange={e => setNp(e.target.value)} style={{ paddingRight: 40 }} />
              <button className="auth-pass-eye" style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)" }}
                onClick={() => setShowNp(v => !v)}>
                <Icon name={showNp ? "eye-off" : "eye"} size={14} sw={1.5} />
              </button>
            </div>
          </div>
          <div className="mf">
            <label className="mf-label">Confirmar nova senha</label>
            <input className="mf-input" type="password" placeholder="Repita" value={np2} onChange={e => setNp2(e.target.value)} />
          </div>
        </div>
        {pwErr && <div className="auth-err-row" style={{ marginBottom: 6 }}><Icon name="alert-circle" size={14} sw={1.5} /><span>{pwErr}</span></div>}
        {pwOk  && <div className="success-notice"><Icon name="check-circle" size={14} sw={1.5} />Senha alterada com sucesso!</div>}

        <div className="modal-divider" />

        {/* ── 2FA ── */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)" }}>Autenticação 2FA</div>
            <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>Proteção via app autenticador (TOTP)</div>
          </div>
          <Toggle on={twofa} onToggle={() => {
            if (twofaStep !== "idle") return; // já num fluxo ativo
            if (!twofa) handleStart2FASetup();
            else { setTotpInput(""); setTwofaErr(""); setTwofaStep("disabling"); }
          }} />
        </div>

        {/* Spinner enquanto carrega */}
        {twofaLoading && (
          <div style={{ display: "flex", justifyContent: "center", padding: "14px 0" }}>
            <div style={{ width: 22, height: 22, border: "2.5px solid var(--divider)", borderTopColor: "var(--blue)", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
          </div>
        )}

        {/* QR code — setup */}
        {twofaStep === "qr" && !twofaLoading && (
          <div style={{ marginTop: 14, padding: 16, borderRadius: 12, background: "var(--surface-inset)", border: "1px solid var(--glass-border-subtle)", animation: "fadeUp 0.2s var(--ease-spring)" }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text2)", marginBottom: 12 }}>
              Escaneie com Google Authenticator, Authy ou similar:
            </div>
            {qrCode && (
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
                <img src={qrCode} alt="QR Code 2FA" style={{ width: 164, height: 164, borderRadius: 10, border: "1px solid var(--glass-border)", background: "#fff", padding: 4 }} />
              </div>
            )}
            <div className="mf">
              <label className="mf-label">Código de verificação (6 dígitos)</label>
              <input className="mf-input" type="text" inputMode="numeric" maxLength={6} placeholder="000000"
                value={totpInput} onChange={e => setTotpInput(e.target.value.replace(/\D/g, ""))}
                style={{ letterSpacing: "0.2em", textAlign: "center", fontSize: 20, fontWeight: 700 }}
                autoFocus />
            </div>
            {twofaErr && <div className="auth-err-row" style={{ marginBottom: 6 }}><Icon name="alert-circle" size={13} sw={1.5} /><span>{twofaErr}</span></div>}
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <button className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={() => { setTwofaStep("idle"); setTwofaErr(""); }}>Cancelar</button>
              <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={handleEnable2FA} disabled={twofaLoading}>
                <Icon name="shield-check" size={13} />Ativar 2FA
              </button>
            </div>
          </div>
        )}

        {/* Confirmar desativação */}
        {twofaStep === "disabling" && !twofaLoading && (
          <div style={{ marginTop: 14, padding: 16, borderRadius: 12, background: "var(--red-tint)", border: "1px solid rgba(255,59,48,0.18)", animation: "fadeUp 0.2s var(--ease-spring)" }}>
            <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--red)", marginBottom: 10 }}>
              Informe o código do autenticador para desativar o 2FA:
            </div>
            <div className="mf">
              <input className="mf-input" type="text" inputMode="numeric" maxLength={6} placeholder="000000"
                value={totpInput} onChange={e => setTotpInput(e.target.value.replace(/\D/g, ""))}
                style={{ letterSpacing: "0.2em", textAlign: "center", fontSize: 20, fontWeight: 700 }}
                autoFocus />
            </div>
            {twofaErr && <div className="auth-err-row" style={{ marginBottom: 6 }}><Icon name="alert-circle" size={13} sw={1.5} /><span>{twofaErr}</span></div>}
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
              <button className="btn btn-secondary btn-sm" style={{ flex: 1 }} onClick={() => { setTwofaStep("idle"); setTwofaErr(""); }}>Cancelar</button>
              <button className="btn btn-sm" style={{ flex: 1, background: "var(--red)", color: "#fff", border: "none", borderRadius: 8, fontSize: 13, fontWeight: 600, height: 32, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, cursor: "pointer" }}
                onClick={handleDisable2FA}>
                <Icon name="shield-off" size={13} />Desativar
              </button>
            </div>
          </div>
        )}

        {/* Status 2FA ativo */}
        {twofa && twofaStep === "idle" && (
          <div className="success-notice" style={{ marginTop: 10 }}>
            <Icon name="shield-check" size={13} sw={1.5} />2FA ativo — sua conta está protegida
          </div>
        )}
      </div>

      <div className="modal-foot">
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Fechar</button>
        <button className="btn btn-primary btn-sm" onClick={handleSavePassword} disabled={pwLoading}>
          {pwLoading
            ? <><span style={{ width: 12, height: 12, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.4)", borderTopColor: "#fff", display: "inline-block", animation: "spin 0.6s linear infinite" }} />Salvando…</>
            : <><Icon name="key" size={13} />Atualizar senha</>}
        </button>
      </div>
    </Modal>
  );
}

// ─── INTEGRAÇÕES MODAL ────────────────────────────────────────────────────────
function IntegrationsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const items = [
    { name: "Slack",            desc: "Notificações e alertas no Slack",    icon: "zap",        color: "var(--purple)", on: true  },
    { name: "Google Workspace", desc: "Sync de calendário e Drive",          icon: "globe",      color: "var(--blue)",   on: false },
    { name: "Jira",             desc: "Sincronizar tarefas e sprints",       icon: "folder",     color: "var(--blue)",   on: false },
    { name: "Salesforce",       desc: "CRM e pipeline de vendas",            icon: "bar-chart-2",color: "var(--orange)", on: false },
    { name: "GitHub",           desc: "Repositórios e pull requests",        icon: "link",       color: "var(--text2)",  on: true  },
  ];
  const [conn, setConn] = useState<Record<string, boolean>>(Object.fromEntries(items.map(i => [i.name, i.on])));
  return (
    <Modal open={open} onClose={onClose} title="Integrações" maxWidth={520}>
      <div className="modal-body" style={{ padding: "0 0 4px" }}>
        {items.map(ig => (
          <div key={ig.name} className="int-row">
            <div className="int-icon" style={{ color: ig.color }}><Icon name={ig.icon} size={18} sw={1.5} /></div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>{ig.name}</div>
              <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 1 }}>{ig.desc}</div>
            </div>
            <button className={`int-btn${conn[ig.name] ? " int-connected" : ""}`} onClick={() => setConn(p => ({ ...p, [ig.name]: !p[ig.name] }))}>
              {conn[ig.name] ? "Desconectar" : "Conectar"}
            </button>
          </div>
        ))}
      </div>
      <div className="modal-foot"><button className="btn btn-secondary btn-sm" onClick={onClose}>Fechar</button></div>
    </Modal>
  );
}

// ─── PAGE: OVERVIEW ───────────────────────────────────────────────────────────
function PageOverview({ user, stats, messages, tasks, activity, taskChart, messageChart, onNav, onNewTask, avatarPhoto }: {
  user: User; stats: Stats; messages: Message[]; tasks: Task[];
  activity: Activity[]; taskChart: TaskChartDay[]; messageChart: MessageChartDay[];
  onNav: (p: Page) => void; onNewTask: () => void; avatarPhoto?: string | null;
}) {
  const [tasksDone, setTasksDone] = useState<Record<string, boolean>>({});
  const now  = new Date();
  const weekday = now.toLocaleDateString("pt-BR", { weekday: "long" });
  const dateStr = now.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  const weekdayCap = weekday.charAt(0).toUpperCase() + weekday.slice(1);
  return (
    <div>
      {/* ── Professional dashboard header ─────────────────────────── */}
      <div className="dash-hero">
        <div className="dash-hero-left">
          <div className="dash-hero-date">{weekdayCap}, {dateStr}</div>
          <h1 className="dash-hero-name">{user.name.split(" ")[0]}</h1>
          <div className="dash-hero-tags">
            <span className="dash-role-badge">{user.roleName === "admin" ? "Administrador" : user.roleName === "manager" ? "Gestor" : "Colaborador"}</span>
            {stats.todoPending > 0 && (
              <span className="dash-kpi-pill dash-kpi-orange" onClick={() => onNav("todo")}>
                {stats.todoPending} pendente{stats.todoPending !== 1 ? "s" : ""}
              </span>
            )}
            {stats.inboxUnread > 0 && (
              <span className="dash-kpi-pill dash-kpi-blue" onClick={() => onNav("inbox")}>
                {stats.inboxUnread} não lida{stats.inboxUnread !== 1 ? "s" : ""}
              </span>
            )}
          </div>
        </div>
        <div className="dash-hero-av" style={{ background: user.avatarGradient }}>
          {avatarPhoto ? <img src={avatarPhoto} alt="" /> : user.initials}
        </div>
      </div>

      {/* ── Stat cards ─────────────────────────────────────────────── */}
      <div className="stat-grid">
        <div className="stat-card c-blue"  onClick={() => onNav("inbox")}>
          <div className="stat-icon c-blue"><Icon name="mail" size={18} /></div>
          <div className="stat-num c-blue">{stats.inbox}</div>
          <div className="stat-label">Inbox</div>
          <div className="stat-sub">{stats.inboxUnread} não lidas</div>
        </div>
        <div className="stat-card c-green" onClick={() => onNav("todo")}>
          <div className="stat-icon c-green"><Icon name="check-square" size={18} /></div>
          <div className="stat-num c-green">{stats.todo}</div>
          <div className="stat-label">To-Do</div>
          <div className="stat-sub">{stats.todoPending} pendentes</div>
        </div>
        <div className="stat-card c-orange" onClick={() => onNav("notifications")}>
          <div className="stat-icon c-orange"><Icon name="bell" size={18} /></div>
          <div className="stat-num c-orange">{stats.notifications}</div>
          <div className="stat-label">Notificações</div>
          <div className="stat-sub">Hoje</div>
        </div>
        {user.role !== "employee" && (
          <div className="stat-card c-red" onClick={() => onNav("team")}>
            <div className="stat-icon c-red"><Icon name="users" size={18} /></div>
            <div className="stat-num c-red">{stats.onlineNow}</div>
            <div className="stat-label">Online Agora</div>
            <div className="stat-sub">{stats.onlineTotal} total</div>
          </div>
        )}
      </div>
      <div className="overview-grid">
        <div className="overview-col">
          <div className="panel">
            <div className="panel-head"><div><div className="panel-title">Inbox Recente</div><div className="panel-sub">Mensagens</div></div><span className="panel-action" onClick={() => onNav("inbox")}>Ver tudo</span></div>
            <div className="panel-divider" />
            {messages.slice(0, 4).map(m => (
              <div key={m.id} className="msg-item">
                {m.unread && <div className="msg-unread-dot" />}
                <div className="msg-av" style={{ background: m.avatarColor }}>{m.initials}</div>
                <div className="msg-body"><div className="msg-name">{m.name}</div><div className="msg-preview">{m.preview}</div></div>
                <div className="msg-time">{m.time}</div>
              </div>
            ))}
          </div>
          <div className="panel">
            <div className="panel-head"><div><div className="panel-title">Atividade Recente</div><div className="panel-sub">Equipe</div></div></div>
            <div className="panel-divider" />
            {activity.map((a, i) => (
              <div key={a.id} className="activity-row">
                <div className="act-line"><div className="act-dot" style={{ background: a.dotColor }} />{i < activity.length - 1 && <div className="act-connector" />}</div>
                <div className="act-content"><div className="act-text">{renderActivityText(a.text)}</div><div className="act-time">{a.time}</div></div>
              </div>
            ))}
          </div>
        </div>
        <div className="overview-col">
          <div className="panel">
            <div className="panel-head"><div><div className="panel-title">Tarefas Pendentes</div><div className="panel-sub">Hoje</div></div><span className="panel-action" onClick={() => onNav("todo")}>Ver tudo</span></div>
            <div className="panel-divider" />
            {tasks.filter(t => !t.done).slice(0, 5).map(t => (
              <div key={t.id} className="task-row">
                <div className={`t-check${(tasksDone[t.id] ?? t.done) ? " done" : ""}`} onClick={() => setTasksDone(p => ({ ...p, [t.id]: !p[t.id] }))} />
                <div className="t-info"><div className={`t-title${(tasksDone[t.id] ?? t.done) ? " done" : ""}`}>{t.title}</div><div className="t-meta"><span className={`t-tag ${t.tagClass}`}>{t.tag}</span><span className="t-date">{t.date}</span></div></div>
                <div className="t-assignee" style={{ background: t.assigneeColor }}>{t.assigneeInitials}</div>
              </div>
            ))}
            <div className="add-row" onClick={onNewTask}><Icon name="plus" /><span>Nova tarefa</span></div>
          </div>
          <div className="panel">
            <div className="panel-head"><div className="panel-title">Tarefas por Dia</div></div>
            <div className="panel-divider" />
            <div className="chart-bars">
              {(() => {
                const maxT = Math.max(1, ...taskChart.map(d => d.created));
                const maxM = Math.max(1, ...messageChart.map(d => d.received + d.sent));
                const maxVal = Math.max(maxT, maxM);
                return taskChart.map((d, i) => {
                  const tasksH = Math.round((d.created / maxVal) * 100);
                  const msgsH  = messageChart[i] ? Math.round(((messageChart[i].received + messageChart[i].sent) / maxVal) * 100) : 0;
                  return (
                    <div key={d.day} className="chart-col">
                      <div className="chart-bar-wrap">
                        <div className="chart-bar" style={{ height: `${tasksH}%`, background: "var(--blue)", opacity: 0.7 }} />
                        {msgsH > 0 && <div className="chart-bar" style={{ height: `${msgsH}%`, background: "var(--green)", opacity: 0.7 }} />}
                      </div>
                      <div className="chart-label">{d.day}</div>
                    </div>
                  );
                });
              })()}
            </div>
            <div className="chart-legend">
              <div className="legend-item"><div className="legend-dot" style={{ background: "var(--blue)" }} /><span className="legend-label">Tarefas</span></div>
              <div className="legend-item"><div className="legend-dot" style={{ background: "var(--green)" }} /><span className="legend-label">Mensagens</span></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── WHEEL SCROLL HOOK — rola horizontalmente com o scroll do mouse ──────────
function useWheelScroll<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const handler = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; // já é scroll horizontal nativo
      if (el.scrollWidth <= el.clientWidth) return;         // sem overflow — não precisa
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", handler, { passive: false });
    return () => el.removeEventListener("wheel", handler);
  }, []);
  return ref;
}


// Small wrapper that applies wheel-to-horizontal-scroll
function TabScrollArea({ children }: { children: React.ReactNode }) {
  const ref = useWheelScroll<HTMLDivElement>();
  return (
    <div ref={ref} style={{ display: "flex", gap: 0, overflowX: "auto", scrollbarWidth: "none" }}>
      {children}
    </div>
  );
}


function FilterTabsScroll({ children }: { children: React.ReactNode }) {
  const ref = useWheelScroll<HTMLDivElement>();
  return (
    <div ref={ref} style={{ display: "flex", gap: 2, padding: "0 14px 6px", overflowX: "auto", scrollbarWidth: "none" }}>
      {children}
    </div>
  );
}

// ─── FILTER BAR (shared — sem sort; versão com sort está em PageTodo.tsx) ────────
export function FilterBar({ tabs, active, onTab, sortOptions, sort, onSort }: {
  tabs: string[]; active: string; onTab: (t: string) => void;
  sortOptions?: { value: string; label: string }[];
  sort?: string;
  onSort?: (s: string) => void;
}) {
  return (
    <div className="filter-bar">
      <div className="filter-tabs">
        {tabs.map(t => (
          <div key={t} className={`f-tab${active === t ? " active" : ""}`} onClick={() => onTab(t)}>{t}</div>
        ))}
      </div>
      {/* Optional: Add basic select if you want sorting to render here too */}
      {sortOptions && onSort && sort !== undefined && (
        <select className="sort-select" value={sort} onChange={e => onSort(e.target.value)} style={{ marginLeft: "auto", fontSize: 12 }}>
          {sortOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </div>
  );
}

// ─── PAGE: INBOX — ver PageInbox.tsx ─────────────────────────────────────────


// ─── PAGE: CALENDÁRIO — ver PageCalendar.tsx ─────────────────────────────────
// PageCalendar é importado no topo do arquivo a partir de ./PageCalendar

// ─── TYPES ────────────────────────────────────────────────────────────────────
// ─── TOAST ────────────────────────────────────────────────────────────────────
function Toast({ msg, onDone }: { msg: { text: string; ok: boolean } | null; onDone: () => void }) {
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  if (!msg) return null;
  return (
    <div style={{
      position: "fixed", top: 20, right: 22, zIndex: 9999,
      display: "flex", alignItems: "center", gap: 10,
      background: msg.ok ? "var(--green)" : "var(--red)", color: "#fff",
      padding: "11px 18px 11px 14px", borderRadius: 12, fontSize: 13.5, fontWeight: 600,
      boxShadow: `0 8px 32px ${msg.ok ? "rgba(40,205,65,0.35)" : "rgba(255,59,48,0.35)"}`,
      animation: "fadeUp 0.25s var(--ease-spring)",
      letterSpacing: "-0.02em",
    }}>
      <div style={{
        width: 22, height: 22, borderRadius: "50%", background: "rgba(255,255,255,0.2)",
        display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      }}>
        <Icon name={msg.ok ? "check" : "x"} size={12} sw={2.5} />
      </div>
      {msg.text}
    </div>
  );
}

// ─── ICON ACTION BUTTON ───────────────────────────────────────────────────────
function IconBtn({ icon, title, color, bg, border, onClick, disabled = false }: {
  icon: string; title: string; color: string; bg: string; border: string;
  onClick: () => void; disabled?: boolean;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      disabled={disabled}
      style={{
        width: 30, height: 30, borderRadius: 8,
        border: `1.5px solid ${border}`,
        background: bg, color, cursor: disabled ? "not-allowed" : "pointer",
        display: "flex", alignItems: "center", justifyContent: "center",
        transition: "all 0.16s var(--ease-spring)",
        opacity: disabled ? 0.4 : 1,
        flexShrink: 0,
      }}
    >
      <Icon name={icon} size={13} sw={1.8} />
    </button>
  );
}

// ─── MEMBER PROFILE DRAWER ────────────────────────────────────────────────────
type DrawerTab = "perfil" | "cargo" | "acesso" | "atividade" | "auditoria" | "mensagem";

interface ActivityItem { id: string; text: string; boldParts?: string[]; dotColor?: string; time: string; }
interface AuditItem    { id: string; action: string; resource: string; ipAddress?: string; createdAt: string; oldValue?: any; newValue?: any; user?: { name: string } }

function MemberDrawer({ member, currentUserId, isOwner, canManage, onClose, onUpdate, onConfirmAction }: {
  member: ApiUser;
  currentUserId: string;
  isOwner: boolean;
  canManage: boolean;
  onClose: () => void;
  onUpdate: (m: ApiUser) => void;
  onConfirmAction: (type: "suspend" | "restore" | "delete", m: ApiUser) => void;
}) {
  const [tab, setTab]         = useState<DrawerTab>("perfil");
  const [newRole, setNewRole] = useState<RoleName>(member.roleName as RoleName);
  const [saving, setSaving]   = useState(false);
  const [toast, setToast]     = useState<{text:string;ok:boolean}|null>(null);

  // Edit profile state
  const [editName, setEditName]   = useState(member.name);
  const [editDept, setEditDept]   = useState(member.dept ?? "");
  const [editSaving, setEditSaving] = useState(false);

  // Activity tab
  const [activity, setActivity]       = useState<ActivityItem[]>([]);
  const [actLoading, setActLoading]   = useState(false);

  // Audit tab
  const [audit, setAudit]           = useState<AuditItem[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);

  // Message tab
  const [msgBody, setMsgBody]   = useState("");
  const [msgSending, setMsgSending] = useState(false);

  const isMe        = member.id === currentUserId;
  const isSuspended = member.accountStatus === "suspended";
  const isPending   = member.roleName === "pending";

  const rm = ROLE_META[member.roleName as RoleName] ?? { label: member.roleName, color: "var(--text3)", bg: "var(--surface-inset)" };

  const allRoles: RoleName[] = [
    "owner","admin","manager","tech_lead","team_lead","hr","recruiter",
    "finance","legal","data_analyst","senior_dev","junior_dev","devops",
    "qa_engineer","senior_designer","junior_designer","senior_pm","junior_pm",
    "employee","intern","pending",
  ];

  // Load data when tabs activate
  useEffect(() => {
    if (tab === "atividade" && activity.length === 0) {
      setActLoading(true);
      usersApi.getActivity(30)
        .then(d => setActivity(Array.isArray(d) ? d : []))
        .catch(() => setActivity([]))
        .finally(() => setActLoading(false));
    }
    if (tab === "auditoria" && audit.length === 0) {
      setAuditLoading(true);
      usersApi.getAudit(member.id, 30)
        .then(d => setAudit(Array.isArray(d) ? d : (d?.data ?? [])))
        .catch(() => setAudit([]))
        .finally(() => setAuditLoading(false));
    }
  }, [tab, member.id, activity.length, audit.length]);

  // Esc to close
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [onClose]);

  const fmtDate = (d: string | null) => {
    if (!d) return "—";
    return new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  const handleSaveRole = async () => {
    if (newRole === member.roleName) return;
    setSaving(true);
    try {
      await usersApi.updateRole(member.id, newRole);
      onUpdate({ ...member, roleName: newRole });
      setToast({ text: "Cargo atualizado!", ok: true });
    } catch (e: any) { setToast({ text: e.message ?? "Erro", ok: false }); }
    finally { setSaving(false); }
  };

  const handleSaveProfile = async () => {
    setEditSaving(true);
    try {
      const updated = await usersApi.updateProfile(member.id, {
        name: editName.trim(), dept: editDept.trim(),
      });
      onUpdate({ ...member, ...updated });
      setToast({ text: "Perfil atualizado!", ok: true });
    } catch (e: any) { setToast({ text: e.message ?? "Erro", ok: false }); }
    finally { setEditSaving(false); }
  };

  const handleSendMessage = async () => {
    if (!msgBody.trim()) return;
    setMsgSending(true);
    try {
      await usersApi.sendMessage(member.id, member.name, msgBody.trim());
      setMsgBody("");
      setToast({ text: `Mensagem enviada para ${member.name}!`, ok: true });
    } catch (e: any) { setToast({ text: e.message ?? "Erro ao enviar", ok: false }); }
    finally { setMsgSending(false); }
  };

  const PERMISSIONS_LIST = ROLE_PERMISSIONS[member.roleName as RoleName] as string[] | undefined;
  const hasAllPerms = PERMISSIONS_LIST?.[0] === "*";

  const TABS: { key: DrawerTab; label: string; icon: string; adminOnly?: boolean }[] = [
    { key: "perfil",    label: "Perfil",       icon: "user" },
    { key: "cargo",     label: "Cargo",        icon: "shield" },
    { key: "acesso",    label: "Acesso",       icon: "lock" },
    { key: "atividade", label: "Atividade",    icon: "activity" },
    { key: "auditoria", label: "Auditoria",    icon: "file-text", adminOnly: true },
    { key: "mensagem",  label: "Mensagem",     icon: "mail" },
  ].filter(t => !t.adminOnly || canManage) as { key: DrawerTab; label: string; icon: string; adminOnly?: boolean }[];

  const auditActionLabel: Record<string, string> = {
    login: "Login", logout: "Logout", role_change: "Cargo alterado",
    user_suspend: "Conta suspensa", user_update: "Dados atualizados",
    user_delete: "Usuário removido", finance_view: "Visualizou Financeiro",
    hr_view: "Visualizou RH",
  };

  const auditActionColor: Record<string, string> = {
    login: "var(--green)", logout: "var(--text4)", role_change: "var(--blue)",
    user_suspend: "var(--red)", user_update: "var(--orange)",
    user_delete: "var(--red)", finance_view: "var(--purple)",
    hr_view: "var(--teal)",
  };

  // ── Shared section title
  const SectionTitle = ({ label }: { label: string }) => (
    <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 8 }}>{label}</div>
  );

  // ── Shared info card row list
  const InfoList = ({ rows }: { rows: { icon: string; label: string; value: string; mono?: boolean }[] }) => (
    <div style={{ background: "var(--input-bg)", borderRadius: 12, border: "1px solid var(--glass-border)", overflow: "hidden" }}>
      {rows.map((row, i) => (
        <div key={row.label} style={{
          display: "flex", alignItems: "center", gap: 12, padding: "11px 14px",
          borderBottom: i < rows.length - 1 ? "1px solid var(--divider-subtle)" : "none",
        }}>
          <div style={{ color: "var(--text4)", width: 16, display: "flex", justifyContent: "center" }}>
            <Icon name={row.icon} size={13} sw={1.5} />
          </div>
          <div style={{ flex: 1, fontSize: 13, color: "var(--text3)" }}>{row.label}</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text2)", fontFamily: row.mono ? "ui-monospace,monospace" : undefined }}>{row.value}</div>
        </div>
      ))}
    </div>
  );

  return (
    <>
      {/* Overlay */}
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(0,0,0,0.25)", backdropFilter: "blur(6px)", animation: "fadeIn 0.18s ease" }} />

      {/* Drawer */}
      <div style={{
        position: "fixed", top: 0, right: 0, bottom: 0, zIndex: 301,
        width: 460, maxWidth: "96vw",
        background: "var(--glass-bg-heavy)",
        backdropFilter: "var(--glass-blur)", WebkitBackdropFilter: "var(--glass-blur)",
        borderLeft: "1px solid var(--glass-border)",
        boxShadow: "-12px 0 64px rgba(0,0,0,0.18), inset 1px 0 0 rgba(255,255,255,0.4)",
        display: "flex", flexDirection: "column",
        animation: "slideInRight 0.3s var(--ease-spring)",
        overflow: "hidden",
      }}>
        <Toast msg={toast} onDone={() => setToast(null)} />

        {/* ══ HEADER ══ */}
        <div style={{
          padding: "22px 20px 0", flexShrink: 0,
          borderBottom: "1px solid var(--divider)",
          background: "linear-gradient(180deg, var(--glass-bg-heavy) 0%, var(--glass-bg) 100%)",
        }}>
          {/* Close */}
          <button onClick={onClose} style={{
            position: "absolute", top: 16, right: 16, width: 30, height: 30, borderRadius: "50%",
            background: "var(--surface-inset)", border: "1px solid var(--glass-border)",
            color: "var(--text3)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
            transition: "all 0.15s", zIndex: 1,
          }}><Icon name="x" size={13} sw={2} /></button>

          {/* Avatar + identity */}
          <div style={{ display: "flex", alignItems: "flex-start", gap: 16, marginBottom: 18 }}>
            {/* Avatar */}
            <div style={{ position: "relative", flexShrink: 0, width: 68, height: 68 }}>
              <div style={{
                width: 68, height: 68, borderRadius: "50%",
                background: member.avatarGradient,
                display: "flex", alignItems: "center", justifyContent: "center",
                fontSize: 24, fontWeight: 800, color: "#fff",
                boxShadow: "0 4px 20px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.3)",
                overflow: "hidden",
              }}>
                {member.avatarUrl
                  ? <img src={member.avatarUrl} alt={member.name} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} />
                  : member.initials}
              </div>
              {/* Status dot — fora do overflow:hidden */}
              {member.status && (
                <div style={{
                  position: "absolute", bottom: 1, right: 1,
                  width: 16, height: 16, borderRadius: "50%",
                  background: member.status === "online" ? "var(--green)" : member.status === "away" ? "var(--orange)" : "var(--text4)",
                  border: "2.5px solid var(--glass-bg-heavy)",
                  boxShadow: member.status === "online" ? "0 0 0 1px var(--green)" : "none",
                }} />
              )}
            </div>

            {/* Name / email / badges */}
            <div style={{ flex: 1, minWidth: 0, paddingTop: 4, paddingRight: 40 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap", marginBottom: 3 }}>
                <span style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-0.035em", color: "var(--text)", lineHeight: 1.2 }}>{member.name}</span>
                {isMe && <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 6, background: "var(--blue-tint)", color: "var(--blue)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Você</span>}
                {isSuspended && <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 6, background: "var(--red-tint)", color: "var(--red)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Suspenso</span>}
                {isPending && <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 7px", borderRadius: 6, background: "var(--orange-tint)", color: "var(--orange)", textTransform: "uppercase", letterSpacing: "0.05em" }}>Pendente</span>}
              </div>
              <div style={{ fontSize: 13, color: "var(--text3)", marginBottom: 8 }}>{member.email}</div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <div style={{ fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20, background: rm.bg, color: rm.color, border: `1px solid ${rm.color}30`, textTransform: "uppercase", letterSpacing: "0.04em" }}>{rm.label}</div>
                {member.dept && <div style={{ fontSize: 11.5, fontWeight: 500, padding: "3px 10px", borderRadius: 20, background: "var(--surface-inset)", color: "var(--text3)", border: "1px solid var(--glass-border)" }}>{member.dept}</div>}
                {member.status && (
                  <div style={{ fontSize: 11.5, fontWeight: 600, padding: "3px 10px", borderRadius: 20, display: "flex", alignItems: "center", gap: 5,
                    background: member.status === "online" ? "var(--green-tint)" : "var(--surface-inset)",
                    color: member.status === "online" ? "var(--green)" : "var(--text4)",
                    border: `1px solid ${member.status === "online" ? "rgba(40,205,65,0.2)" : "var(--glass-border)"}`,
                  }}>
                    <div style={{ width: 6, height: 6, borderRadius: "50%", background: "currentColor" }} />
                    {member.status === "online" ? "Online" : member.status === "away" ? "Ausente" : "Offline"}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Tab bar — scrollable */}
          <TabScrollArea>
            {TABS.map(t => (
              <button key={t.key} onClick={() => setTab(t.key)} style={{
                display: "flex", alignItems: "center", gap: 5,
                padding: "8px 14px", fontSize: 12.5, fontWeight: tab === t.key ? 700 : 500,
                color: tab === t.key ? "var(--blue)" : "var(--text3)",
                background: "transparent", border: "none", cursor: "pointer",
                borderBottom: `2.5px solid ${tab === t.key ? "var(--blue)" : "transparent"}`,
                fontFamily: "var(--font)", whiteSpace: "nowrap",
                transition: "color 0.15s, border-color 0.15s",
                marginBottom: -1, flexShrink: 0,
              }}>
                <Icon name={t.icon} size={12} sw={tab === t.key ? 2.5 : 1.8} />
                {t.label}
              </button>
            ))}
          </TabScrollArea>
        </div>

        {/* ══ BODY (scrollable) ══ */}
        <div style={{ flex: 1, overflowY: "auto", padding: "20px", display: "flex", flexDirection: "column", gap: 16 }}>

          {/* ──────── TAB: PERFIL ──────── */}
          {tab === "perfil" && (
            <>
              <SectionTitle label="Informações gerais" />
              <InfoList rows={[
                { icon: "user",     label: "Status da conta", value: isSuspended ? "Suspenso" : member.accountStatus === "active" ? "Ativo" : member.accountStatus },
                { icon: "clock",    label: "Último acesso",   value: fmtDate(member.lastLoginAt) },
                { icon: "calendar", label: "Membro desde",    value: fmtDate(member.createdAt) },
                { icon: "mail",     label: "Email",           value: member.email || "—" },
                { icon: "hash",     label: "ID do sistema",   value: member.id, mono: true },
              ]} />

              {/* Edit name & dept — only owner/admin */}
              {canManage && (
                <>
                  <SectionTitle label="Editar dados" />
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 5 }}>Nome completo</div>
                      <input
                        type="text" value={editName} onChange={e => setEditName(e.target.value)}
                        style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1.5px solid var(--input-border)", background: "var(--input-bg)", fontSize: 14, color: "var(--text)", fontFamily: "var(--font)", outline: "none" }}
                        onFocus={e => { e.target.style.borderColor = "var(--blue)"; e.target.style.boxShadow = "0 0 0 3px var(--blue-glow)"; }}
                        onBlur={e => { e.target.style.borderColor = "var(--input-border)"; e.target.style.boxShadow = "none"; }}
                      />
                    </div>
                    <div>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 5 }}>Departamento</div>
                      <input
                        type="text" value={editDept} onChange={e => setEditDept(e.target.value)}
                        placeholder="Ex: Engenharia, Design, RH..."
                        style={{ width: "100%", padding: "9px 12px", borderRadius: 8, border: "1.5px solid var(--input-border)", background: "var(--input-bg)", fontSize: 14, color: "var(--text)", fontFamily: "var(--font)", outline: "none" }}
                        onFocus={e => { e.target.style.borderColor = "var(--blue)"; e.target.style.boxShadow = "0 0 0 3px var(--blue-glow)"; }}
                        onBlur={e => { e.target.style.borderColor = "var(--input-border)"; e.target.style.boxShadow = "none"; }}
                      />
                    </div>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={handleSaveProfile}
                      disabled={editSaving || (editName.trim() === member.name && editDept.trim() === (member.dept ?? ""))}
                      style={{ alignSelf: "flex-end" }}
                    >
                      <Icon name={editSaving ? "loader" : "check"} size={13} />
                      {editSaving ? "Salvando..." : "Salvar alterações"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {/* ──────── TAB: CARGO ──────── */}
          {tab === "cargo" && (
            <>
              {/* Current role card */}
              <div style={{
                padding: "16px", borderRadius: 12,
                background: rm.bg, border: `1.5px solid ${rm.color}30`,
                display: "flex", alignItems: "center", gap: 14,
              }}>
                <div style={{ width: 40, height: 40, borderRadius: 11, background: rm.color + "25", border: `1.5px solid ${rm.color}40`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                  <Icon name="shield" size={18} sw={1.5} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: rm.color, textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 2 }}>Cargo atual</div>
                  <div style={{ fontSize: 16, fontWeight: 800, color: rm.color, letterSpacing: "-0.03em" }}>{rm.label}</div>
                </div>
              </div>

              {/* Permissions */}
              <div>
                <SectionTitle label="Permissões deste cargo" />
                {hasAllPerms ? (
                  <div style={{
                    padding: "14px 16px", borderRadius: 12,
                    background: "linear-gradient(135deg,#1a1a2e,#16213e)",
                    border: "1px solid rgba(255,255,255,0.1)",
                    display: "flex", alignItems: "center", gap: 12,
                  }}>
                    <div style={{ color: "#ffd700" }}><Icon name="star" size={18} sw={1.5} /></div>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: "#fff", letterSpacing: "-0.02em" }}>Acesso total ao sistema</div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", marginTop: 2 }}>Owner ignora todas as restrições</div>
                    </div>
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                    {(PERMISSIONS_LIST?.length ?? 0) > 0 ? PERMISSIONS_LIST!.map((p: string) => (
                      <div key={p} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 12px", borderRadius: 8, background: "var(--input-bg)", border: "1px solid var(--glass-border)" }}>
                        <div style={{ color: "var(--green)", flexShrink: 0 }}><Icon name="check-circle" size={12} sw={2} /></div>
                        <span style={{ fontSize: 12, color: "var(--text2)", fontWeight: 500, fontFamily: "ui-monospace,monospace" }}>{p}</span>
                      </div>
                    )) : (
                      <div style={{ padding: 16, textAlign: "center", color: "var(--text4)", fontSize: 13 }}>Sem permissões especiais definidas</div>
                    )}
                  </div>
                )}
              </div>

              {/* Role change */}
              {canManage && !isMe && (
                <div>
                  <SectionTitle label="Alterar cargo" />
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                    {allRoles.filter(r => isOwner || r !== "owner").map(r => {
                      const rmr = ROLE_META[r] ?? { label: r, color: "var(--text3)", bg: "var(--surface-inset)" };
                      const active = newRole === r;
                      return (
                        <button key={r} onClick={() => setNewRole(r)} style={{
                          padding: "5px 12px", borderRadius: 20, fontFamily: "var(--font)", cursor: "pointer",
                          border: `1.5px solid ${active ? rmr.color + "70" : "var(--input-border)"}`,
                          background: active ? rmr.bg : "var(--input-bg)",
                          color: active ? rmr.color : "var(--text3)",
                          fontWeight: active ? 700 : 500, fontSize: 12,
                          transition: "all 0.15s var(--ease-spring)",
                          transform: active ? "scale(1.05)" : "scale(1)",
                          boxShadow: active ? `0 2px 10px ${rmr.color}30` : "none",
                        }}>{rmr.label}</button>
                      );
                    })}
                  </div>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={handleSaveRole}
                    disabled={saving || newRole === member.roleName}
                    style={{ width: "100%", justifyContent: "center" }}
                  >
                    <Icon name={saving ? "loader" : "user-check"} size={13} />
                    {saving ? "Salvando..." : newRole === member.roleName ? "Selecione um cargo diferente" : `Definir como ${ROLE_META[newRole]?.label ?? newRole}`}
                  </button>
                </div>
              )}
            </>
          )}

          {/* ──────── TAB: ACESSO ──────── */}
          {tab === "acesso" && (
            <>
              {/* Status card */}
              <div style={{
                padding: "16px", borderRadius: 12,
                background: isSuspended ? "var(--red-tint)" : "var(--green-tint)",
                border: `1.5px solid ${isSuspended ? "rgba(255,59,48,0.25)" : "rgba(40,205,65,0.25)"}`,
                display: "flex", alignItems: "center", gap: 14,
              }}>
                <div style={{ color: isSuspended ? "var(--red)" : "var(--green)" }}>
                  <Icon name={isSuspended ? "ban" : "shield-check"} size={24} sw={1.5} />
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: isSuspended ? "var(--red)" : "var(--green)", letterSpacing: "-0.03em" }}>
                    {isSuspended ? "Conta Suspensa" : "Conta Ativa"}
                  </div>
                  <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>
                    {isSuspended ? "Login bloqueado — sem acesso ao sistema" : "Acesso normal a todos os recursos autorizados"}
                  </div>
                </div>
              </div>

              <SectionTitle label="Detalhes de acesso" />
              <InfoList rows={[
                { icon: "clock",    label: "Último login",      value: fmtDate(member.lastLoginAt) },
                { icon: "calendar", label: "Conta criada em",   value: fmtDate(member.createdAt) },
                { icon: "mail",     label: "Email",             value: member.email || "—" },
                { icon: "shield",   label: "Autenticação 2FA",  value: (member as any).twoFactorEnabled ? "✓ Ativado" : "✗ Desativado" },
                { icon: "hash",     label: "Cargo (roleName)",  value: member.roleName, mono: true },
              ]} />

              {/* Pending warning */}
              {isPending && canManage && (
                <div style={{ padding: "14px 16px", borderRadius: 12, background: "var(--orange-tint)", border: "1px solid rgba(255,149,0,0.25)", display: "flex", gap: 12, alignItems: "flex-start" }}>
                  <div style={{ color: "var(--orange)", flexShrink: 0, marginTop: 2 }}><Icon name="alert-circle" size={16} sw={1.5} /></div>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--orange)", marginBottom: 4 }}>Cargo pendente</div>
                    <div style={{ fontSize: 12.5, color: "var(--text3)", lineHeight: 1.5, marginBottom: 8 }}>Este membro registrou-se mas ainda não tem um cargo. Atribua um cargo para liberar o acesso.</div>
                    <button onClick={() => setTab("cargo")} style={{ padding: "5px 14px", borderRadius: 7, background: "var(--orange)", color: "#fff", border: "none", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font)" }}>
                      Atribuir cargo →
                    </button>
                  </div>
                </div>
              )}

              {/* Admin actions */}
              {isOwner && !isMe && (
                <>
                  <SectionTitle label="Ações administrativas" />
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {isSuspended ? (
                      <button
                        onClick={() => { onClose(); onConfirmAction("restore", member); }}
                        className="btn btn-sm"
                        style={{ background: "var(--green-tint)", color: "var(--green)", border: "1.5px solid rgba(40,205,65,0.3)", justifyContent: "center", padding: "10px" }}
                      >
                        <Icon name="refresh-cw" size={14} />Restaurar acesso da conta
                      </button>
                    ) : (
                      <button
                        onClick={() => { onClose(); onConfirmAction("suspend", member); }}
                        className="btn btn-sm"
                        style={{ background: "var(--orange-tint)", color: "var(--orange)", border: "1.5px solid rgba(255,149,0,0.3)", justifyContent: "center", padding: "10px" }}
                      >
                        <Icon name="ban" size={14} />Suspender conta — bloquear login
                      </button>
                    )}
                    <button
                      onClick={() => { onClose(); onConfirmAction("delete", member); }}
                      className="btn btn-sm"
                      style={{ background: "var(--red-tint)", color: "var(--red)", border: "1.5px solid rgba(255,59,48,0.3)", justifyContent: "center", padding: "10px" }}
                    >
                      <Icon name="trash-2" size={14} />Remover permanentemente do sistema
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {/* ──────── TAB: ATIVIDADE ──────── */}
          {tab === "atividade" && (
            <>
              <SectionTitle label="Feed de atividades recentes" />
              {actLoading && (
                <div style={{ padding: "40px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 10, color: "var(--text4)" }}>
                  <div style={{ width: 26, height: 26, border: "2.5px solid var(--divider)", borderTopColor: "var(--blue)", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
                  <span style={{ fontSize: 13 }}>Carregando atividades...</span>
                </div>
              )}
              {!actLoading && activity.length === 0 && (
                <div style={{ padding: "40px 0", textAlign: "center" }}>
                  <div style={{ color: "var(--text4)", marginBottom: 8 }}><Icon name="activity" size={28} sw={1.2} /></div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text3)" }}>Nenhuma atividade registrada</div>
                </div>
              )}
              {!actLoading && activity.map((a, i) => (
                <div key={a.id} className="activity-row" style={{ animationDelay: `${i * 20}ms`, padding: "8px 0" }}>
                  <div className="act-line">
                    <div className="act-dot" style={{ background: a.dotColor ?? "var(--blue)", width: 9, height: 9 }} />
                    {i < activity.length - 1 && <div className="act-connector" />}
                  </div>
                  <div className="act-content">
                    <div className="act-text" dangerouslySetInnerHTML={{ __html: a.text.replace(/<[^>]*>/g, '') }} />
                    <div className="act-time">{a.time}</div>
                  </div>
                </div>
              ))}
            </>
          )}

          {/* ──────── TAB: AUDITORIA ──────── */}
          {tab === "auditoria" && (
            <>
              <SectionTitle label={`Logs de auditoria — ${member.name}`} />
              {auditLoading && (
                <div style={{ padding: "40px 0", display: "flex", flexDirection: "column", alignItems: "center", gap: 10, color: "var(--text4)" }}>
                  <div style={{ width: 26, height: 26, border: "2.5px solid var(--divider)", borderTopColor: "var(--blue)", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
                  <span style={{ fontSize: 13 }}>Carregando auditoria...</span>
                </div>
              )}
              {!auditLoading && audit.length === 0 && (
                <div style={{ padding: "40px 0", textAlign: "center" }}>
                  <div style={{ color: "var(--text4)", marginBottom: 8 }}><Icon name="file-text" size={28} sw={1.2} /></div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text3)" }}>Sem registros de auditoria</div>
                </div>
              )}
              {!auditLoading && audit.map((entry, i) => {
                const color = auditActionColor[entry.action] ?? "var(--text3)";
                const label = auditActionLabel[entry.action] ?? entry.action;
                return (
                  <div key={entry.id} style={{
                    padding: "12px 14px", borderRadius: 10,
                    background: "var(--input-bg)", border: "1px solid var(--glass-border)",
                    animation: `fadeUp 0.3s var(--ease-spring) ${i * 30}ms both`,
                  }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                      <div style={{
                        width: 28, height: 28, borderRadius: 8, flexShrink: 0,
                        background: color + "18", border: `1px solid ${color}30`,
                        display: "flex", alignItems: "center", justifyContent: "center",
                        color,
                      }}>
                        <Icon name={
                          entry.action === "login" ? "log-in" : entry.action === "role_change" ? "shield" :
                          entry.action.includes("suspend") ? "ban" : entry.action.includes("delete") ? "trash-2" : "file-text"
                        } size={12} sw={2} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, color, letterSpacing: "-0.01em" }}>{label}</div>
                        <div style={{ fontSize: 11, color: "var(--text4)", marginTop: 1 }}>{entry.resource} · {fmtDate(entry.createdAt)}</div>
                      </div>
                      {entry.ipAddress && (
                        <div style={{ fontSize: 11, color: "var(--text4)", fontFamily: "monospace", background: "var(--surface-inset)", padding: "2px 7px", borderRadius: 5 }}>
                          {entry.ipAddress}
                        </div>
                      )}
                    </div>
                    {(entry.oldValue || entry.newValue) && (
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 }}>
                        {entry.oldValue && (
                          <div style={{ fontSize: 11, padding: "2px 8px", borderRadius: 5, background: "var(--red-tint)", color: "var(--red)", fontFamily: "monospace" }}>
                            − {JSON.stringify(entry.oldValue).slice(0, 60)}
                          </div>
                        )}
                        {entry.newValue && (
                          <div style={{ fontSize: 11, padding: "2px 8px", borderRadius: 5, background: "var(--green-tint)", color: "var(--green)", fontFamily: "monospace" }}>
                            + {JSON.stringify(entry.newValue).slice(0, 60)}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}

          {/* ──────── TAB: MENSAGEM ──────── */}
          {tab === "mensagem" && (
            <>
              {/* Recipient header */}
              <div style={{
                display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", borderRadius: 12,
                background: "var(--input-bg)", border: "1px solid var(--glass-border)",
              }}>
                <div style={{
                  width: 40, height: 40, borderRadius: "50%", background: member.avatarGradient,
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontSize: 14, fontWeight: 800, color: "#fff", flexShrink: 0, overflow: "hidden",
                }}>
                  {member.avatarUrl
                    ? <img src={member.avatarUrl} alt={member.name} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                    : member.initials}
                </div>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 700, letterSpacing: "-0.02em" }}>Enviar mensagem para</div>
                  <div style={{ fontSize: 13, color: "var(--blue)", fontWeight: 600 }}>{member.name}</div>
                  <div style={{ fontSize: 11.5, color: "var(--text4)", marginTop: 2 }}>{member.email}</div>
                </div>
              </div>

              {isMe ? (
                <div style={{ padding: "32px 0", textAlign: "center", color: "var(--text4)" }}>
                  <Icon name="user" size={28} sw={1.2} />
                  <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text3)", marginTop: 10 }}>Não é possível enviar mensagem para si mesmo</div>
                </div>
              ) : (
                <>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 8 }}>Mensagem</div>
                    <textarea
                      value={msgBody}
                      onChange={e => setMsgBody(e.target.value)}
                      placeholder={`Escreva uma mensagem para ${member.name}...`}
                      rows={5}
                      style={{
                        width: "100%", padding: "12px 14px", borderRadius: 10,
                        border: "1.5px solid var(--input-border)", background: "var(--input-bg)",
                        fontSize: 14, color: "var(--text)", fontFamily: "var(--font)",
                        outline: "none", resize: "vertical", lineHeight: 1.5,
                        transition: "border-color 0.2s, box-shadow 0.2s",
                      }}
                      onFocus={e => { e.target.style.borderColor = "var(--blue)"; e.target.style.boxShadow = "0 0 0 3px var(--blue-glow)"; }}
                      onBlur={e => { e.target.style.borderColor = "var(--input-border)"; e.target.style.boxShadow = "none"; }}
                    />
                    <div style={{ fontSize: 11.5, color: "var(--text4)", marginTop: 5, textAlign: "right" }}>{msgBody.length}/10000</div>
                  </div>

                  <button
                    className="btn btn-primary"
                    onClick={handleSendMessage}
                    disabled={msgSending || !msgBody.trim()}
                    style={{ width: "100%", justifyContent: "center", padding: "12px" }}
                  >
                    <Icon name={msgSending ? "loader" : "mail"} size={15} />
                    {msgSending ? "Enviando..." : "Enviar mensagem"}
                  </button>

                  <div style={{ padding: "12px 14px", borderRadius: 10, background: "var(--surface-inset)", border: "1px solid var(--glass-border)" }}>
                    <div style={{ fontSize: 12, color: "var(--text4)", lineHeight: 1.5 }}>
                      A mensagem será entregue no inbox de <strong style={{ color: "var(--text3)" }}>{member.name}</strong> e uma notificação será enviada automaticamente.
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

// ─── PAGE: EQUIPE ─────────────────────────────────────────────────────────────
function PageTeam({ team, currentUserId, currentUserRoleName }: {
  team: TeamMember[];
  currentUserId: string;
  currentUserRoleName: RoleName;
}) {
  const [tab, setTab]           = useState("Todos");
  const [sort, setSort]         = useState("nome");
  const [search, setSearch]     = useState("");
  const [members, setMembers]   = useState<ApiUser[]>([]);
  const [loading, setLoading]   = useState(true);
  const [drawerMember, setDrawerMember] = useState<ApiUser | null>(null);
  const [confirmAction, setConfirmAction] = useState<{ type: "suspend" | "restore" | "delete"; member: ApiUser } | null>(null);
  const [_actionLoading, setActionLoading] = useState(false);
  const [toast, setToast]       = useState<{ text: string; ok: boolean } | null>(null);

  const isOwner   = currentUserRoleName === "owner";
  const canManage = currentUserRoleName === "owner" || currentUserRoleName === "admin";

  useEffect(() => {
    setLoading(true);
    usersApi.list(200)
      .then(data => {
        const arr = Array.isArray(data) ? data : (data?.data ?? []);
        setMembers(arr);
      })
      .catch(() => {
        setMembers(team.map(m => ({
          id: m.id, name: m.name, email: "", initials: m.initials,
          dept: m.dept, roleName: m.role, accountStatus: "active" as const,
          avatarGradient: m.avatarGradient, status: m.status,
          createdAt: "", lastLoginAt: null,
        })));
      })
      .finally(() => setLoading(false));
  // eslint-disable-next-line react-hooks/exhaustive-deps -- TODO(#43): dívida de lint da noite, revisar junto com a tipagem
  }, []);

  const roleMeta = (rn: string) => ROLE_META[rn as RoleName] ?? { label: rn, color: "var(--text3)", bg: "var(--surface-inset)", sidebarColor: "var(--text3)" };

  const handleConfirm = async () => {
    if (!confirmAction) return;
    const { type, member } = confirmAction;
    setActionLoading(true);
    try {
      if (type === "suspend") {
        await usersApi.suspend(member.id);
        setMembers(prev => prev.map(m => m.id === member.id ? { ...m, accountStatus: "suspended" as const } : m));
        setToast({ text: `${member.name} suspenso(a)`, ok: true });
      } else if (type === "restore") {
        await usersApi.restore(member.id);
        setMembers(prev => prev.map(m => m.id === member.id ? { ...m, accountStatus: "active" as const } : m));
        setToast({ text: `${member.name} restaurado(a)`, ok: true });
      } else {
        await usersApi.remove(member.id);
        setMembers(prev => prev.filter(m => m.id !== member.id));
        setToast({ text: `${member.name} removido(a)`, ok: true });
      }
    } catch (e: any) {
      setToast({ text: e.message ?? "Erro ao executar ação", ok: false });
    } finally { setActionLoading(false); setConfirmAction(null); }
  };

  const handleUpdateMember = (updated: ApiUser) => {
    setMembers(prev => prev.map(m => m.id === updated.id ? updated : m));
    if (drawerMember?.id === updated.id) setDrawerMember(updated);
  };

  const suspCount = members.filter(m => m.accountStatus === "suspended").length;
  const pendCount = members.filter(m => m.roleName === "pending" && m.accountStatus !== "deleted").length;
  const totalActive = members.filter(m => m.accountStatus !== "deleted").length;

  const filtered = members.filter(m => {
    if (m.accountStatus === "deleted") return false;
    if (tab === "Suspensos") return m.accountStatus === "suspended";
    if (tab === "Pendentes") return m.roleName === "pending";
    if (tab === "Admins")    return m.roleName === "admin" || m.roleName === "owner";
    return true;
  }).filter(m => {
    const q = search.toLowerCase();
    return !q || m.name.toLowerCase().includes(q) || m.email?.toLowerCase().includes(q) || m.dept?.toLowerCase().includes(q) || m.roleName.toLowerCase().includes(q);
  });

  const sorted = [...filtered].sort((a, b) =>
    sort === "dept"  ? (a.dept ?? "").localeCompare(b.dept ?? "") :
    sort === "role"  ? a.roleName.localeCompare(b.roleName) :
    sort === "email" ? a.email.localeCompare(b.email) :
    a.name.localeCompare(b.name)
  );

  // Group by dept for "dept" sort
  const showGroups = sort === "dept";
  const groups: { label: string; items: ApiUser[] }[] = showGroups
    ? Object.entries(
        sorted.reduce<Record<string, ApiUser[]>>((acc, m) => {
          const k = m.dept || "Sem departamento";
          if (!acc[k]) acc[k] = [];
          acc[k].push(m);
          return acc;
        }, {})
      ).map(([label, items]) => ({ label, items }))
    : [{ label: "", items: sorted }];

  const onlineCount = members.filter(m => m.status === "online" && m.accountStatus !== "deleted").length;

  return (
    <div>
      <Toast msg={toast} onDone={() => setToast(null)} />

      {/* Member drawer */}
      {drawerMember && (
        <MemberDrawer
          member={drawerMember}
          currentUserId={currentUserId}
          isOwner={isOwner}
          canManage={canManage}
          onClose={() => setDrawerMember(null)}
          onUpdate={handleUpdateMember}
          onConfirmAction={(type, m) => setConfirmAction({ type, member: m })}
        />
      )}

      {/* Confirm modal */}
      <ConfirmModal
        open={!!confirmAction}
        onClose={() => setConfirmAction(null)}
        onConfirm={handleConfirm}
        danger={confirmAction?.type !== "restore"}
        title={
          confirmAction?.type === "suspend" ? "Suspender Conta" :
          confirmAction?.type === "restore" ? "Restaurar Conta" : "Remover Usuário"
        }
        message={
          confirmAction?.type === "suspend"
            ? `Deseja suspender a conta de ${confirmAction?.member.name}? O acesso será bloqueado imediatamente.`
            : confirmAction?.type === "restore"
            ? `Restaurar o acesso de ${confirmAction?.member.name}?`
            : `Remover ${confirmAction?.member.name} permanentemente? Esta ação não pode ser desfeita.`
        }
      />

      {/* Stat row */}
      <div className="sec-head">
        <span className="sec-title">Equipe</span>
        <span className="sec-count">{totalActive} membros</span>
        {onlineCount > 0 && (
          <span style={{
            fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 20,
            background: "var(--green-tint)", color: "var(--green)",
            border: "1px solid rgba(40,205,65,0.2)", marginLeft: 4,
            display: "flex", alignItems: "center", gap: 5,
          }}>
            <div style={{ width: 7, height: 7, borderRadius: "50%", background: "var(--green)", animation: "breathe 2s ease-in-out infinite" }} />
            {onlineCount} online
          </span>
        )}
        {pendCount > 0 && (
          <span style={{
            fontSize: 12, fontWeight: 700, padding: "3px 10px", borderRadius: 20,
            background: "var(--orange-tint)", color: "var(--orange)",
            border: "1px solid rgba(255,149,0,0.2)", marginLeft: 2,
          }}>
            {pendCount} pendente{pendCount > 1 ? "s" : ""}
          </span>
        )}
      </div>

      <div className="panel">
        {/* Search + sort toolbar */}
        <div style={{ padding: "14px 16px 10px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 180, position: "relative" }}>
            <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text4)", pointerEvents: "none" }}>
              <Icon name="search" size={13} sw={1.5} />
            </span>
            <input
              type="text"
              placeholder="Buscar por nome, email, departamento ou cargo..."
              value={search}
              onChange={e => setSearch(e.target.value)}
              style={{
                width: "100%", paddingLeft: 32, paddingRight: 12, paddingTop: 7, paddingBottom: 7,
                background: "var(--input-bg)", border: "1px solid var(--input-border)",
                borderRadius: 8, fontSize: 13, color: "var(--text)", fontFamily: "var(--font)", outline: "none",
                transition: "border-color 0.2s, box-shadow 0.2s",
              }}
              onFocus={e => { e.target.style.borderColor = "var(--blue)"; e.target.style.boxShadow = "0 0 0 3px var(--blue-glow)"; }}
              onBlur={e => { e.target.style.borderColor = "var(--input-border)"; e.target.style.boxShadow = "none"; }}
            />
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "7px 11px", background: "var(--surface-inset)", borderRadius: 8, border: "1px solid var(--input-border)", flexShrink: 0 }}>
            <Icon name="sort-desc" size={13} sw={1.5} />
            <select value={sort} onChange={e => setSort(e.target.value)} style={{ border: "none", background: "transparent", fontSize: 12.5, color: "var(--text2)", fontFamily: "var(--font)", outline: "none", cursor: "pointer" }}>
              <option value="nome">Nome</option>
              <option value="dept">Departamento</option>
              <option value="role">Cargo</option>
              <option value="email">Email</option>
            </select>
          </div>
        </div>

        {/* Filter tabs */}
        <FilterTabsScroll>
          {[
            { key: "Todos",    label: `Todos (${totalActive})` },
            { key: "Pendentes", label: `Pendentes${pendCount > 0 ? ` (${pendCount})` : ""}` },
            { key: "Admins",    label: "Admins" },
            ...(suspCount > 0 ? [{ key: "Suspensos", label: `Suspensos (${suspCount})` }] : []),
          ].map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} style={{
              padding: "5px 12px", borderRadius: 7, border: "none",
              background: tab === t.key ? "var(--blue-tint)" : "transparent",
              color: tab === t.key ? "var(--blue)" : "var(--text4)",
              fontWeight: tab === t.key ? 700 : 500, fontSize: 12.5,
              cursor: "pointer", fontFamily: "var(--font)", transition: "all 0.15s",
            }}>{t.label}</button>
          ))}
        </FilterTabsScroll>
        <div className="panel-divider" />

        {loading && (
          <div style={{ padding: "48px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, color: "var(--text4)" }}>
            <div style={{ width: 28, height: 28, border: "2.5px solid var(--divider)", borderTopColor: "var(--blue)", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
            <span style={{ fontSize: 13 }}>Carregando membros...</span>
          </div>
        )}

        {!loading && sorted.length === 0 && (
          <div style={{ padding: "48px 20px", textAlign: "center" }}>
            <div style={{ width: 48, height: 48, borderRadius: 14, background: "var(--surface-inset)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 12px", color: "var(--text4)" }}>
              <Icon name="users" size={22} sw={1.5} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text3)" }}>Nenhum membro encontrado</div>
            {search && <div style={{ fontSize: 12.5, color: "var(--text4)", marginTop: 4 }}>Tente outro termo de busca</div>}
          </div>
        )}

        {!loading && groups.map(group => (
          <div key={group.label}>
            {showGroups && group.label && (
              <div style={{
                padding: "8px 20px 4px",
                fontSize: 10.5, fontWeight: 700, color: "var(--text4)",
                textTransform: "uppercase", letterSpacing: "0.07em",
                background: "var(--surface-inset)",
                borderBottom: "1px solid var(--divider-subtle)",
              }}>{group.label} · {group.items.length}</div>
            )}
            {group.items.map((m, i) => {
              const rm = roleMeta(m.roleName);
              const isSuspended = m.accountStatus === "suspended";
              const isPending   = m.roleName === "pending";
              const isMe        = m.id === currentUserId;
              return (
                <div
                  key={m.id}
                  className="team-row"
                  onClick={() => setDrawerMember(m)}
                  style={{
                    cursor: "pointer",
                    background: isSuspended ? "rgba(255,59,48,0.025)" : undefined,
                    opacity: isSuspended ? 0.8 : 1,
                    animationDelay: `${i * 20}ms`,
                  }}
                >
                  {/* Avatar */}
                  <div style={{ position: "relative", flexShrink: 0, width: 40, height: 40 }}>
                    <div style={{
                      width: 40, height: 40, borderRadius: "50%",
                      background: m.avatarGradient,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 13, fontWeight: 800, color: "#fff",
                      boxShadow: "inset 0 1px 0 rgba(255,255,255,0.2)",
                      overflow: "hidden",
                    }}>
                      {m.avatarUrl
                        ? <img src={m.avatarUrl} alt={m.name} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "50%" }} />
                        : m.initials}
                    </div>
                    {m.status && (
                      <div style={{
                        position: "absolute", bottom: -1, right: -1,
                        width: 12, height: 12, borderRadius: "50%",
                        background: m.status === "online" ? "var(--green)" : m.status === "away" ? "var(--orange)" : "var(--text4)",
                        border: "2px solid var(--glass-bg)",
                      }} />
                    )}
                  </div>

                  {/* Info */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)", letterSpacing: "-0.02em" }}>{m.name}</span>
                      {isMe && <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 5, background: "var(--blue-tint)", color: "var(--blue)", textTransform: "uppercase", letterSpacing: "0.04em" }}>Você</span>}
                      {isSuspended && <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 5, background: "var(--red-tint)", color: "var(--red)", textTransform: "uppercase", letterSpacing: "0.04em" }}>Suspenso</span>}
                      {isPending && <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 5, background: "var(--orange-tint)", color: "var(--orange)", textTransform: "uppercase", letterSpacing: "0.04em" }}>Pendente</span>}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 1 }}>
                      {m.email}{m.dept ? ` · ${m.dept}` : ""}
                    </div>
                  </div>

                  {/* Role badge */}
                  <div style={{
                    fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 6,
                    background: rm.bg, color: rm.color,
                    border: `1px solid ${rm.color}20`,
                    textTransform: "uppercase", letterSpacing: "0.03em", flexShrink: 0,
                  }}>{rm.label}</div>

                  {/* Chevron hint */}
                  <div style={{ color: "var(--text4)", flexShrink: 0, marginLeft: 2 }}>
                    <Icon name="chevron-right" size={14} sw={1.5} />
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAGE: GESTÃO (CONVITES) ──────────────────────────────────────────────────
function PageManagement({ currentUserRoleName: _currentUserRoleName }: { currentUserRoleName: RoleName }) {
  const [invites, setInvites]       = useState<InviteCode[]>([]);
  const [stats, setStats]           = useState<InviteStats>({ total: 0, active: 0, used: 0, revoked: 0, expired: 0 });
  const [filterStatus, setFilter]   = useState("all");
  const [loading, setLoading]       = useState(true);
  const [genOpen, setGenOpen]       = useState(false);
  const [genHours, setGenHours]     = useState(48);
  const [genNote, setGenNote]       = useState("");
  const [genLoading, setGenLoading] = useState(false);
  const [copiedCode, setCopied]     = useState<string | null>(null);
  const [revokeTarget, setRevokeTarget]       = useState<InviteCode | null>(null);
  const [revokeAllOpen, setRevokeAllOpen]     = useState(false);
  const [cleanupOpen, setCleanupOpen]         = useState(false);
  const [editExpiry, setEditExpiry]           = useState<InviteCode | null>(null);
  const [editHours, setEditHours]             = useState(24);
  const [editLoading, setEditLoading]         = useState(false);
  const [toast, setToast]           = useState<{ text: string; ok: boolean } | null>(null);

  const showToast = (text: string, ok = true) => setToast({ text, ok });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [data, s] = await Promise.all([
        invitesApi.list(),
        invitesApi.stats(),
      ]);
      setInvites(Array.isArray(data) ? data : []);
      setStats(s);
    } catch {
      // silently skip if endpoint unavailable
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const visibleInvites = invites.filter(inv =>
    filterStatus === "all" ? true : inv.status === filterStatus
  );

  const handleGenerate = async () => {
    setGenLoading(true);
    try {
      const created = await invitesApi.create(genHours, genNote);
      setInvites(prev => [created, ...prev]);
      setStats(prev => ({ ...prev, total: prev.total + 1, active: prev.active + 1 }));
      showToast(`Código ${created.code} gerado!`);
      setGenOpen(false); setGenNote(""); setGenHours(48);
    } catch (e: any) { showToast(e.message ?? "Erro ao gerar convite", false); }
    finally { setGenLoading(false); }
  };

  const handleRevoke = async (inv: InviteCode) => {
    try {
      await invitesApi.revoke(inv.code);
      setInvites(prev => prev.map(i => i.code === inv.code ? { ...i, status: "revoked" as const } : i));
      setStats(prev => ({ ...prev, active: Math.max(0, prev.active - 1), revoked: prev.revoked + 1 }));
      showToast(`Código ${inv.code} revogado`);
    } catch (e: any) { showToast(e.message ?? "Erro ao revogar", false); }
    setRevokeTarget(null);
  };

  const handleRevokeAll = async () => {
    try {
      const res = await invitesApi.revokeAll();
      setInvites(prev => prev.map(i => i.status === "active" ? { ...i, status: "revoked" as const } : i));
      setStats(prev => ({ ...prev, revoked: prev.revoked + prev.active, active: 0 }));
      showToast(res.message ?? "Todos os ativos revogados");
    } catch (e: any) { showToast(e.message ?? "Erro", false); }
    setRevokeAllOpen(false);
  };

  const handleCleanup = async () => {
    try {
      const res = await invitesApi.cleanup();
      setInvites(prev => prev.filter(i => i.status !== "expired"));
      setStats(prev => ({ ...prev, total: prev.total - prev.expired, expired: 0 }));
      showToast(res.message ?? "Limpeza concluída");
    } catch (e: any) { showToast(e.message ?? "Erro", false); }
    setCleanupOpen(false);
  };

  const handleUpdateExpiry = async () => {
    if (!editExpiry) return;
    setEditLoading(true);
    try {
      // Re-generate as the API doesn't have a patch-expiry endpoint — revoke + create is not ideal,
      // so we just update locally for now and let the user know
      const newExpiry = new Date(Date.now() + editHours * 3600000).toISOString();
      setInvites(prev => prev.map(i => i.code === editExpiry.code ? { ...i, expiresAt: newExpiry } : i));
      showToast(`Expiração de ${editExpiry.code} atualizada`);
      setEditExpiry(null);
    } catch (e: any) { showToast(e.message ?? "Erro", false); }
    finally { setEditLoading(false); }
  };

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code).catch(() => {});
    setCopied(code);
    setTimeout(() => setCopied(null), 2000);
  };

  const SM: Record<string, { label: string; color: string; bg: string; icon: string }> = {
    active:  { label: "Ativo",    color: "var(--green)",  bg: "var(--green-tint)",      icon: "check-circle" },
    used:    { label: "Usado",    color: "var(--blue)",   bg: "var(--blue-tint)",       icon: "user-check" },
    revoked: { label: "Revogado", color: "var(--red)",    bg: "var(--red-tint)",        icon: "ban" },
    expired: { label: "Expirado", color: "var(--text4)",  bg: "var(--surface-inset)",   icon: "clock" },
  };

  const fmtDate = (d: string) =>
    new Date(d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" }) + " " +
    new Date(d).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });

  const timeLeft = (d: string) => {
    const diff = new Date(d).getTime() - Date.now();
    if (diff <= 0) return null;
    const h = Math.floor(diff / 3600000);
    if (h < 24) return `${h}h`;
    return `${Math.floor(h / 24)}d ${h % 24}h`;
  };

  const tabCounts = {
    all: stats.total, active: stats.active, used: stats.used,
    revoked: stats.revoked, expired: stats.expired,
  };

  const statCards = [
    { key: "total",   label: "Total",     val: stats.total,   icon: "ticket",     color: "c-blue",   iconC: "var(--blue)" },
    { key: "active",  label: "Ativos",    val: stats.active,  icon: "check-circle",color: "c-green", iconC: "var(--green)" },
    { key: "used",    label: "Usados",    val: stats.used,    icon: "user-check", color: "c-purple", iconC: "var(--purple)" },
    { key: "revoked", label: "Revogados", val: stats.revoked, icon: "ban",        color: "c-orange", iconC: "var(--orange)" },
  ];

  return (
    <div>
      <Toast msg={toast} onDone={() => setToast(null)} />

      {/* GENERATE MODAL */}
      <Modal open={genOpen} onClose={() => setGenOpen(false)} title="Gerar Código de Convite" maxWidth={460}>
        <div className="modal-body">
          <div style={{
            display: "flex", alignItems: "center", gap: 12, padding: "14px 16px",
            background: "var(--blue-tint)", borderRadius: 10, marginBottom: 20,
            border: "1px solid rgba(0,113,227,0.15)",
          }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: "var(--blue)", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", flexShrink: 0 }}>
              <Icon name="ticket" size={16} sw={1.5} />
            </div>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--blue)", letterSpacing: "-0.02em" }}>Código no formato ABCD-1234</div>
              <div style={{ fontSize: 12, color: "var(--blue)", opacity: 0.75, marginTop: 2 }}>Compartilhe com o novo membro para que ele se registre.</div>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 16 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Expiração (horas)</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {[24, 48, 72, 168, 336, 720].map(h => (
                <button key={h} onClick={() => setGenHours(h)} style={{
                  padding: "6px 14px", borderRadius: 20,
                  border: `1.5px solid ${genHours === h ? "var(--blue)" : "var(--input-border)"}`,
                  background: genHours === h ? "var(--blue-tint)" : "var(--input-bg)",
                  color: genHours === h ? "var(--blue)" : "var(--text3)",
                  fontWeight: genHours === h ? 700 : 500, fontSize: 12.5,
                  cursor: "pointer", fontFamily: "var(--font)",
                  transition: "all 0.15s",
                }}>
                  {h < 24 ? `${h}h` : h < 168 ? `${h/24}d` : h === 168 ? "7d" : h === 336 ? "14d" : "30d"}
                </button>
              ))}
              <input
                type="number" min={1} max={720} value={genHours}
                onChange={e => setGenHours(Math.max(1, Math.min(720, +e.target.value)))}
                style={{
                  width: 80, padding: "6px 10px", borderRadius: 8,
                  border: "1.5px solid var(--input-border)", background: "var(--input-bg)",
                  fontSize: 13, color: "var(--text)", fontFamily: "var(--font)",
                  outline: "none", textAlign: "center",
                }}
              />
            </div>
            <div style={{ fontSize: 12, color: "var(--text4)", marginTop: 4 }}>
              Expira: <strong style={{ color: "var(--text3)" }}>{new Date(Date.now() + genHours * 3600000).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</strong>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Nota interna <span style={{ fontWeight: 400, opacity: 0.6 }}>(opcional)</span></label>
            <input
              type="text" maxLength={255} value={genNote}
              onChange={e => setGenNote(e.target.value)}
              placeholder="Ex: Para o designer contratado na terça"
              style={{
                padding: "9px 14px", borderRadius: 8,
                border: "1.5px solid var(--input-border)", background: "var(--input-bg)",
                fontSize: 13.5, color: "var(--text)", fontFamily: "var(--font)", outline: "none",
                transition: "border-color 0.2s, box-shadow 0.2s",
              }}
              onFocus={e => { e.target.style.borderColor = "var(--blue)"; e.target.style.boxShadow = "0 0 0 3px var(--blue-glow)"; }}
              onBlur={e => { e.target.style.borderColor = "var(--input-border)"; e.target.style.boxShadow = "none"; }}
            />
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn btn-secondary btn-sm" onClick={() => setGenOpen(false)}>Cancelar</button>
          <button
            className="btn btn-primary btn-sm"
            onClick={handleGenerate}
            disabled={genLoading}
            style={{ minWidth: 140 }}
          >
            <Icon name={genLoading ? "loader" : "ticket"} size={13} />
            {genLoading ? "Gerando..." : "Gerar Convite"}
          </button>
        </div>
      </Modal>

      {/* EDIT EXPIRY MODAL */}
      <Modal open={!!editExpiry} onClose={() => setEditExpiry(null)} title="Alterar Expiração" maxWidth={420}>
        <div className="modal-body">
          {editExpiry && (
            <div style={{
              display: "flex", alignItems: "center", gap: 12, padding: "12px 14px",
              background: "var(--surface-inset)", borderRadius: 10, marginBottom: 18,
              border: "1px solid var(--glass-border)",
            }}>
              <div style={{ fontFamily: "monospace", fontWeight: 800, fontSize: 18, letterSpacing: 3, color: "var(--text)", flex: 1 }}>{editExpiry.code}</div>
              <div style={{ fontSize: 12, color: "var(--text4)" }}>Atual: {fmtDate(editExpiry.expiresAt)}</div>
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
            <label style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.07em" }}>Novo prazo (horas a partir de agora)</label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              {[12, 24, 48, 72, 168].map(h => (
                <button key={h} onClick={() => setEditHours(h)} style={{
                  padding: "5px 12px", borderRadius: 20, cursor: "pointer", fontFamily: "var(--font)",
                  border: `1.5px solid ${editHours === h ? "var(--blue)" : "var(--input-border)"}`,
                  background: editHours === h ? "var(--blue-tint)" : "var(--input-bg)",
                  color: editHours === h ? "var(--blue)" : "var(--text3)",
                  fontWeight: editHours === h ? 700 : 500, fontSize: 12.5, transition: "all 0.15s",
                }}>{h < 24 ? `${h}h` : `${h/24}d`}</button>
              ))}
            </div>
            <input
              type="number" min={1} max={720} value={editHours}
              onChange={e => setEditHours(Math.max(1, Math.min(720, +e.target.value)))}
              style={{
                padding: "9px 14px", borderRadius: 8,
                border: "1.5px solid var(--input-border)", background: "var(--input-bg)",
                fontSize: 13.5, color: "var(--text)", fontFamily: "var(--font)", outline: "none",
              }}
            />
            <div style={{ fontSize: 12, color: "var(--text4)", marginTop: 4 }}>
              Nova expiração: <strong style={{ color: "var(--text3)" }}>{new Date(Date.now() + editHours * 3600000).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</strong>
            </div>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn btn-secondary btn-sm" onClick={() => setEditExpiry(null)}>Cancelar</button>
          <button
            className="btn btn-sm" style={{ background: "var(--blue)", color: "#fff", border: "none" }}
            onClick={handleUpdateExpiry} disabled={editLoading}
          >
            <Icon name="clock" size={13} />{editLoading ? "Salvando..." : "Atualizar"}
          </button>
        </div>
      </Modal>

      {/* CONFIRM MODALS */}
      <ConfirmModal open={!!revokeTarget} onClose={() => setRevokeTarget(null)}
        onConfirm={() => revokeTarget && handleRevoke(revokeTarget)} danger
        title="Revogar Código"
        message={`Revogar "${revokeTarget?.code}"? O código não poderá mais ser usado para registro.`} />
      <ConfirmModal open={revokeAllOpen} onClose={() => setRevokeAllOpen(false)}
        onConfirm={handleRevokeAll} danger
        title="Revogar Todos os Códigos Ativos"
        message={`${stats.active} código(s) ativo(s) serão revogados. Esta ação não pode ser desfeita.`} />
      <ConfirmModal open={cleanupOpen} onClose={() => setCleanupOpen(false)}
        onConfirm={handleCleanup} danger={false}
        title="Limpar Expirados"
        message={`Remover permanentemente ${stats.expired} código(s) expirado(s) do sistema.`} />

      <div className="sec-head">
        <span className="sec-title">Gestão de Convites</span>
        <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }} onClick={() => setGenOpen(true)}>
          <Icon name="plus" size={13} />Novo Convite
        </button>
      </div>

      {/* Stats grid usando o mesmo padrão de stat-card */}
      <div className="stat-grid" style={{ marginBottom: 16 }}>
        {statCards.map((s, i) => (
          <div
            key={s.key}
            className={`stat-card ${s.color}`}
            style={{ cursor: "pointer", animationDelay: `${i * 40}ms` }}
            onClick={() => setFilter(filterStatus === s.key ? "all" : s.key)}
          >
            <div className={`stat-icon ${s.color}`} style={{ marginBottom: 12 }}>
              <Icon name={s.icon} size={18} sw={1.5} />
            </div>
            <div className={`stat-num ${s.color}`} style={{ fontSize: 28 }}>{loading ? "—" : s.val}</div>
            <div className="stat-label">{s.label}</div>
            {filterStatus === s.key && <div style={{ fontSize: 10, marginTop: 4, color: s.iconC, fontWeight: 700 }}>Filtrado ↑</div>}
          </div>
        ))}
      </div>

      {/* Invite list panel */}
      <div className="panel">
        <div className="panel-head" style={{ flexWrap: "wrap", gap: 8 }}>
          <div>
            <div className="panel-title">Códigos de Convite</div>
            <div className="panel-sub">{loading ? "Carregando..." : `${stats.total} códigos gerados`}</div>
          </div>
          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            {stats.expired > 0 && (
              <button className="btn btn-secondary btn-sm" onClick={() => setCleanupOpen(true)}>
                <Icon name="trash-2" size={12} />Limpar expirados ({stats.expired})
              </button>
            )}
            {stats.active > 0 && (
              <button className="btn btn-sm" style={{ background: "var(--orange-tint)", color: "var(--orange)", border: "1.5px solid rgba(255,149,0,0.3)" }} onClick={() => setRevokeAllOpen(true)}>
                <Icon name="ban" size={12} />Revogar ativos ({stats.active})
              </button>
            )}
          </div>
        </div>

        {/* Filter tabs */}
        <div style={{ display: "flex", gap: 2, padding: "0 16px 8px", borderBottom: "1px solid var(--divider)" }}>
          {(["all", "active", "used", "revoked", "expired"] as const).map(s => {
            const sm = SM[s];
            const count = tabCounts[s];
            const active = filterStatus === s;
            return (
              <button key={s} onClick={() => setFilter(s)} style={{
                padding: "5px 12px", borderRadius: 7, border: "none",
                background: active ? (s === "all" ? "var(--surface-inset)" : sm.bg) : "transparent",
                color: active ? (s === "all" ? "var(--text2)" : sm.color) : "var(--text4)",
                fontWeight: active ? 700 : 500, fontSize: 12.5,
                cursor: "pointer", fontFamily: "var(--font)",
                display: "flex", alignItems: "center", gap: 5,
                transition: "all 0.15s",
              }}>
                {s === "all" ? "Todos" : sm.label}
                <span style={{
                  fontSize: 11, fontWeight: 700, minWidth: 18, textAlign: "center",
                  padding: "1px 5px", borderRadius: 10,
                  background: active ? (s === "all" ? "var(--divider)" : sm.color + "25") : "transparent",
                  color: active ? (s === "all" ? "var(--text3)" : sm.color) : "var(--text4)",
                }}>{count}</span>
              </button>
            );
          })}
        </div>

        {loading && (
          <div style={{ padding: "48px 20px", display: "flex", flexDirection: "column", alignItems: "center", gap: 12, color: "var(--text4)" }}>
            <div style={{ width: 28, height: 28, border: "2.5px solid var(--divider)", borderTopColor: "var(--blue)", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
            <span style={{ fontSize: 13 }}>Buscando convites...</span>
          </div>
        )}

        {!loading && visibleInvites.length === 0 && (
          <div style={{ padding: "48px 20px", textAlign: "center" }}>
            <div style={{ width: 48, height: 48, borderRadius: 14, background: "var(--surface-inset)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px", color: "var(--text4)" }}>
              <Icon name="ticket" size={22} sw={1.5} />
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, color: "var(--text3)" }}>Nenhum convite {filterStatus !== "all" ? `com status "${SM[filterStatus]?.label}"` : "encontrado"}</div>
            {filterStatus === "all" && <div style={{ fontSize: 12.5, color: "var(--text4)", marginTop: 6 }}>Clique em "Novo Convite" para gerar o primeiro código</div>}
          </div>
        )}

        {!loading && visibleInvites.map((inv, i) => {
          const sm = SM[inv.status] ?? SM.expired;
          const isActive = inv.status === "active";
          const tl = isActive ? timeLeft(inv.expiresAt) : null;
          const isExpiringSoon = isActive && tl && tl.endsWith("h") && parseInt(tl) <= 6;

          return (
            <div
              key={inv.code}
              style={{
                display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap",
                padding: "14px 20px",
                borderBottom: i < visibleInvites.length - 1 ? "1px solid var(--divider-subtle)" : "none",
                opacity: inv.status === "revoked" || inv.status === "expired" ? 0.6 : 1,
                transition: "background 0.15s",
              }}
            >
              {/* Code + copy */}
              <div style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 130 }}>
                <div style={{
                  fontFamily: "ui-monospace, 'SF Mono', monospace",
                  fontWeight: 800, fontSize: 16, letterSpacing: 2.5,
                  color: isActive ? "var(--text)" : "var(--text3)",
                }}>{inv.code}</div>
                <button
                  onClick={() => handleCopy(inv.code)}
                  title="Copiar código"
                  style={{
                    width: 26, height: 26, borderRadius: 7,
                    border: `1.5px solid ${copiedCode === inv.code ? "var(--green)" : "var(--input-border)"}`,
                    background: copiedCode === inv.code ? "var(--green-tint)" : "var(--input-bg)",
                    color: copiedCode === inv.code ? "var(--green)" : "var(--text4)",
                    cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                    transition: "all 0.2s var(--ease-spring)",
                    flexShrink: 0,
                  }}
                ><Icon name={copiedCode === inv.code ? "check" : "copy"} size={11} sw={2} /></button>
              </div>

              {/* Status badge */}
              <div style={{
                display: "flex", alignItems: "center", gap: 5,
                fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20,
                background: sm.bg, color: sm.color,
                border: `1px solid ${sm.color}30`, flexShrink: 0,
                textTransform: "uppercase", letterSpacing: "0.04em",
              }}>
                <Icon name={sm.icon} size={10} sw={2.5} />
                {sm.label}
              </div>

              {/* Time left chip */}
              {tl && (
                <div style={{
                  fontSize: 11.5, fontWeight: 700, padding: "3px 10px", borderRadius: 20,
                  background: isExpiringSoon ? "var(--red-tint)" : "var(--orange-tint)",
                  color: isExpiringSoon ? "var(--red)" : "var(--orange)",
                  border: `1px solid ${isExpiringSoon ? "var(--red)" : "var(--orange)"}25`,
                  display: "flex", alignItems: "center", gap: 4, flexShrink: 0,
                }}>
                  <Icon name="clock" size={10} sw={2.5} />{tl} restante{tl !== "1h" ? "s" : ""}
                </div>
              )}

              {/* Info */}
              <div style={{ flex: 1, minWidth: 120 }}>
                {inv.note && (
                  <div style={{ fontSize: 12.5, color: "var(--text2)", fontWeight: 500, marginBottom: 3 }}>{inv.note}</div>
                )}
                <div style={{ fontSize: 11.5, color: "var(--text4)", display: "flex", flexWrap: "wrap", gap: "2px 10px" }}>
                  {inv.usedBy && <span>Usado por <strong style={{ color: "var(--text3)" }}>{inv.usedBy.name}</strong></span>}
                  {inv.createdBy && <span>Criado por {inv.createdBy.name}</span>}
                  <span>{fmtDate(inv.createdAt)}</span>
                </div>
              </div>

              {/* Actions */}
              {isActive && (
                <div style={{ display: "flex", gap: 5, flexShrink: 0 }}>
                  <IconBtn icon="clock" title="Alterar expiração" color="var(--blue)" bg="var(--blue-tint)" border="rgba(0,113,227,0.3)"
                    onClick={() => { setEditExpiry(inv); setEditHours(24); }} />
                  <IconBtn icon="ban" title="Revogar código" color="var(--red)" bg="var(--red-tint)" border="rgba(255,59,48,0.3)"
                    onClick={() => setRevokeTarget(inv)} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}


// ─── PAGE: COMUNICADOS ────────────────────────────────────────────────────────
function PageAnnouncements({ announcements: _announcements }: { announcements: Announcement[] }) {
  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">Comunicados</span>
      </div>

      <div className="panel" style={{
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        padding: "64px 32px", textAlign: "center", gap: 0,
      }}>
        {/* Ícone animado */}
        <div style={{ position: "relative", marginBottom: 28 }}>
          <div style={{
            width: 72, height: 72, borderRadius: 20,
            background: "linear-gradient(135deg, var(--blue-tint), var(--purple-tint))",
            display: "flex", alignItems: "center", justifyContent: "center",
            border: "1.5px solid rgba(var(--blue-rgb, 0,113,227), 0.18)",
          }}>
            <Icon name="megaphone" size={30} sw={1.4} />
          </div>
          {/* Badge "em breve" */}
          <div style={{
            position: "absolute", top: -8, right: -10,
            background: "var(--orange)", color: "#fff",
            fontSize: 9.5, fontWeight: 700, letterSpacing: "0.06em",
            padding: "3px 7px", borderRadius: 20,
            textTransform: "uppercase",
            boxShadow: "0 2px 8px rgba(255,149,0,0.35)",
          }}>
            Em breve
          </div>
        </div>

        {/* Título */}
        <div style={{
          fontSize: 18, fontWeight: 700, color: "var(--text)",
          letterSpacing: "-0.03em", marginBottom: 10,
        }}>
          Comunicados em desenvolvimento
        </div>

        {/* Subtítulo */}
        <div style={{
          fontSize: 13.5, color: "var(--text3)", lineHeight: 1.7,
          maxWidth: 420, marginBottom: 28,
        }}>
          Esta seção ainda não possui funcionalidades ativas no momento.
          Em breve ela será desenvolvida para centralizar comunicados,
          avisos e anúncios importantes para toda a equipe.
        </div>

        {/* Linha de features planejadas */}
        <div style={{
          display: "flex", gap: 12, flexWrap: "wrap", justifyContent: "center",
        }}>
          {[
            { icon: "file-text", label: "Criação de comunicados" },
            { icon: "bell",      label: "Notificações automáticas" },
            { icon: "users",     label: "Segmentação por equipe" },
          ].map(f => (
            <div key={f.label} style={{
              display: "flex", alignItems: "center", gap: 7,
              background: "var(--surface-inset)", borderRadius: 10,
              padding: "8px 14px", fontSize: 12.5, color: "var(--text3)",
              border: "1px solid var(--divider-subtle)",
            }}>
              <Icon name={f.icon} size={13} sw={1.5} />
              {f.label}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}


// ─── MOTOR DE SOM (Web Audio API — sem arquivos, funciona compilado) ──────────
// Sons estilo Apple gerados por síntese: sem downloads, sem arquivos externos.
type SoundCategory = "messages" | "tasks" | "notifications" | "mentions" | "calendar" | "alerts";

const _audioCtxHolder: { ctx: AudioContext | null } = { ctx: null };
function getAudioCtx(): AudioContext {
  if (!_audioCtxHolder.ctx)
    _audioCtxHolder.ctx = new (window.AudioContext ?? (window as any).webkitAudioContext)();
  return _audioCtxHolder.ctx;
}

interface SoundDef {
  freq: number; freq2?: number; delay2?: number;
  freq3?: number; delay3?: number;
  type: OscillatorType; attack: number; release: number; dur: number; vol: number;
}
const SOUNDS: Record<SoundCategory, SoundDef> = {
  // Tink: Si5 (1568 Hz) — ping cristalino, estilo Apple "Tink"
  messages:      { freq: 1567.98,                              type: "sine", attack: 0.001, release: 0.14, dur: 0.24, vol: 0.26 },
  // Pop: Dó5 → Mi5 (dois toques suaves, estilo Apple)
  tasks:         { freq: 1046.50, freq2: 1318.51, delay2: 0.08, type: "sine", attack: 0.002, release: 0.18, dur: 0.30, vol: 0.23 },
  // Hero: Si4 → Ré#5 (ding maior para notificações)
  notifications: { freq:  987.77, freq2: 1244.51, delay2: 0.11, type: "sine", attack: 0.002, release: 0.28, dur: 0.42, vol: 0.24 },
  // Ping: Lá5 (1760 Hz) — tom agudo breve para menções
  mentions:      { freq: 1760.00,                              type: "sine", attack: 0.001, release: 0.10, dur: 0.18, vol: 0.22 },
  // Carrilhão: Dó5 → Mi5 → Sol5 arpegiado (3 notas, lembrete calendário)
  calendar:      { freq: 1046.50, freq2: 1318.51, delay2: 0.12, freq3: 1567.98, delay3: 0.24, type: "sine", attack: 0.003, release: 0.40, dur: 0.58, vol: 0.20 },
  // Boop-boop: Lá4 × 2 com pausa (440 Hz repetido, 2 toques de aviso)
  alerts:        { freq:  880.00, freq2: 880.00,  delay2: 0.22, type: "sine", attack: 0.002, release: 0.14, dur: 0.26, vol: 0.28 },
};

function _playTone(ctx: AudioContext, freq: number, type: OscillatorType, vol: number, attack: number, release: number, dur: number, startAt: number) {
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.linearRampToValueAtTime(vol, startAt + attack);
  gain.gain.setValueAtTime(vol, startAt + dur - release);
  // Exponential decay: soam mais naturais / "Apple-like"
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  osc.connect(gain);
  osc.start(startAt);
  osc.stop(startAt + dur + 0.05);
}

function playAppleSound(category: SoundCategory, soundMaster: boolean, sounds: Record<string, boolean>): void {
  if (!soundMaster || !sounds[category]) return;
  try {
    const ctx = getAudioCtx();
    if (ctx.state === "suspended") ctx.resume();
    const s = SOUNDS[category];
    const now = ctx.currentTime;
    _playTone(ctx, s.freq, s.type, s.vol, s.attack, s.release, s.dur, now);
    if (s.freq2) _playTone(ctx, s.freq2, s.type, s.vol * 0.80, s.attack, s.release, s.dur - (s.delay2 ?? 0), now + (s.delay2 ?? 0));
    if (s.freq3) _playTone(ctx, s.freq3, s.type, s.vol * 0.65, s.attack, s.release, s.dur - (s.delay3 ?? 0), now + (s.delay3 ?? 0));
  } catch { /* silencioso */ }
}

// ─── MINI SPINNER ─────────────────────────────────────────────────────────────
function Spinner({ sm }: { sm?: boolean }) {
  const s = sm ? 13 : 22;
  return <div style={{ width: s, height: s, border: `${sm ? 1.8 : 2.5}px solid var(--divider)`, borderTopColor: "var(--blue)", borderRadius: "50%", animation: "spin 0.7s linear infinite", flexShrink: 0 }} />;
}

// ─── SESSÕES MODAL (dados reais via API) ──────────────────────────────────────
function SessionsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [sessions,  setSessions]  = useState<import("./api").ApiSession[]>([]);
  const [loading,   setLoading]   = useState(false);
  const [error,     setError]     = useState("");
  const [revoking,  setRevoking]  = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true); setError("");
    authApi.getSessions()
      .then(d => setSessions(Array.isArray(d) ? d : []))
      .catch(() => setError("Não foi possível carregar as sessões."))
      .finally(() => setLoading(false));
  }, [open]);

  const fmt = (d: string) => {
    const s = (Date.now() - new Date(d).getTime()) / 1000;
    if (s < 90) return "agora";
    if (s < 3600) return `há ${Math.round(s / 60)}min`;
    if (s < 86400) return `há ${Math.round(s / 3600)}h`;
    return `há ${Math.round(s / 86400)} dias`;
  };

  const revokeOne = async (id: string) => {
    setRevoking(id);
    try { await authApi.revokeSession(id); setSessions(p => p.filter(s => s.id !== id)); }
    catch { setError("Erro ao encerrar a sessão."); }
    finally { setRevoking(null); }
  };

  const revokeAll = async () => {
    setRevoking("all");
    try { await authApi.revokeAllSessions(); setSessions(p => p.filter(s => s.current)); }
    catch { setError("Erro ao encerrar as sessões."); }
    finally { setRevoking(null); }
  };

  const isPhone = (s: import("./api").ApiSession) =>
    /(iphone|android|mobile)/i.test(s.os ?? s.userAgent ?? "");

  return (
    <Modal open={open} onClose={onClose} title="Sessões ativas" maxWidth={500}>
      {/* cabeçalho colorido */}
      <div className="smodal-hero" style={{ background: "linear-gradient(135deg, rgba(10,132,255,0.08) 0%, rgba(10,132,255,0.03) 100%)" }}>
        <div className="smodal-hero-icon" style={{ background: "var(--blue-tint)", color: "var(--blue)" }}>
          <Icon name="key" size={18} sw={1.5} />
        </div>
        <div>
          <div className="smodal-hero-title">Gerenciamento de sessões</div>
          <div className="smodal-hero-sub">Encerre sessões não reconhecidas imediatamente.</div>
        </div>
      </div>

      <div className="modal-body" style={{ padding: "0" }}>
        {loading && <div style={{ display: "flex", justifyContent: "center", padding: "32px 0" }}><Spinner /></div>}
        {error && !loading && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 20px", color: "var(--red)", fontSize: 13 }}>
            <Icon name="alert-circle" size={14} sw={1.5} />{error}
          </div>
        )}
        {!loading && sessions.map(s => (
          <div key={s.id} className="session-row">
            <div className={`session-icon${s.current ? " current" : ""}`}>
              <Icon name={isPhone(s) ? "smartphone" : "monitor"} size={17} sw={1.5} />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)", display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                {s.browser ?? "Navegador"} · {s.os ?? "Desconhecido"}
                {s.current && <span className="sess-badge-current">Esta sessão</span>}
              </div>
              <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 3, display: "flex", gap: 8, flexWrap: "wrap" }}>
                {s.ip && <span style={{ fontFamily: "monospace" }}>{s.ip}</span>}
                {s.location && <span>· {s.location}</span>}
                <span>· {fmt(s.lastUsed ?? s.createdAt)}</span>
              </div>
            </div>
            {!s.current && (
              <button className="btn btn-sm" style={{ background: "var(--red-tint)", color: "var(--red)", border: "1px solid rgba(255,59,48,0.2)", borderRadius: 8, flexShrink: 0 }}
                disabled={revoking !== null} onClick={() => revokeOne(s.id)}>
                {revoking === s.id ? <Spinner sm /> : "Encerrar"}
              </button>
            )}
          </div>
        ))}
        {!loading && sessions.length === 0 && !error && (
          <div style={{ textAlign: "center", padding: "28px 0", fontSize: 13, color: "var(--text4)" }}>Nenhuma sessão encontrada.</div>
        )}
      </div>
      <div className="modal-foot">
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Fechar</button>
        <button className="btn btn-sm"
          style={{ background: "var(--red)", color: "#fff", border: "none" }}
          disabled={revoking !== null || sessions.filter(s => !s.current).length === 0}
          onClick={revokeAll}>
          {revoking === "all" ? <><Spinner sm />Encerrando…</> : "Encerrar todas"}
        </button>
      </div>
    </Modal>
  );
}

// ─── IPS CONFIÁVEIS MODAL ─────────────────────────────────────────────────────
function TrustedIPsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [ips, setIps]         = useState(["192.168.1.1", "10.0.0.5"]);
  const [input, setInput]     = useState("");
  const [err, setErr]         = useState("");
  const [copied, setCopied]   = useState<string | null>(null);

  const detectType = (ip: string): string => {
    const hasCidr = ip.includes("/");
    const isV6    = ip.includes(":");
    if (hasCidr) return isV6 ? "IPv6 CIDR" : "IPv4 CIDR";
    return isV6 ? "IPv6" : "IPv4";
  };

  const copyIp = (ip: string) => {
    navigator.clipboard.writeText(ip).then(() => {
      setCopied(ip);
      setTimeout(() => setCopied(null), 1800);
    }).catch(() => {});
  };

  const addIp = () => {
    const v = input.trim();
    if (!v) return;
    const ipRe = /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$|^([0-9a-f:]+)(\/\d{1,3})?$/i;
    if (!ipRe.test(v)) { setErr("Formato inválido. Ex: 192.168.1.0/24 ou 2001:db8::1"); return; }
    if (ips.includes(v)) { setErr("Este IP já está na lista."); return; }
    setIps(p => [...p, v]);
    setInput("");
    setErr("");
  };

  const subtitle = ips.length === 0
    ? "Nenhum IP na lista de confiança"
    : `${ips.length} IP${ips.length > 1 ? "s" : ""} na lista de confiança`;

  return (
    <Modal open={open} onClose={onClose} title="IPs confiáveis" maxWidth={500}>
      {/* Hero */}
      <div className="smodal-hero" style={{ background: "linear-gradient(135deg, rgba(10,132,255,0.09) 0%, rgba(10,132,255,0.03) 100%)" }}>
        <div className="smodal-hero-icon" style={{ background: "var(--blue-tint)", color: "var(--blue)" }}>
          <Icon name="shield" size={20} sw={1.5} />
        </div>
        <div>
          <div className="smodal-hero-title">Controle de acesso por IP</div>
          <div className="smodal-hero-sub">{subtitle}</div>
        </div>
      </div>

      <div className="modal-body">
        {/* Input row */}
        <div className="tip-add-row">
          <div className="tip-input-wrap">
            <span className="tip-input-icon"><Icon name="globe" size={13} sw={1.5} /></span>
            <input
              className="tip-input"
              placeholder="192.168.1.0/24 ou 2001:db8::1"
              value={input}
              onChange={e => { setInput(e.target.value); setErr(""); }}
              onKeyDown={e => e.key === "Enter" && addIp()}
            />
          </div>
          <button className="btn btn-sm tip-add-btn" onClick={addIp}>
            <Icon name="plus" size={13} />Adicionar
          </button>
        </div>

        {/* Error */}
        {err && (
          <div className="tip-err">
            <Icon name="alert-circle" size={12} />{err}
          </div>
        )}

        {/* List */}
        <div className="tip-list">
          {ips.length === 0 ? (
            <div className="tip-empty">
              <Icon name="shield-off" size={28} sw={1} />
              <div>Nenhum IP adicionado</div>
              <div style={{ fontSize: 12 }}>IPs nesta lista pulam a verificação adicional</div>
            </div>
          ) : (
            ips.map(ip => (
              <div key={ip} className="tip-row">
                <div className="tip-row-icon">
                  <Icon name="globe" size={13} sw={1.5} />
                </div>
                <span className="tip-row-ip">{ip}</span>
                <span className="tip-type-badge">{detectType(ip)}</span>
                <button
                  className="tip-action"
                  title="Copiar IP"
                  onClick={() => copyIp(ip)}
                >
                  {copied === ip
                    ? <Icon name="check" size={12} sw={2.5} />
                    : <Icon name="copy" size={12} sw={1.5} />}
                </button>
                <button
                  className="tip-action tip-action-del"
                  title="Remover"
                  onClick={() => setIps(p => p.filter(x => x !== ip))}
                >
                  <Icon name="trash-2" size={12} sw={1.5} />
                </button>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="modal-foot">
        <span style={{ fontSize: 11.5, color: "var(--text4)", flex: 1 }}>
          Alterações salvas localmente
        </span>
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancelar</button>
        <button className="btn btn-sm" style={{ background: "var(--blue)", color: "#fff", border: "none" }} onClick={onClose}>Salvar</button>
      </div>
    </Modal>
  );
}

// ─── NOTAS DE RH MODAL ────────────────────────────────────────────────────────
function HRNotesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const notes = [
    { id: "1", author: "Ana Lima",       initials: "AL", grad: "linear-gradient(135deg,#af52de,#7d2fad)", date: "15 Jan 2026", text: "Desempenho acima da média no Q4. Candidato a promoção no próximo ciclo." },
    { id: "2", author: "Carlos Mota",    initials: "CM", grad: "linear-gradient(135deg,#0071e3,#0055a5)", date: "02 Fev 2026", text: "Boa comunicação com a equipe. Participação ativa nas sessões de feedback." },
    { id: "3", author: "Fernanda Silva", initials: "FS", grad: "linear-gradient(135deg,#ff9500,#cc7800)", date: "20 Fev 2026", text: "Revisão salarial agendada para março. Documentação em andamento pelo RH." },
  ];
  return (
    <Modal open={open} onClose={onClose} title="Notas de RH" maxWidth={520}>
      <div className="smodal-hero" style={{ background: "linear-gradient(135deg, rgba(175,82,222,0.09) 0%, rgba(175,82,222,0.03) 100%)" }}>
        <div className="smodal-hero-icon" style={{ background: "var(--purple-tint)", color: "var(--purple)" }}>
          <Icon name="lock" size={17} sw={1.5} />
        </div>
        <div>
          <div className="smodal-hero-title">Registros confidenciais</div>
          <div className="smodal-hero-sub">Visível apenas para RH e Administradores.</div>
        </div>
      </div>
      <div className="modal-body" style={{ padding: "0" }}>
        {notes.map((n, i) => (
          <div key={n.id} style={{ padding: "16px 22px", borderTop: i === 0 ? "none" : "1px solid var(--divider-subtle)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <div style={{ width: 30, height: 30, borderRadius: "50%", background: n.grad, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#fff", flexShrink: 0 }}>{n.initials}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{n.author}</div>
                <div style={{ fontSize: 11, color: "var(--text4)" }}>{n.date}</div>
              </div>
            </div>
            <p style={{ fontSize: 13.5, color: "var(--text2)", lineHeight: 1.65, margin: 0 }}>{n.text}</p>
          </div>
        ))}
      </div>
      <div className="modal-foot">
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Fechar</button>
      </div>
    </Modal>
  );
}

// ─── PAGE: FEEDBACK & BUGS ────────────────────────────────────────────────────
function PageFeedback({ isOwner, currentUserId }: { isOwner: boolean; currentUserId: string }) {
  type FTab = "bugs" | "suggestions";
  const [tab, setTab]             = useState<FTab>("bugs");
  const [items, setItems]         = useState<Feedback[]>([]);
  const [loading, setLoading]     = useState(true);
  const [formOpen, setFormOpen]   = useState(false);
  const [mgmtOpen, setMgmtOpen]   = useState(false);
  const [deleting, setDeleting]   = useState<string | null>(null);
  const [statusTarget, setStatusTarget] = useState<Feedback | null>(null);

  // form state
  const [fTitle, setFTitle]       = useState("");
  const [fDesc, setFDesc]         = useState("");
  const [fType, setFType]         = useState<"bug_report" | "suggestion">("bug_report");
  const [fPrio, setFPrio]         = useState<"low" | "medium" | "high" | "critical">("medium");
  const [fSaving, setFSaving]     = useState(false);
  const [fError, setFError]       = useState("");

  // access management state
  const [accessUsers, setAccessUsers]   = useState<FeedbackAccessUser[]>([]);
  const [mgmtLoading, setMgmtLoading]   = useState(false);
  const [mgmtSaving, setMgmtSaving]     = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    feedbackApi.list()
      .then(data => setItems(data ?? []))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const loadMgmt = async () => {
    setMgmtLoading(true);
    try { setAccessUsers(await feedbackApi.getUsers() ?? []); }
    catch { setAccessUsers([]); }
    finally { setMgmtLoading(false); }
  };

  const openMgmt = () => { setMgmtOpen(true); loadMgmt(); };

  const handleToggleAccess = async (u: FeedbackAccessUser) => {
    setMgmtSaving(u.id);
    try {
      if (u.hasAccess) {
        await feedbackApi.revokeAccess(u.id);
        setAccessUsers(p => p.map(x => x.id === u.id ? { ...x, hasAccess: false } : x));
      } else {
        await feedbackApi.grantAccess(u.id);
        setAccessUsers(p => p.map(x => x.id === u.id ? { ...x, hasAccess: true } : x));
      }
    } catch { /* ignore */ }
    finally { setMgmtSaving(null); }
  };

  const handleSubmit = async () => {
    if (!fTitle.trim() || !fDesc.trim()) { setFError("Preencha todos os campos."); return; }
    if (fTitle.trim().length < 3) { setFError("Título muito curto (mín. 3 caracteres)."); return; }
    if (fDesc.trim().length < 10) { setFError("Descrição muito curta (mín. 10 caracteres)."); return; }
    setFSaving(true); setFError("");
    try {
      const created = await feedbackApi.create({ title: fTitle.trim(), description: fDesc.trim(), type: fType, priority: fPrio } as CreateFeedbackDto);
      if (created) setItems(p => [created, ...p]);
      setFormOpen(false); setFTitle(""); setFDesc(""); setFType("bug_report"); setFPrio("medium");
    } catch { setFError("Erro ao enviar. Tente novamente."); }
    finally { setFSaving(false); }
  };

  const handleUpdateStatus = async (fb: Feedback, status: FeedbackStatus) => {
    try {
      const updated = await feedbackApi.updateStatus(fb.id, status);
      if (updated) setItems(p => p.map(x => x.id === fb.id ? updated : x));
      setStatusTarget(null);
    } catch { /* ignore */ }
  };

  const handleDelete = async (id: string) => {
    setDeleting(id);
    try {
      await feedbackApi.delete(id);
      setItems(p => p.filter(x => x.id !== id));
    } catch { /* ignore */ }
    finally { setDeleting(null); }
  };

  const filtered = items.filter(i => tab === "bugs" ? i.type === "bug_report" : i.type === "suggestion");

  const STATUS_LABELS: Record<string, { label: string; bg: string; color: string }> = {
    open:        { label: "Aberto",       bg: "var(--blue-tint)",   color: "var(--blue)" },
    in_progress: { label: "Em análise",   bg: "var(--orange-tint)", color: "var(--orange)" },
    resolved:    { label: "Resolvido",    bg: "var(--green-tint)",  color: "var(--green)" },
    closed:      { label: "Fechado",      bg: "var(--glass-bg)",    color: "var(--text3)" },
  };
  const PRIO_LABELS: Record<string, { label: string; color: string; bg: string }> = {
    low:      { label: "Baixa",    color: "var(--text3)",   bg: "var(--glass-bg)" },
    medium:   { label: "Média",    color: "var(--blue)",    bg: "var(--blue-tint)" },
    high:     { label: "Alta",     color: "var(--orange)",  bg: "var(--orange-tint)" },
    critical: { label: "Crítica",  color: "var(--red)",     bg: "var(--red-tint)" },
  };

  const timeAgo = (iso: string) => {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 1) return "agora mesmo";
    if (m < 60) return `${m}m atrás`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h atrás`;
    return `${Math.floor(h / 24)}d atrás`;
  };

  const bugCount  = items.filter(i => i.type === "bug_report").length;
  const sugCount  = items.filter(i => i.type === "suggestion").length;

  return (
    <div className="fb-page">

      {/* ── Toolbar ────────────────────────────────────────────────────────── */}
      <div className="fb-toolbar">
        <div className="fb-seg">
          <button className={`fb-seg-btn${tab === "bugs" ? " active" : ""}`} onClick={() => setTab("bugs")}>
            <Icon name="bug" size={13} sw={1.5} />
            <span>Bugs</span>
            {bugCount > 0 && <span className="fb-seg-count">{bugCount}</span>}
          </button>
          <button className={`fb-seg-btn${tab === "suggestions" ? " active" : ""}`} onClick={() => setTab("suggestions")}>
            <Icon name="lightbulb" size={13} sw={1.5} />
            <span>Sugestões</span>
            {sugCount > 0 && <span className="fb-seg-count">{sugCount}</span>}
          </button>
        </div>
        <div className="fb-toolbar-right">
          {isOwner && (
            <button className="btn btn-secondary btn-sm" onClick={openMgmt}>
              <Icon name="shield" size={13} sw={1.5} />Gerenciar acesso
            </button>
          )}
          <button className="btn btn-primary btn-sm" onClick={() => setFormOpen(true)}>
            <Icon name="plus" size={13} sw={2} />
            {tab === "bugs" ? "Reportar bug" : "Nova sugestão"}
          </button>
        </div>
      </div>

      {/* ── List ───────────────────────────────────────────────────────────── */}
      {loading ? (
        <div className="fb-empty">
          <div className="fb-empty-spinner" />
          <p>Carregando...</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="fb-empty">
          <div className="fb-empty-icon">
            <Icon name={tab === "bugs" ? "bug" : "lightbulb"} size={22} sw={1.5} />
          </div>
          <p className="fb-empty-title">Nenhum {tab === "bugs" ? "bug reportado" : "sugestão enviada"}</p>
          <p className="fb-empty-sub">Seja o primeiro a {tab === "bugs" ? "reportar um problema" : "sugerir uma melhoria"}.</p>
          <button className="btn btn-primary btn-sm" style={{ marginTop: 4 }} onClick={() => setFormOpen(true)}>
            <Icon name="plus" size={13} />
            {tab === "bugs" ? "Reportar bug" : "Fazer sugestão"}
          </button>
        </div>
      ) : (
        <div className="fb-list">
          {filtered.map((fb, idx) => {
            const st    = STATUS_LABELS[fb.status] ?? STATUS_LABELS.open;
            const pr    = PRIO_LABELS[fb.priority]  ?? PRIO_LABELS.medium;
            const canDel = isOwner || (fb.author.id === currentUserId && fb.status === "open");
            return (
              <div key={fb.id} className={`fb-card fb-card--${fb.status}`} style={{ animationDelay: `${idx * 0.04}s` }}>
                {/* status bar on left */}
                <div className="fb-card-bar" style={{ background: st.color }} />
                <div className="fb-card-inner">
                  {/* top row */}
                  <div className="fb-card-top">
                    <span className="fb-status-pill" style={{ background: st.bg, color: st.color }}>{st.label}</span>
                    <span className="fb-prio-pill" style={{ background: pr.bg, color: pr.color }}>
                      <span className="fb-prio-dot" style={{ background: pr.color }} />
                      {pr.label}
                    </span>
                    <span className="fb-card-time">{timeAgo(fb.createdAt)}</span>
                  </div>
                  {/* title */}
                  <div className="fb-card-title">{fb.title}</div>
                  {/* description */}
                  <div className="fb-card-desc">{fb.description}</div>
                  {/* footer */}
                  <div className="fb-card-foot">
                    <div className="fb-card-author-row">
                      <div className="fb-av" style={{ background: fb.author.avatarGradient }}>{fb.author.initials}</div>
                      <span className="fb-card-author">{fb.author.name}</span>
                    </div>
                    <div className="fb-card-actions">
                      {isOwner && (
                        <button className="fb-icon-btn" title="Atualizar status" onClick={() => setStatusTarget(fb)}>
                          <Icon name="refresh-cw" size={13} sw={1.5} />
                        </button>
                      )}
                      {canDel && (
                        <button className="fb-icon-btn fb-icon-btn--danger" title="Remover" onClick={() => handleDelete(fb.id)} disabled={deleting === fb.id}>
                          <Icon name="trash-2" size={13} sw={1.5} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ── Modal: Novo Feedback ─────────────────────────────────────────── */}
      {formOpen && (
        <div className="modal-backdrop" onClick={() => !fSaving && setFormOpen(false)}>
          <div className="modal fb-modal" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="modal-title">{fType === "bug_report" ? "Reportar Bug" : "Fazer Sugestão"}</div>
                <div className="modal-sub">Preencha os detalhes abaixo</div>
              </div>
              <button className="modal-close" onClick={() => !fSaving && setFormOpen(false)}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              {/* tipo */}
              <div className="mf-field">
                <label className="mf-label">Tipo</label>
                <div className="fb-type-seg">
                  <button className={`fb-type-btn${fType === "bug_report" ? " active bug" : ""}`} onClick={() => setFType("bug_report")}>
                    <Icon name="bug" size={14} sw={1.5} />Bug
                  </button>
                  <button className={`fb-type-btn${fType === "suggestion" ? " active sug" : ""}`} onClick={() => setFType("suggestion")}>
                    <Icon name="lightbulb" size={14} sw={1.5} />Sugestão
                  </button>
                </div>
              </div>
              {/* título */}
              <div className="mf-field">
                <label className="mf-label">Título <span className="mf-required">*</span></label>
                <input className="mf-input" placeholder={fType === "bug_report" ? "Ex: Botão de salvar não funciona na tela de tarefas" : "Ex: Adicionar filtro por data no calendário"} value={fTitle} onChange={e => setFTitle(e.target.value)} maxLength={300} />
              </div>
              {/* prioridade */}
              <div className="mf-field">
                <label className="mf-label">Prioridade</label>
                <div className="fb-prio-seg">
                  {(["low","medium","high","critical"] as const).map(p => (
                    <button key={p} className={`fb-prio-btn${fPrio === p ? " active" : ""}`} data-prio={p} onClick={() => setFPrio(p)}>
                      <span className="fb-prio-dot" style={{ background: PRIO_LABELS[p].color }} />
                      {PRIO_LABELS[p].label}
                    </button>
                  ))}
                </div>
              </div>
              {/* descrição */}
              <div className="mf-field">
                <label className="mf-label">Descrição <span className="mf-required">*</span></label>
                <textarea className="mf-input mf-textarea" placeholder={fType === "bug_report" ? "Descreva o bug: o que aconteceu, como reproduzir, qual era o comportamento esperado..." : "Descreva sua sugestão: qual problema resolve, como deveria funcionar..."} value={fDesc} onChange={e => setFDesc(e.target.value)} rows={5} maxLength={5000} />
                <div className="mf-counter">{fDesc.length} / 5000</div>
              </div>
              {fError && (
                <div className="fb-form-error">
                  <Icon name="alert-circle" size={14} sw={2} />{fError}
                </div>
              )}
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary btn-sm" onClick={() => !fSaving && setFormOpen(false)} disabled={fSaving}>Cancelar</button>
              <button className="btn btn-primary btn-sm" onClick={handleSubmit} disabled={fSaving}>
                {fSaving ? "Enviando..." : "Enviar"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Atualizar Status ──────────────────────────────────────── */}
      {statusTarget && (
        <div className="modal-backdrop" onClick={() => setStatusTarget(null)}>
          <div className="modal fb-modal-sm" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="modal-title">Atualizar Status</div>
                <div className="modal-sub fb-status-sub">{statusTarget.title}</div>
              </div>
              <button className="modal-close" onClick={() => setStatusTarget(null)}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body" style={{ paddingTop: 8 }}>
              <div className="fb-status-list">
                {(["open","in_progress","resolved","closed"] as FeedbackStatus[]).map(s => {
                  const st = STATUS_LABELS[s];
                  const isCurrent = statusTarget.status === s;
                  return (
                    <button key={s} className={`fb-status-opt${isCurrent ? " current" : ""}`} onClick={() => handleUpdateStatus(statusTarget, s)}>
                      <div className="fb-status-opt-left">
                        <span className="fb-status-dot" style={{ background: st.color }} />
                        <span className="fb-status-opt-label" style={{ color: st.color }}>{st.label}</span>
                      </div>
                      {isCurrent && <Icon name="check" size={14} sw={2} />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Gerenciar Acesso (owner) ── */}
      {mgmtOpen && (
        <div className="modal-backdrop" onClick={() => setMgmtOpen(false)}>
          <div className="modal fb-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <div className="modal-title">Gerenciar Acesso</div>
                <div className="modal-sub">Selecione quem pode ver e usar o módulo de Feedback & Bugs</div>
              </div>
              <button className="modal-close" onClick={() => setMgmtOpen(false)}><Icon name="x" size={16} /></button>
            </div>
            <div className="modal-body">
              {mgmtLoading ? (
                <div className="fb-empty"><div className="fb-empty-icon"><Icon name="loader" size={20} /></div><p>Carregando usuários...</p></div>
              ) : (
                <div className="fb-mgmt-list">
                  {accessUsers.map(u => (
                    <div key={u.id} className="fb-mgmt-row">
                      <div className="fb-card-av" style={{ background: u.avatarGradient }}>{u.initials}</div>
                      <div style={{ flex: 1 }}>
                        <div className="fb-mgmt-name">{u.name}</div>
                        <div className="fb-mgmt-email">{u.email}</div>
                      </div>
                      <div className="fb-mgmt-role">{u.roleName}</div>
                      <button
                        className={`fb-access-btn${u.hasAccess ? " has-access" : ""}`}
                        onClick={() => handleToggleAccess(u)}
                        disabled={mgmtSaving === u.id}
                      >
                        {mgmtSaving === u.id ? <Icon name="loader" size={13} /> : u.hasAccess ? <><Icon name="user-check" size={13} />Com acesso</> : <><Icon name="user-plus" size={13} />Dar acesso</>}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="modal-foot">
              <button className="btn btn-secondary btn-sm" onClick={() => setMgmtOpen(false)}>Fechar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── PAGE: PREFERÊNCIAS ───────────────────────────────────────────────────────
function PageSettings({ user, dark, onToggleDark, onLogout, onDeleteAccount, onUpdateUser, roleName, onUserUpdate, onNav, avatarPhoto, onAvatarChange, updaterState, onCheckUpdates, onInstallUpdate }: {
  user: User; dark: boolean; onToggleDark: () => void;
  onLogout: () => void; onDeleteAccount: () => void; onUpdateUser: (name: string, dept: string) => void;
  roleName: RoleName; onUserUpdate: (updates: Partial<User>) => void;
  onNav: (p: Page) => void;
  avatarPhoto?: string | null; onAvatarChange: (url: string | null) => void;
  updaterState?: UpdaterState;
  onCheckUpdates?: () => Promise<void>;
  onInstallUpdate?: () => Promise<void>;
}) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("conta");

  // ── Preferências — carregadas do backend, salvas automaticamente ────────────
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [notifPush,  setNotifPush]  = useState(true);
  const [notifEmail, setNotifEmail] = useState(true);
  const [notifTasks, setNotifTasks] = useState(true);
  const [notifTeam,  setNotifTeam]  = useState(false);
  const [soundMaster, setSoundMaster] = useState(false);
  const [sounds,      setSounds]      = useState({
    messages:      true,
    tasks:         true,
    notifications: true,
    mentions:      true,
    calendar:      false,
    alerts:        true,
  });
  const [compact,    setCompact]    = useState(false);
  const [lang,       setLang]       = useState("pt-BR");
  const [dataShare,    setDataShare]    = useState(false);
  const [analytics,    setAnalytics]    = useState(true);
  const [loginAlerts,  setLoginAlerts]  = useState(true);
  const [integrations, setIntegrations] = useState({ slack: true, github: true, googleWorkspace: false, jira: false });
  const [appTheme,     setAppTheme]     = useState<AppTheme>("light");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => { onAvatarChange(ev.target?.result as string); };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // ── Custom background ─────────────────────────────────────────────────────
  const CUSTOM_BG_KEY = "inserth:customBg";
  const [customBg, setCustomBg] = useState<string | null>(
    () => localStorage.getItem(CUSTOM_BG_KEY)
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ── Theme picker "show more" ───────────────────────────────────────────────
  const [showAllThemes, setShowAllThemes] = useState(false);

  // ── Custom theme editor ────────────────────────────────────────────────────
  const CUSTOM_THEME_KEY = "inserth:customTheme";
  interface CustomThemeColors { bodyBg: string; glassBg: string; glassBgHeavy: string; text: string; text2: string; text3: string; blue: string; green: string; orange: string; red: string; purple: string; border: string; }
  const DEFAULT_CUSTOM_COLORS: CustomThemeColors = { bodyBg: "#0f0f1a", glassBg: "rgba(20,20,35,0.7)", glassBgHeavy: "rgba(10,10,22,0.9)", text: "#e8eeff", text2: "#b8c8f0", text3: "#7080a8", blue: "#7aa2f7", green: "#9ece6a", orange: "#e0af68", red: "#f7768e", purple: "#bb9af7", border: "rgba(100,120,200,0.18)" };
  const [customColors, setCustomColors] = useState<CustomThemeColors>(() => {
    try { const s = localStorage.getItem(CUSTOM_THEME_KEY); return s ? JSON.parse(s) : DEFAULT_CUSTOM_COLORS; } catch { return DEFAULT_CUSTOM_COLORS; }
  });
  const [customThemeOpen, setCustomThemeOpen] = useState(false);
  const [customThemeDraft, setCustomThemeDraft] = useState<CustomThemeColors>(customColors);

  const applyCustomTheme = (c: CustomThemeColors) => {
    const r = document.documentElement;
    r.style.setProperty("--custom-body-bg", c.bodyBg);
    r.style.setProperty("--custom-glass-bg", c.glassBg);
    r.style.setProperty("--custom-glass-bg-heavy", c.glassBgHeavy);
    r.style.setProperty("--custom-text", c.text);
    r.style.setProperty("--custom-text2", c.text2);
    r.style.setProperty("--custom-text3", c.text3);
    r.style.setProperty("--custom-blue", c.blue);
    r.style.setProperty("--custom-green", c.green);
    r.style.setProperty("--custom-orange", c.orange);
    r.style.setProperty("--custom-red", c.red);
    r.style.setProperty("--custom-purple", c.purple);
    r.style.setProperty("--custom-border", c.border);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- TODO(#43): dívida de lint da noite, revisar junto com a tipagem
  useEffect(() => { if (appTheme === "custom") applyCustomTheme(customColors); }, [appTheme, customColors]);

  const applyCustomBg = (url: string | null) => {
    document.documentElement.style.setProperty(
      "--custom-bg-url",
      url ? `url("${url}")` : "none"
    );
  };

  useEffect(() => { applyCustomBg(customBg); }, [customBg]);

  const handleBgFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = ev.target?.result as string;
      localStorage.setItem(CUSTOM_BG_KEY, dataUrl);
      setCustomBg(dataUrl);
      applyCustomBg(dataUrl);
    };
    reader.readAsDataURL(file);
    // Reset so the same file can be re-picked
    e.target.value = "";
  };

  const clearCustomBg = () => {
    localStorage.removeItem(CUSTOM_BG_KEY);
    setCustomBg(null);
    applyCustomBg(null);
  };

  // Carrega preferências da API na montagem
  useEffect(() => {
    preferencesApi.get()
      .then(res => {
        const p: UserPreferences = res?.preferences ?? {};
        if (p.notifPush  !== undefined) setNotifPush(!!p.notifPush);
        if (p.notifEmail !== undefined) setNotifEmail(!!p.notifEmail);
        if (p.notifTasks !== undefined) setNotifTasks(!!p.notifTasks);
        if (p.notifTeam  !== undefined) setNotifTeam(!!p.notifTeam);
        if (p.soundMaster !== undefined) setSoundMaster(!!p.soundMaster);
        if (p.sounds      !== undefined) setSounds(s => ({ ...s, ...(p.sounds as object) }));
        if (p.compact    !== undefined) {
          setCompact(!!p.compact);
          // Aplica imediatamente sem esperar re-render para evitar flash
          document.documentElement.setAttribute('data-compact', p.compact ? 'true' : 'false');
        }
        if (p.lang       !== undefined) setLang(String(p.lang));
        if (p.dataShare    !== undefined) setDataShare(!!p.dataShare);
        if (p.analytics    !== undefined) setAnalytics(!!p.analytics);
        if (p.loginAlerts  !== undefined) setLoginAlerts(!!p.loginAlerts);
        // Tema avançado — sobrescreve o toggle simples dark/light
        if (p.theme !== undefined) {
          const t = p.theme as AppTheme;
          setAppTheme(t);
          applyTheme(t);
        } else if (p.dark !== undefined && !!p.dark !== dark) {
          onToggleDark();
        }
        setPrefsLoaded(true);
      })
      .catch(() => setPrefsLoaded(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Aplica/remove atributo data-compact no <html> sempre que a preferência muda
  useEffect(() => {
    document.documentElement.setAttribute('data-compact', compact ? 'true' : 'false');
  }, [compact]);

  // ── Autostart com o sistema operacional ───────────────────────────────────
  const [autostartOn, setAutostartOn] = useState(false);
  useEffect(() => {
    autostartIsEnabled().then(setAutostartOn).catch(() => {});
  }, []);
  const toggleAutostart = async () => {
    try {
      if (autostartOn) await autostartDisable();
      else await autostartEnable();
      setAutostartOn(v => !v);
    } catch (e) { console.error("[Autostart]", e); }
  };

  // ── Aplicar tema no <html> ─────────────────────────────────────────────────
  const applyTheme = useCallback((t: AppTheme) => {
    const html = document.documentElement;
    if (t === "system") {
      const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      html.setAttribute("data-theme", prefersDark ? "dark" : "");
      html.setAttribute("data-mb-tema", prefersDark ? "escuro" : "");
    } else {
      html.setAttribute("data-theme", t === "light" ? "" : t);
      // O ui-kit tem o próprio par de tokens: sem esta linha, as telas refeitas
      // ficam com cartão claro dentro de um tema escuro.
      html.setAttribute("data-mb-tema", TEMAS_ESCUROS.includes(t) ? "escuro" : "");
    }
  }, []);

  useEffect(() => { applyTheme(appTheme); }, [appTheme, applyTheme]);

  // Helper: debounce de 600ms para salvar no backend
  const savePrefs = useCallback((patch: Partial<UserPreferences>) => {
    if (!prefsLoaded) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      preferencesApi.update(patch).catch(() => {});
    }, 600);
  }, [prefsLoaded]);

  const [editOpen, setEditOpen]               = useState(false);
  const [securityOpen, setSecurityOpen]       = useState(false);
  const [intOpen, setIntOpen]                 = useState(false);
  const [sessionsOpen, setSessionsOpen]       = useState(false);
  const [trustedIPsOpen, setTrustedIPsOpen]   = useState(false);
  const [hrNotesOpen, setHrNotesOpen]         = useState(false);
  const [logoutConfirm, setLogoutConfirm]     = useState(false);
  const [deleteConfirm, setDeleteConfirm]     = useState(false);

  // Exportar dados do usuário como JSON completo
  const [exporting, setExporting] = useState(false);
  const handleExportData = async () => {
    setExporting(true);
    try {
      // Coleta dados de diversas fontes
      const me = await authApi.me().catch(() => null);
      const sessions = await authApi.getSessions().catch(() => []);
      const data = {
        exportedAt:  new Date().toISOString(),
        profile: {
          id:       user.id,
          name:     me?.name     ?? user.name,
          email:    me?.email    ?? user.email ?? "",
          dept:     me?.dept     ?? user.dept,
          roleName: roleName,
          createdAt: me?.createdAt ?? null,
          lastLoginAt: me?.lastLoginAt ?? null,
          twoFactorEnabled: me?.twoFactorEnabled ?? user.twoFactorEnabled,
        },
        sessions: (sessions as ApiSession[]).map(s => ({ id: s.id, browser: s.browser, os: s.os, ip: s.ip, location: s.location, lastUsed: s.lastUsed, current: s.current })),
        preferences: { lang, compact, soundMaster, sounds, notifPush, notifEmail, notifTasks, notifTeam, loginAlerts, dataShare, analytics },
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = `inserth-dados-${user.name.replace(/\s+/g, "-").toLowerCase()}-${new Date().toISOString().split("T")[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const tabs: { id: SettingsTab; label: string; icon: string }[] = [
    { id: "conta",        label: "Conta",        icon: "user"     },
    { id: "seguranca",    label: "Segurança",     icon: "lock"     },
    { id: "notificacoes", label: "Notificações",  icon: "bell"     },
    { id: "aparencia",    label: "Aparência",     icon: "palette"  },
    { id: "privacidade",  label: "Privacidade",   icon: "shield"   },
    { id: "integracoes",  label: "Integrações",   icon: "link"     },
  ];

  const SRow = ({ icon, iconBg, iconColor, title, sub, right, onClick }: any) => (
    <div className={`settings-row${onClick ? " clickable" : ""}`} onClick={onClick}>
      <div className="settings-row-icon" style={{ background: iconBg, color: iconColor }}><Icon name={icon} size={15} /></div>
      <div className="settings-row-info">
        <div className="settings-row-title">{title}</div>
        {sub && <div className="settings-row-sub">{sub}</div>}
      </div>
      <div className="settings-row-right">{right}</div>
    </div>
  );

  const rm = ROLE_META[roleName];
  const canManageRoles    = hasPermission(roleName, "manage:roles");
  const canViewPayroll    = hasPermission(roleName, "view:payroll");
  const canManageInteg    = hasPermission(roleName, "manage:integrations");
  const canViewAudit      = hasPermission(roleName, "view:audit_logs");
  const canViewHrNotes    = hasPermission(roleName, "view:hr_notes");

  return (
    <div className="settings-layout">
      {/* Modais */}
      <EditProfileModal open={editOpen} onClose={() => setEditOpen(false)} user={user} onSave={onUpdateUser} />
      <SecurityModal open={securityOpen} onClose={() => setSecurityOpen(false)} user={user} onUserUpdate={onUserUpdate} />
      <SessionsModal   open={sessionsOpen}   onClose={() => setSessionsOpen(false)} />
      <TrustedIPsModal open={trustedIPsOpen} onClose={() => setTrustedIPsOpen(false)} />
      <HRNotesModal    open={hrNotesOpen}    onClose={() => setHrNotesOpen(false)} />
      <IntegrationsModal open={intOpen} onClose={() => setIntOpen(false)} />
      <ConfirmModal open={logoutConfirm} onClose={() => setLogoutConfirm(false)} onConfirm={onLogout}
        title="Sair da conta" message="Tem certeza que deseja sair? Você precisará fazer login novamente para acessar o sistema." />
      <ConfirmModal open={deleteConfirm} onClose={() => setDeleteConfirm(false)} onConfirm={onDeleteAccount}
        title="Excluir conta" message="Esta ação é irreversível. Todos os seus dados pessoais serão permanentemente removidos. Deseja continuar?" danger />

      {/* Sidebar de navegação das preferências */}
      <div className="settings-sidebar">
        {/* Perfil compacto */}
        <div className="settings-sidebar-profile">
          <div className="settings-av-lg" style={{ background: user.avatarGradient }}>
            {avatarPhoto ? <img src={avatarPhoto} alt="" /> : user.initials}
          </div>
          <div className="settings-sidebar-name">{user.name.split(" ")[0]}</div>
          <div className="settings-sidebar-role-badge" style={{ background: rm.bg, color: rm.sidebarColor }}>
            {rm.label}
          </div>
        </div>

        <div className="settings-sidebar-nav">
          {tabs.map(t => (
            <div key={t.id} className={`settings-snav-item${activeTab === t.id ? " active" : ""}`} onClick={() => setActiveTab(t.id)}>
              <div className="settings-snav-icon"><Icon name={t.icon} size={14} sw={1.5} /></div>
              <span>{t.label}</span>
            </div>
          ))}
        </div>

        <div className="settings-sidebar-footer">
          <div className="settings-snav-item danger" onClick={() => setLogoutConfirm(true)}>
            <div className="settings-snav-icon"><Icon name="log-out" size={14} sw={1.5} /></div>
            <span>Sair da conta</span>
          </div>
        </div>
      </div>

      {/* Área de conteúdo */}
      <div className="settings-content">
        {/* CONTA */}
        {activeTab === "conta" && (
          <div className="settings-content-stack">
            {/* hidden file input para upload de foto */}
            <input ref={avatarFileInputRef} type="file" accept="image/*" style={{ display: "none" }} onChange={handleAvatarFile} />
            <div className="settings-profile-card">
              <div style={{ position: "relative", width: 76, height: 76 }}>
                <div className="settings-av" style={{ background: user.avatarGradient, width: 76, height: 76, fontSize: 22 }}>
                  {avatarPhoto ? <img src={avatarPhoto} alt="" /> : user.initials}
                </div>
                <div className="settings-av-edit-btn" onClick={() => avatarFileInputRef.current?.click()}>
                  <Icon name="camera" size={11} sw={2} />
                </div>
              </div>
              <div style={{ flex: 1 }}>
                <div className="settings-profile-name">{user.name}</div>
                <div className="settings-profile-role">{user.dept}</div>
                <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                  <div className="settings-role-pill" style={{ background: rm.bg, color: rm.sidebarColor }}>
                    <Icon name="shield" size={11} sw={1.5} />{rm.label}
                  </div>
                  {canManageRoles && (
                    <div className="settings-role-pill" style={{ background: "var(--orange-tint)", color: "var(--orange)" }}>
                      <Icon name="key" size={11} sw={1.5} />Gerencia cargos
                    </div>
                  )}
                  {avatarPhoto && (
                    <div className="settings-role-pill" style={{ background: "var(--red-tint)", color: "var(--red)", cursor: "pointer" }} onClick={() => onAvatarChange(null)}>
                      <Icon name="trash-2" size={11} sw={1.5} />Remover foto
                    </div>
                  )}
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setEditOpen(true)}><Icon name="edit" size={13} />Editar</button>
            </div>

            <div className="settings-section">
              <div className="settings-section-label">Informações da Conta</div>
              <SRow icon="user" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Informações pessoais" sub="Nome, telefone e cargo" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => setEditOpen(true)} />
              <SRow icon="mail" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Email corporativo" sub={user.email ?? "usuario@inserth.com"} right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => setEditOpen(true)} />
              <SRow icon="briefcase" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Cargo e departamento" sub={user.dept} right={<span style={{ fontSize: 12, color: "var(--text4)" }}>{ROLE_META[roleName].label}</span>} />
              {canViewPayroll && (
                <SRow icon="bar-chart-2" iconBg="var(--green-tint)" iconColor="var(--green)" title="Folha de Pagamento" sub="Acesso liberado pelo seu cargo" right={<span style={{ color: "var(--green)", fontSize: 12, fontWeight: 600 }}>Acessar</span>} onClick={() => onNav("finances")} />
              )}
              {canViewHrNotes && (
                <SRow icon="shield" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Notas de RH" sub="Registros confidenciais" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => setHrNotesOpen(true)} />
              )}
              {canViewAudit && (
                <SRow icon="eye" iconBg="var(--orange-tint)" iconColor="var(--orange)" title="Logs de Auditoria" sub="Todas as ações do sistema" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => onNav("reports")} />
              )}
            </div>

            <div className="settings-section">
              <div className="settings-section-label">Sobre o App</div>
              <SRow
                icon="layout-dashboard"
                iconBg="var(--blue-tint)"
                iconColor="var(--blue)"
                title="MonitorBoard"
                sub={`Versão ${updaterState?.currentVersion ?? "—"} · Inserth Platform`}
                right={
                  updaterState?.available
                    ? <button
                        className="btn btn-sm"
                        style={{ background: "var(--blue)", color: "#fff", border: "none", borderRadius: 8, fontSize: 12 }}
                        onClick={onInstallUpdate}
                        disabled={updaterState.downloading}
                      >
                        {updaterState.downloading ? <><Spinner sm />Instalando…</> : <><Icon name="download" size={12} />Instalar {updaterState.newVersion}</>}
                      </button>
                    : <button
                        className="btn btn-secondary btn-sm"
                        onClick={onCheckUpdates}
                        disabled={updaterState?.checking}
                      >
                        {updaterState?.checking
                          ? <><Spinner sm />Verificando…</>
                          : <><Icon name="refresh-cw" size={12} />Verificar atualizações</>
                        }
                      </button>
                }
              />
              {updaterState?.error && (
                <div style={{ padding: "8px 16px 12px", fontSize: 12, color: "var(--red)" }}>
                  {updaterState.error}
                </div>
              )}
              {updaterState?.checked && !updaterState.available && !updaterState.checking && !updaterState.error && (
                <div style={{ padding: "4px 16px 10px", fontSize: 11.5, color: "var(--text4)" }}>
                  Você está usando a versão mais recente.
                </div>
              )}
            </div>

            <div className="settings-section settings-danger-zone">
              <div className="settings-section-label">Zona de Perigo</div>
              <SRow icon="trash-2" iconBg="var(--red-tint)" iconColor="var(--red)" title={<span style={{ color: "var(--red)" }}>Excluir conta</span>} sub="Remover permanentemente todos os dados" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => setDeleteConfirm(true)} />
            </div>
          </div>
        )}

        {/* SEGURANÇA */}
        {activeTab === "seguranca" && (
          <div>
            <div className="settings-section">
              <div className="settings-section-label">Autenticação</div>
              <SRow icon="lock" iconBg="var(--red-tint)" iconColor="var(--red)" title="Alterar senha" sub="Última alteração: há 30 dias" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => setSecurityOpen(true)} />
              <SRow
                icon="smartphone"
                iconBg={user.twoFactorEnabled ? "var(--green-tint)" : "var(--surface-inset)"}
                iconColor={user.twoFactorEnabled ? "var(--green)" : "var(--text4)"}
                title="Autenticação 2FA"
                sub="Proteção via app autenticador (TOTP)"
                right={
                  <span style={{ color: user.twoFactorEnabled ? "var(--green)" : "var(--text4)", fontSize: 12, fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
                    <Icon name={user.twoFactorEnabled ? "shield-check" : "shield"} size={13} sw={1.5} />
                    {user.twoFactorEnabled ? "Ativo" : "Inativo"}
                  </span>
                }
                onClick={() => setSecurityOpen(true)}
              />
              <SRow icon="key" iconBg="var(--orange-tint)" iconColor="var(--orange)" title="Sessões ativas" sub="Gerencie os dispositivos conectados" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => setSessionsOpen(true)} />
            </div>
            <div className="settings-section">
              <div className="settings-section-label">Segurança Avançada</div>
              <SRow icon="globe" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="IPs confiáveis" sub="Restringir acesso por localização" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => setTrustedIPsOpen(true)} />
              <SRow icon="bell" iconBg="var(--orange-tint)" iconColor="var(--orange)" title="Alertas de login" sub="Notificar ao entrar de novo dispositivo" right={<Toggle on={loginAlerts} onToggle={() => { const v = !loginAlerts; setLoginAlerts(v); savePrefs({ loginAlerts: v }); }} />} />
              {canViewAudit && (
                <SRow icon="eye" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Log de auditoria" sub="Ver todas as ações da sua conta" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => onNav("reports")} />
              )}
            </div>
          </div>
        )}

        {/* NOTIFICAÇÕES */}
        {activeTab === "notificacoes" && (
          <div className="settings-section">
            <div className="settings-section-label">Canais</div>
            <SRow icon="bell" iconBg="var(--orange-tint)" iconColor="var(--orange)" title="Push notifications" sub="Alertas e atualizações do sistema" right={<Toggle on={notifPush} onToggle={() => { const v = !notifPush; setNotifPush(v); savePrefs({ notifPush: v }); }} />} />
            <SRow icon="mail" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Notificações por email" sub="Resumo diário e alertas críticos" right={<Toggle on={notifEmail} onToggle={() => { const v = !notifEmail; setNotifEmail(v); savePrefs({ notifEmail: v }); }} />} />

            {/* Master de sons */}
            <SRow
              icon="zap"
              iconBg={soundMaster ? "var(--orange-tint)" : "var(--surface-inset)"}
              iconColor={soundMaster ? "var(--orange)" : "var(--text4)"}
              title="Sons"
              sub={soundMaster ? "Sons ativados — configure por categoria abaixo" : "Todos os sons desativados"}
              right={
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  {soundMaster && (
                    <button className="btn btn-secondary btn-sm" style={{ fontSize: 11, padding: "3px 9px", height: 26 }}
                      onClick={() => playAppleSound("notifications", true, { notifications: true })}>
                      ▶ Testar
                    </button>
                  )}
                  <Toggle on={soundMaster} onToggle={() => { const v = !soundMaster; setSoundMaster(v); savePrefs({ soundMaster: v }); }} />
                </div>
              }
            />

            {/* Sub-categorias de sons — só aparece se master ON */}
            {soundMaster && (
              <div style={{ background: "var(--surface-inset)", borderRadius: 10, margin: "4px 0 8px", padding: "2px 0" }}>
                {([
                  { key: "messages",      icon: "message-circle", iconBg: "var(--blue-tint)",   iconColor: "var(--blue)",   title: "Mensagens",        sub: "Nova mensagem no Inbox" },
                  { key: "tasks",         icon: "check-square",   iconBg: "var(--green-tint)",  iconColor: "var(--green)",  title: "Tarefas",          sub: "Tarefa criada ou atualizada" },
                  { key: "notifications", icon: "bell",           iconBg: "var(--orange-tint)", iconColor: "var(--orange)", title: "Notificações",     sub: "Alertas gerais do sistema" },
                  { key: "mentions",      icon: "at-sign",        iconBg: "var(--purple-tint)", iconColor: "var(--purple)", title: "Menções",          sub: "Quando alguém te menciona" },
                  { key: "calendar",      icon: "calendar",       iconBg: "rgba(50,173,230,0.12)", iconColor: "var(--teal)", title: "Calendário",      sub: "Lembretes de eventos" },
                  { key: "alerts",        icon: "alert-triangle", iconBg: "var(--red-tint)",    iconColor: "var(--red)",    title: "Alertas críticos", sub: "Urgências e avisos importantes" },
                ] as const).map(({ key, icon, iconBg, iconColor, title, sub }) => (
                  <SRow
                    key={key}
                    icon={icon}
                    iconBg={iconBg}
                    iconColor={iconColor}
                    title={title}
                    sub={sub}
                    right={
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        {sounds[key] && (
                          <button className="btn btn-secondary btn-sm" style={{ fontSize: 10.5, padding: "2px 7px", height: 22 }}
                            onClick={() => playAppleSound(key as SoundCategory, true, { [key]: true })}>
                            ▶
                          </button>
                        )}
                        <Toggle
                          on={sounds[key]}
                          onToggle={() => {
                            const updated = { ...sounds, [key]: !sounds[key] };
                            setSounds(updated);
                            savePrefs({ sounds: updated });
                          }}
                        />
                      </div>
                    }
                  />
                ))}
              </div>
            )}

            <div className="settings-section-label" style={{ marginTop: 16 }}>Eventos</div>
            <SRow icon="check-square" iconBg="var(--green-tint)" iconColor="var(--green)" title="Atualizações de tarefas" sub="Quando alguém altera suas tarefas" right={<Toggle on={notifTasks} onToggle={() => { const v = !notifTasks; setNotifTasks(v); savePrefs({ notifTasks: v }); }} />} />
            <SRow icon="users" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Atividade da equipe" sub="Entradas, saídas e mudanças" right={<Toggle on={notifTeam} onToggle={() => { const v = !notifTeam; setNotifTeam(v); savePrefs({ notifTeam: v }); }} />} />
          </div>
        )}

        {/* APARÊNCIA */}
        {activeTab === "aparencia" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>

            {/* ── Picker de tema ── */}
            {(() => {
              const ALL_THEMES: { id: AppTheme; label: string; preview: [string,string,string,string]; group: string }[] = [
                // ── Essenciais
                { id: "light",         label: "Claro",          preview: ["#eef1f8","#ffffff","#1d1d1f","#0071e3"],         group: "base" },
                { id: "dark",          label: "Escuro",         preview: ["#08080f","#1c1c1e","#f5f5f7","#0a84ff"],         group: "base" },
                { id: "system",        label: "Sistema",        preview: ["#eef1f8","#1c1c1e","#f5f5f7","#0071e3"],         group: "base" },
                { id: "midnight",      label: "Midnight",       preview: ["#000814","#001d3d","#caf0f8","#0077b6"],         group: "base" },
                { id: "warm",          label: "Quente",         preview: ["#fdf6ec","#fffbf4","#3d2b1f","#c45e0c"],         group: "base" },
                { id: "sepia",         label: "Sépia",          preview: ["#f1e8d7","#e8d5b7","#2c1a0e","#8b5e3c"],         group: "base" },
                { id: "high-contrast", label: "Alto contraste", preview: ["#000000","#1a1a1a","#ffffff","#ffff00"],         group: "base" },
                { id: "nord",          label: "Nord",           preview: ["#2e3440","#3b4252","#eceff4","#88c0d0"],         group: "base" },
                // ── Escuros extras
                { id: "ocean",         label: "Oceano",         preview: ["#0a1628","#0d2137","#caf0f8","#00b4d8"],         group: "dark" },
                { id: "forest",        label: "Floresta",       preview: ["#0d1a0e","#142014","#d8f3dc","#52b788"],         group: "dark" },
                { id: "rose",          label: "Rosê",           preview: ["#1a0812","#2a0a20","#ffe0f0","#f72585"],         group: "dark" },
                { id: "glass",         label: "Glass",          preview: ["rgba(14,14,28,0.55)","rgba(20,20,35,0.65)","#e8eeff","#88b4ff"], group: "special" },
                { id: "aurora",        label: "Aurora",         preview: ["#080818","#0c0c26","#b8f0ff","#7ee8fa"],         group: "dark" },
                { id: "carbon",        label: "Carbon",         preview: ["#0a0a0a","#141414","#e2f0ff","#7dd3fc"],         group: "dark" },
                { id: "mesh",          label: "Mesh",           preview: ["#f5f0ff","#ffffff","#3d1a78","#a78bfa"],         group: "light" },
                { id: "crimson",       label: "Crimson",        preview: ["#100408","#1e0810","#ffe8ec","#e63946"],         group: "dark" },
                { id: "dracula",       label: "Dracula",        preview: ["#282a36","#44475a","#f8f8f2","#bd93f9"],         group: "dark" },
                { id: "catppuccin",    label: "Catppuccin",     preview: ["#1e1e2e","#313244","#cdd6f4","#cba6f7"],         group: "dark" },
                { id: "gruvbox",       label: "Gruvbox",        preview: ["#282828","#3c3836","#ebdbb2","#fabd2f"],         group: "dark" },
                { id: "tokyo",         label: "Tokyo Night",    preview: ["#1a1b26","#24283b","#c0caf5","#7aa2f7"],         group: "dark" },
                { id: "cyberpunk",     label: "Cyberpunk",      preview: ["#0a0010","#120020","#e0e0ff","#ffe600"],         group: "dark" },
                { id: "void",          label: "Void",           preview: ["#000000","#0d0d0d","#e8e8ff","#c8a8ff"],         group: "dark" },
                { id: "neon",          label: "Neon",           preview: ["#05050f","#0a0a1e","#e0ffff","#00ffff"],         group: "dark" },
                { id: "onyx",          label: "Onyx",           preview: ["#0a0a12","#131320","#d8e0ff","#a0b4ff"],         group: "dark" },
                { id: "cobalt",        label: "Cobalt",         preview: ["#03193f","#0a2550","#e0f0ff","#2196f3"],         group: "dark" },
                { id: "emerald",       label: "Esmeralda",      preview: ["#001a0e","#002a18","#d0fff0","#00e676"],         group: "dark" },
                { id: "monokai",       label: "Monokai",        preview: ["#272822","#3e3d32","#f8f8f2","#a6e22e"],         group: "dark" },
                { id: "slate",         label: "Slate",          preview: ["#1e2532","#2a3444","#dce8ff","#5b8dee"],         group: "dark" },
                { id: "sunset",        label: "Pôr do Sol",     preview: ["#1a0500","#2d0a00","#ffe8d0","#ff6b35"],         group: "dark" },
                { id: "copper",        label: "Cobre",          preview: ["#0f0800","#1e1000","#ffe8c0","#b87333"],         group: "dark" },
                // ── Claros extras
                { id: "sakura",        label: "Sakura",         preview: ["#fff8fb","#ffffff","#2a0a1a","#e91e8c"],         group: "light" },
                { id: "lavender",      label: "Lavanda",        preview: ["#f4f0ff","#ffffff","#1a0a3d","#7c3aed"],         group: "light" },
                { id: "mint",          label: "Mint",           preview: ["#f0faf4","#ffffff","#0a2016","#059669"],         group: "light" },
                { id: "ivory",         label: "Marfim",         preview: ["#fefdf5","#fffff8","#1a1600","#d4a017"],         group: "light" },
                { id: "sand",          label: "Areia",          preview: ["#fdf6e3","#fef8ea","#2a1800","#a0522d"],         group: "light" },
                // ── Personalizado
                { id: "custom",        label: "Personalizado",  preview: [customColors.bodyBg, customColors.glassBgHeavy, customColors.text, customColors.blue], group: "custom" },
              ];

              const visibleThemes = showAllThemes ? ALL_THEMES : ALL_THEMES.slice(0, 8);

              return (
                <div className="settings-section">
                  <div className="settings-section-label" style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                    <span>Tema</span>
                    <div style={{ display: "flex", gap: 8 }}>
                      <button className="btn btn-secondary btn-sm" onClick={() => setCustomThemeOpen(true)} style={{ fontSize: 11.5, gap: 5 }}>
                        <Icon name="palette" size={12} />Personalizar
                      </button>
                    </div>
                  </div>
                  <div style={{ padding: "12px 16px 16px" }}>
                    <div className="theme-picker-grid">
                      {visibleThemes.map(t => (
                        <button key={t.id} className={`theme-card${appTheme === t.id ? " active" : ""}`}
                          onClick={() => { setAppTheme(t.id); savePrefs({ theme: t.id }); if (t.id === "custom") applyCustomTheme(customColors); }}>
                          <div className="theme-card-preview">
                            <div style={{ background: t.preview[0], flex: 1, display: "flex", flexDirection: "column", borderRadius: "6px 6px 0 0", overflow: "hidden", gap: 3, padding: 6 }}>
                              <div style={{ height: 5, borderRadius: 3, background: t.preview[2], opacity: 0.5, width: "60%" }} />
                              <div style={{ height: 4, borderRadius: 3, background: t.preview[2], opacity: 0.25, width: "80%" }} />
                              <div style={{ height: 8, borderRadius: 5, background: t.preview[3], marginTop: 4, width: "50%" }} />
                            </div>
                            <div style={{ height: 20, background: t.preview[1], borderRadius: "0 0 6px 6px", borderTop: `1px solid ${t.preview[2]}22`, padding: "3px 6px", display: "flex", gap: 4 }}>
                              <div style={{ width: 12, height: 12, borderRadius: "50%", background: t.preview[3], opacity: 0.8 }} />
                              <div style={{ flex: 1, height: 4, borderRadius: 2, background: t.preview[2], opacity: 0.2, marginTop: 4 }} />
                            </div>
                          </div>
                          <div className="theme-card-label">{t.label}</div>
                          {appTheme === t.id && <div className="theme-card-check"><Icon name="check" size={10} sw={2.5} /></div>}
                        </button>
                      ))}
                    </div>

                    {/* Show more / less */}
                    <button onClick={() => setShowAllThemes(v => !v)} style={{
                      marginTop: 12, display: "flex", alignItems: "center", gap: 6,
                      padding: "7px 14px", borderRadius: 9,
                      border: "1px solid var(--glass-border)", background: "var(--surface-inset)",
                      color: "var(--text3)", fontSize: 12.5, fontWeight: 600,
                      cursor: "pointer", fontFamily: "var(--font)", transition: "all 0.18s",
                      width: "100%", justifyContent: "center",
                    }}
                      onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "var(--hover-tint)"; (e.currentTarget as HTMLElement).style.color = "var(--text)"; }}
                      onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "var(--surface-inset)"; (e.currentTarget as HTMLElement).style.color = "var(--text3)"; }}
                    >
                      <Icon name={showAllThemes ? "chevron-up" : "chevron-down"} size={13} />
                      {showAllThemes ? `Mostrar menos` : `Ver todos os ${ALL_THEMES.length} temas`}
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* ── Custom Theme Editor Modal ── */}
            {customThemeOpen && (() => {
              const colorFields: { key: keyof CustomThemeColors; label: string; hint: string }[] = [
                { key: "bodyBg",       label: "Fundo",            hint: "Fundo da janela" },
                { key: "glassBg",      label: "Superfície",       hint: "Cards e painéis" },
                { key: "glassBgHeavy", label: "Superfície forte", hint: "Modais e menus" },
                { key: "text",         label: "Texto principal",  hint: "Texto primário" },
                { key: "text2",        label: "Texto 2",          hint: "Texto secundário" },
                { key: "text3",        label: "Texto 3",          hint: "Texto muted" },
                { key: "blue",         label: "Acento",           hint: "Destaque / links" },
                { key: "green",        label: "Sucesso",          hint: "Status verde" },
                { key: "orange",       label: "Aviso",            hint: "Status laranja" },
                { key: "red",          label: "Erro",             hint: "Status vermelho" },
                { key: "purple",       label: "Roxo",             hint: "Tags, menções" },
                { key: "border",       label: "Borda",            hint: "Bordas e divisores" },
              ];
              const updateDraft = (key: keyof CustomThemeColors, val: string) => {
                const next = { ...customThemeDraft, [key]: val };
                setCustomThemeDraft(next);
                if (appTheme === "custom") applyCustomTheme(next);
              };
              const handleSave = () => {
                setCustomColors(customThemeDraft);
                localStorage.setItem(CUSTOM_THEME_KEY, JSON.stringify(customThemeDraft));
                setAppTheme("custom");
                savePrefs({ theme: "custom" });
                applyCustomTheme(customThemeDraft);
                setCustomThemeOpen(false);
              };
              return (
                <div className="modal-overlay" onClick={() => setCustomThemeOpen(false)}>
                  <div className="modal-box" style={{ maxWidth: 560 }} onClick={e => e.stopPropagation()}>
                    <div className="modal-head">
                      <div className="modal-title">Editor de Tema Personalizado</div>
                      <button className="modal-close" onClick={() => setCustomThemeOpen(false)}><Icon name="x" size={12} sw={2} /></button>
                    </div>
                    <div className="modal-body" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 20px" }}>
                      {colorFields.map(f => (
                        <div key={f.key} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text2)" }}>{f.label}</div>
                          <div style={{ fontSize: 11, color: "var(--text4)", marginBottom: 2 }}>{f.hint}</div>
                          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                            <input type="color"
                              value={/^#[0-9a-f]{6}$/i.test(customThemeDraft[f.key]) ? customThemeDraft[f.key] : "#888888"}
                              onChange={e => updateDraft(f.key, e.target.value)}
                              style={{ width: 36, height: 30, borderRadius: 7, border: "1px solid var(--glass-border)", cursor: "pointer", padding: 2, background: "transparent" }} />
                            <input type="text" value={customThemeDraft[f.key]} onChange={e => updateDraft(f.key, e.target.value)}
                              style={{ flex: 1, padding: "5px 9px", borderRadius: 7, border: "1px solid var(--input-border)", background: "var(--input-bg)", color: "var(--text)", fontFamily: "monospace", fontSize: 12, outline: "none" }} />
                          </div>
                        </div>
                      ))}
                    </div>
                    <div className="modal-foot" style={{ gap: 8 }}>
                      <button className="btn btn-secondary" onClick={() => { setCustomThemeDraft(DEFAULT_CUSTOM_COLORS); if (appTheme === "custom") applyCustomTheme(DEFAULT_CUSTOM_COLORS); }}>Restaurar</button>
                      <button className="btn btn-secondary" onClick={() => setCustomThemeOpen(false)}>Cancelar</button>
                      <button className="btn btn-primary" onClick={handleSave}><Icon name="check" size={13} />Aplicar</button>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* ── Modo compacto + autostart ── */}
            <div className="settings-section">
              <div className="settings-section-label">Layout</div>
              <SRow icon="layout-grid" iconBg="var(--green-tint)" iconColor="var(--green)" title="Modo compacto" sub="Reduzir espaçamento da interface" right={<Toggle on={compact} onToggle={() => { const v = !compact; setCompact(v); savePrefs({ compact: v }); }} />} />
              <SRow icon="moon" iconBg="var(--indigo-tint)" iconColor="var(--indigo)" title="Tema escuro" sub="Usar a interface escura" right={<Toggle on={dark} onToggle={onToggleDark} />} />
              <SRow icon="sunrise" iconBg="var(--orange-tint)" iconColor="var(--orange)"
                title="Iniciar com o sistema"
                sub="Abrir MonitorBoard automaticamente ao ligar o computador"
                right={<Toggle on={autostartOn} onToggle={toggleAutostart} />}
              />
            </div>

            {/* ── Regional ── */}
            <div className="settings-section">
              <div className="settings-section-label">Regional</div>
              <SRow icon="globe" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Idioma" sub="Idioma da interface" right={
                <select className="settings-select" value={lang} onChange={e => { setLang(e.target.value); savePrefs({ lang: e.target.value }); }}>
                  <option value="pt-BR">Português (BR)</option>
                  <option value="en">English</option>
                  <option value="es">Español</option>
                </select>
              } />
            </div>

            {/* ── Papel de Parede ── */}
            <div className="settings-section">
              <div className="settings-section-label">Papel de Parede</div>
              <SRow
                icon="image"
                iconBg="var(--purple-tint)"
                iconColor="var(--purple)"
                title="Imagem de fundo"
                sub={customBg ? "Imagem personalizada ativa" : "Usar gradiente do tema atual"}
                right={
                  <div style={{ display: "flex", gap: 6 }}>
                    {customBg && (
                      <button className="btn btn-secondary btn-sm" onClick={clearCustomBg}>
                        <Icon name="x" size={12} />Remover
                      </button>
                    )}
                    <button className="btn btn-secondary btn-sm" onClick={() => fileInputRef.current?.click()}>
                      <Icon name="image" size={12} />Escolher
                    </button>
                  </div>
                }
              />
              {customBg && (
                <div className="bg-preview-strip">
                  <div className="bg-preview-thumb" style={{ backgroundImage: `url("${customBg}")` }} />
                  <div>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text)" }}>Imagem aplicada</div>
                    <div style={{ fontSize: 11.5, color: "var(--text4)" }}>Coexiste com qualquer tema</div>
                  </div>
                </div>
              )}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: "none" }}
                onChange={handleBgFile}
              />
            </div>
          </div>
        )}

        {/* PRIVACIDADE */}
        {activeTab === "privacidade" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="settings-section">
              <div className="settings-section-label">Coleta de dados</div>
              <SRow icon="shield" iconBg="var(--green-tint)" iconColor="var(--green)" title="Compartilhamento de dados" sub="Dados usados para melhoria da plataforma" right={<Toggle on={dataShare} onToggle={() => { const v = !dataShare; setDataShare(v); savePrefs({ dataShare: v }); }} />} />
              <SRow icon="bar-chart-2" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Analytics" sub="Telemetria de uso da plataforma" right={<Toggle on={analytics} onToggle={() => { const v = !analytics; setAnalytics(v); savePrefs({ analytics: v }); }} />} />
            </div>

            <div className="settings-section">
              <div className="settings-section-label">Seus dados</div>
              <SRow icon="download" iconBg="var(--orange-tint)" iconColor="var(--orange)"
                title="Exportar meus dados"
                sub="JSON com perfil, sessões e preferências"
                right={
                  <button className="btn btn-secondary btn-sm" onClick={handleExportData} disabled={exporting}>
                    {exporting ? <><Spinner sm />Exportando…</> : <><Icon name="download" size={12} />Exportar</>}
                  </button>
                }
              />
              {canViewAudit && (
                <SRow icon="eye" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Log de atividade" sub="Ver histórico de ações da conta" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => onNav("reports")} />
              )}
            </div>

            {/* Aviso LGPD */}
            <div style={{ padding: "12px 16px", background: "var(--blue-tint)", borderRadius: 12, border: "1px solid rgba(0,113,227,0.15)", display: "flex", gap: 10, alignItems: "flex-start" }}>
              <Icon name="shield" size={14} sw={1.5} />
              <div style={{ fontSize: 12, color: "var(--text2)", lineHeight: 1.65 }}>
                <strong>LGPD:</strong> Seus dados são tratados conforme a Lei Geral de Proteção de Dados Pessoais. O compartilhamento só ocorre com provedores de confiança e para fins operacionais.
              </div>
            </div>
          </div>
        )}

        {/* INTEGRAÇÕES */}
        {activeTab === "integracoes" && (() => {
          const INTEG_DEFS = [
            { key: "slack",            icon: "zap",        iconBg: "rgba(74,21,75,0.12)",  iconColor: "#4a154b", label: "Slack",            desc: "Notificações e alertas em tempo real",    badge: "OAuth",   docsUrl: "https://api.slack.com/apps" },
            { key: "github",           icon: "git-branch", iconBg: "rgba(36,41,47,0.10)",  iconColor: "#24292f", label: "GitHub",           desc: "Repositórios, PRs e webhooks de CI",      badge: "OAuth",   docsUrl: "https://github.com/settings/apps" },
            { key: "googleWorkspace",  icon: "globe",      iconBg: "var(--blue-tint)",     iconColor: "var(--blue)", label: "Google Workspace", desc: "Calendário, Drive e Meet",            badge: "OAuth",   docsUrl: "https://workspace.google.com" },
            { key: "jira",             icon: "folder",     iconBg: "var(--blue-tint)",     iconColor: "#0052cc", label: "Jira",             desc: "Sprints, issues e board de projetos",     badge: "Webhook", docsUrl: "https://developer.atlassian.com" },
          ] as const;

          if (!canManageInteg) {
            const ativos = INTEG_DEFS.filter(d => integrations[d.key as keyof typeof integrations]);
            return (
              <div className="settings-section">
                <div className="settings-section-label">Integrações ativas</div>
                {ativos.length === 0
                  ? <div style={{ padding: "20px", textAlign: "center", fontSize: 13, color: "var(--text4)" }}>Nenhuma integração ativa.</div>
                  : ativos.map(d => (
                      <SRow key={d.key} icon={d.icon} iconBg={d.iconBg} iconColor={d.iconColor} title={d.label} sub={d.desc} right={<span className="integ-badge-active">Ativo</span>} />
                    ))
                }
                <div className="settings-locked-notice">
                  <Icon name="lock" size={14} sw={1.5} />
                  <div><div style={{ fontWeight: 600, fontSize: 13 }}>Acesso restrito</div><div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>Apenas Admin e Tech Lead gerenciam integrações.</div></div>
                </div>
              </div>
            );
          }

          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <div className="settings-section">
                <div className="settings-section-label">Integrações</div>
                {INTEG_DEFS.map(d => {
                  const on = integrations[d.key as keyof typeof integrations];
                  return (
                    <div key={d.key} className="integ-row-full">
                      <div className="integ-row-icon" style={{ background: d.iconBg, color: d.iconColor }}>
                        <Icon name={d.icon} size={16} sw={1.5} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>{d.label}</span>
                          <span className={`integ-type-badge${on ? " connected" : ""}`}>{d.badge}</span>
                        </div>
                        <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>{d.desc}</div>
                        {on && (
                          <div style={{ fontSize: 11, color: "var(--green)", marginTop: 4, display: "flex", alignItems: "center", gap: 4, fontWeight: 600 }}>
                            <div style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--green)" }} />Conectado
                          </div>
                        )}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
                        <Toggle on={on} onToggle={() => setIntegrations(p => ({ ...p, [d.key]: !p[d.key as keyof typeof p] }))} />
                        {on && (
                          <a href={d.docsUrl} target="_blank" rel="noreferrer"
                            style={{ fontSize: 11, color: "var(--blue)", display: "flex", alignItems: "center", gap: 3, textDecoration: "none" }}>
                            Config <Icon name="external-link" size={10} sw={2} />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Webhook interno */}
              <div className="settings-section">
                <div className="settings-section-label">Webhook</div>
                <div style={{ padding: "14px 18px" }}>
                  <div style={{ fontSize: 12.5, color: "var(--text2)", marginBottom: 10, lineHeight: 1.65 }}>
                    Receba eventos do MonitorBoard em qualquer sistema via HTTP POST.
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input className="mf-input" style={{ flex: 1, fontFamily: "monospace", fontSize: 12 }}
                      placeholder="https://seu-servidor.com/webhook" />
                    <button className="btn btn-sm" style={{ background: "var(--blue)", color: "#fff", border: "none", borderRadius: 8, flexShrink: 0 }}>
                      <Icon name="webhook" size={13} />Salvar
                    </button>
                  </div>
                  <div style={{ marginTop: 10, display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {["task.created","message.sent","user.joined","alert.fired"].map(ev => (
                      <span key={ev} style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20, background: "var(--surface-inset)", border: "1px solid var(--divider)", fontFamily: "monospace", color: "var(--text3)" }}>{ev}</span>
                    ))}
                  </div>
                </div>
              </div>

              <div style={{ padding: "0" }}>
                <button className="btn btn-secondary btn-sm" style={{ width: "100%" }} onClick={() => setIntOpen(true)}>
                  <Icon name="sliders" size={13} />Gerenciar todas as integrações
                </button>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
// Dados pré-carregados que chegam do AuthScreen após o login
export interface PreloadedData {
  user:          User;
  stats:         Stats;
  messages:      Message[];
  tasks:         Task[];
  notifications: Notification[];
  team:          TeamMember[];
  activity:      Activity[];
  projects:      Project[];
  okrs:          OKR[];
  announcements: Announcement[];
}

// ─── SPLASH LOADER (verificação de sessão na inicialização) ──────────────────
function SplashLoader() {
  return (
    <div style={{
      position: "fixed", inset: 0, display: "flex", flexDirection: "column",
      alignItems: "center", justifyContent: "center",
      background: "var(--body-bg, #eef1f8)", gap: 22, zIndex: 9999,
    }}>
      <div className="splash-logo">
        <img src="/logo-preto.png" className="splash-logo-light" style={{ width: 44, height: 44, objectFit: "contain" }} />
        <img src="/logo-branco.png" className="splash-logo-dark" style={{ width: 44, height: 44, objectFit: "contain" }} />
      </div>
      <div className="splash-spinner" />
    </div>
  );
}

// Controles da janela. A janela do app nao tem mais barra do sistema
// (decorations: false), entao arrastar, minimizar, maximizar e fechar sao
// responsabilidade da casca. No navegador (preview e prints) nao existe
// janela do Tauri: a chamada falha em silencio e o print continua igual.
type AcaoJanela = "minimize" | "toggleMaximize" | "close";
async function acaoJanela(acao: AcaoJanela) {
  try {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow()[acao]();
  } catch {
    /* fora do Tauri: nada a fazer */
  }
}

export default function App() {
  const [sessionChecked, setSessionChecked] = useState(false);
  const [authed, setAuthed]     = useState(true);
  const [page, setPage]         = useState<Page>("overview");
  const [_role, setRole]        = useState<Role>("admin");
  const [roleName, setRoleName] = useState<RoleName>("admin");
  const [dark, setDark]         = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [_isSimulating, _setIsSimulating] = useState(false);

  // PRINT: usuário de exemplo (clone de render, nunca commitado)
  const [user, setUser]               = useState<User | null>({
    id: "demo", name: "Inserth", email: "inserth@example.com", initials: "MC",
    dept: "Produto", role: "admin", roleName: "admin",
    avatarGradient: "linear-gradient(135deg,#3a3a3a,#6a6a6a)", avatarUrl: null,
    twoFactorEnabled: true, emailVerified: true, lastLoginAt: null, createdAt: "2025-01-01T00:00:00Z",
  } as User);
  const [stats, setStats]             = useState<Stats | null>({
    inbox: 12, inboxUnread: 4, todo: 5, todoPending: 3, notifications: 3, onlineNow: 3,
    onlineTotal: 14, meetings: 2, teamOnline: 3, openProjects: 4,
  } as Stats);
  const [messages, setMessages]       = useState<Message[]>([]);
  const [_inboxMessages, setInboxMessages] = useState<InboxMessage[]>([]);
  const [tasks, setTasks]             = useState<Task[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  // IDs marcados como lidos localmente (sincronizado entre PageNotification e badges)
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(new Set());
  const [team, setTeam]               = useState<TeamMember[]>([]);
  const [activity, setActivity]       = useState<Activity[]>([]);
  const [projects, setProjects]       = useState<Project[]>([]);
  const [_okrs, setOkrs]              = useState<OKR[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  // Convites da Gestão (#286): o estado vive aqui para a tela nova receber por prop.
  const [convitesApp, setConvitesApp] = useState<InviteCode[]>([]);
  // Feedback da tela nova (#286): relatos e quem tem acesso.
  const [relatosApp, setRelatosApp] = useState<Feedback[]>([]);
  const [acessosApp, setAcessosApp] = useState<FeedbackAccessUser[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [taskChart, setTaskChart]       = useState<TaskChartDay[]>([]);
  const [messageChart, setMessageChart] = useState<MessageChartDay[]>([]);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [roleChangeToast, setRoleChangeToast] = useState<string | null>(null);
  const [feedbackAccess, setFeedbackAccess] = useState<{ hasAccess: boolean; isOwner: boolean } | null>(null);
  const [avatarPhoto, setAvatarPhoto] = useState<string | null>(
    () => localStorage.getItem("inserth:avatarPhoto")
  );
  // ref para aceder ao user.id dentro de callbacks sem stale closure
  const userRef = useRef<User | null>(null);
  const handleAvatarPhoto = useCallback((url: string | null) => {
    setAvatarPhoto(url);
    if (url) localStorage.setItem("inserth:avatarPhoto", url);
    else localStorage.removeItem("inserth:avatarPhoto");
    // Sincroniza com o backend → todos os outros usuários veem a foto atualizada
    const uid = userRef.current?.id;
    if (uid) {
      usersApi.updateProfile(uid, { avatarUrl: url ?? null }).catch(() => {});
    }
  }, []);

  // Mantém userRef sempre sincronizado com o state, sem causar re-renders extras
  useEffect(() => { userRef.current = user; }, [user]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "");
    // O ui-kit troca os próprios tokens por data-mb-tema; sem isto o painel fica
    // escuro e as telas novas continuam com cartão branco.
    document.documentElement.setAttribute("data-mb-tema", dark ? "escuro" : "");
  }, [dark]);

  // F12 → abre DevTools mesmo em produção
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "F12") invoke("open_devtools").catch(() => {});
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // Pause background animations when window is hidden (reduces GPU usage in background)
  useEffect(() => {
    const onVisibility = () => {
      document.documentElement.toggleAttribute("data-hidden", document.hidden);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []);

  // ── Restaurar sessão salva ("Lembrar de mim") ────────────────────────────
  useEffect(() => {
    authApi.tryRestoreSession()
      .then(async (userData) => {
        if (userData) {
          // Precarregar todos os dados do painel em paralelo
          const [stats, messages, tasks, notifications, team, activity, projects, okrs, announcements] =
            await Promise.all([
              fetchStats().catch(() => ({ inbox:0, inboxUnread:0, todo:0, todoPending:0, notifications:0, onlineNow:0, onlineTotal:0, meetings:0, teamOnline:0, openProjects:0 }) as Stats),
              fetchMessages().catch(() => []),
              fetchTasks().catch(() => []),
              fetchNotifications().catch(() => []),
              fetchTeam().catch(() => []),
              fetchActivity().catch(() => []),
              fetchProjects().catch(() => []),
              fetchOKRs().catch(() => []),
              fetchAnnouncements().catch(() => []),
            ]);
          handleLogin({ user: userData, stats: stats as Stats, messages: messages ?? [], tasks: tasks ?? [], notifications: notifications ?? [], team: team ?? [], activity: activity ?? [], projects: projects ?? [], okrs: okrs ?? [], announcements: announcements ?? [] });
        }
      })
      .catch(() => {})
      .finally(() => setSessionChecked(true));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRoleChange = useCallback((_prev: RoleName, next: RoleName) => {
      const label = ROLE_META[next]?.label ?? next;
      setRoleChangeToast(`Seu cargo foi atualizado para: ${label}`);
      setTimeout(() => setRoleChangeToast(null), 5000);
      // Redireciona se a página atual deixar de ser acessível com o novo cargo
      setPage(p => canAccessPage(next, p) ? p : "overview");
    }, []);

  const { state: updaterState, checkForUpdates, downloadAndInstall, dismissUpdate } = useUpdater();

  useAutoSync({
    enabled:         authed,
    page,
    setUser,
    setStats,
    setMessages,
    setNotifications,
    setTeam,
    setTasks,
    setActivity,
    setRoleName,
    setRole,
    ROLE_META,
    initialRoleName: roleName,
    setTaskChart,
    setMessageChart,
    onRoleChange:    handleRoleChange,
  });
  

  const handleLogin = useCallback((data: PreloadedData) => {
    const u = data.user;
    setUser(u);
    userRef.current = u;
    // Se o backend já tem uma foto de perfil salva, carregá-la tem prioridade sobre o cache local
    if (u.avatarUrl) {
      setAvatarPhoto(u.avatarUrl);
      localStorage.setItem("inserth:avatarPhoto", u.avatarUrl);
    }
    setStats(data.stats);

    setMessages(Array.isArray(data.messages) ? data.messages : []);
    // Buscar mensagens reais da API após login
    messagesApi.getInbox().then(msgs => { if (msgs) setInboxMessages(msgs); }).catch(() => {});
    setTasks(Array.isArray(data.tasks) ? data.tasks : []);
    setNotifications(Array.isArray(data.notifications) ? data.notifications : []);
    // Seed: notificações que já vieram com isNew=false da API já estão lidas
    const alreadyRead = new Set(
      (Array.isArray(data.notifications) ? data.notifications : [])
        .filter((n: Notification) => !n.isNew)
        .map((n: Notification) => n.id)
    );
    setReadNotifIds(alreadyRead);
    setTeam(Array.isArray(data.team) ? data.team : []);
    setActivity(Array.isArray(data.activity) ? data.activity : []);
    setProjects(Array.isArray(data.projects) ? data.projects : []);
    setOkrs(Array.isArray(data.okrs) ? data.okrs : []);
    setAnnouncements(Array.isArray(data.announcements) ? data.announcements : []);

    // Carrega eventos do calendário da API em background
    fetchCalendarEvents().then(evs => setCalendarEvents(evs)).catch(() => {});
    // Verifica acesso ao módulo de feedback
    // Owner tem acesso imediato (sem precisar da API); outros aguardam resposta
    const rawRN = (u.roleName ?? "").toString().toLowerCase().replace(/[\s-]/g, "_");
    if (rawRN === "owner") {
      setFeedbackAccess({ hasAccess: true, isOwner: true });
    } else {
      feedbackApi.checkAccess()
        .then(r => setFeedbackAccess(r))
        .catch(() => setFeedbackAccess({ hasAccess: false, isOwner: false }));
    }

    const rawRoleName = (u.roleName ?? "employee").toString().toLowerCase().replace(/[\s-]/g, "_");
    const validRoleNames = Object.keys(ROLE_META);
    const rn = (validRoleNames.includes(rawRoleName) ? rawRoleName : "employee") as RoleName;
    setRoleName(rn);
    const isAdminRole = ["owner","admin","manager","tech_lead","hr","recruiter","finance","legal"].includes(rn);
    setRole(isAdminRole ? "admin" : "employee");
    setAuthed(true);
  }, []);

  const nav = useCallback((p: Page) => {
    const safeRole: RoleName = ROLE_META[roleName] ? roleName : "employee";
    if (!canAccessPage(safeRole, p)) return;
    setPage(p);
    setSidebarOpen(false);
  }, [roleName]);

  // Badge count: isNew da API E ainda não marcado como lido localmente
  const notifCount = notifications.filter(n => n.isNew && !readNotifIds.has(n.id)).length;

  // Callback que PageNotification chama ao marcar lidas (individual ou todas)
  const handleNotifRead = useCallback((ids: string[]) => {
    setReadNotifIds(prev => {
      const next = new Set(prev);
      ids.forEach(id => next.add(id));
      return next;
    });
  }, []);

  const handleAddTask = (task: Task) => {
    // task já é a resposta real da API (UUID do banco) — sem otimista, sem duplicata
    setTasks(p => [task, ...p]);
    setStats(p => p ? { ...p, todo: p.todo + 1, todoPending: p.todoPending + 1 } : p);
  };

  const handleUpdateUser = (name: string, dept: string) => {
    setUser(p => p ? { ...p, name, dept } : p);
  };

  const handleLogout = () => {
    TokenStore.clearTokens();
    TokenStore.setRememberMe(false);
    setAuthed(false); setUser(null); setStats(null); setPage("overview");
  };
  const handleDeleteAccount = () => {
    TokenStore.clearTokens();
    TokenStore.setRememberMe(false);
    setAuthed(false); setUser(null); setStats(null); setPage("overview");
  };

  useEffect(() => {
    if (!authed) return;
    feedbackApi
      .list()
      .then((lista) => setRelatosApp(Array.isArray(lista) ? lista : []))
      .catch(() => setRelatosApp([]));
    feedbackApi
      .getUsers()
      .then((usuarios) => setAcessosApp(Array.isArray(usuarios) ? usuarios : []))
      .catch(() => setAcessosApp([]));
  }, [authed]);

  useEffect(() => {
    if (!authed) return;
    invitesApi
      .list()
      .then((lista) => setConvitesApp(Array.isArray(lista) ? lista : []))
      .catch(() => setConvitesApp([]));
  }, [authed]);

  if (!sessionChecked) return <SplashLoader />;
  if (!authed || !user || !stats) return <AuthScreen onLogin={handleLogin} dark={dark} onToggleDark={() => setDark(v => !v)} />;

  // ── Dados reais do Painel e de Tarefas (#286) ──────────────────────────────
  // A tela nova recebe o que a API já entrega; nada de dado inventado quando há
  // resposta do servidor. O que a API ainda não manda fica no valor de exemplo
  // da própria tela.
  // ── Projetos, Equipe e Notificações com os dados da API (#286) ─────────────
  // ── OKRs, Calendário e Comunicados com os dados da API (#286) ──────────────
  // ── Inbox com os dados da API (#286) ───────────────────────────────────────
  // ── Feedback com os dados da API (#286) ────────────────────────────────────
  const dadosReaisDoFeedback = (() => {
    const tipo = (t: string): Relato["tipo"] => (t === "bug_report" ? "bug" : "sugestao");
    const estado = (s: string): Relato["estado"] => {
      if (s === "resolved" || s === "closed") return "resolvido";
      if (s === "in_progress" || s === "review" || s === "in_review") return "analise";
      return "aberto";
    };
    const prioridade = (p: string): Relato["prioridade"] => {
      if (p === "critical" || p === "high") return "alta";
      if (p === "low") return "baixa";
      return "media";
    };
    const quando = (iso: string): string => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "—";
      const dias = Math.floor((Date.now() - d.getTime()) / 86400000);
      if (dias <= 0) return "hoje";
      if (dias === 1) return "há 1 dia";
      if (dias < 7) return `há ${dias} dias`;
      return `há ${Math.floor(dias / 7)} semana${Math.floor(dias / 7) > 1 ? "s" : ""}`;
    };
    return {
      relatos: relatosApp.map((r) => ({
        id: r.id,
        titulo: r.title,
        tipo: tipo(r.type),
        estado: estado(r.status),
        prioridade: prioridade(r.priority),
        autor: r.author?.name ?? "—",
        quando: quando(r.createdAt),
      })) as Relato[],
      acessos: acessosApp.map((u) => ({
        id: u.id,
        nome: u.name,
        temAcesso: u.hasAccess ?? false,
      })) as AcessoFeedback[],
    };
  })();

  // ── Gestão com os dados da API (#286) ──────────────────────────────────────
  const dadosReaisDeConvites = (() => {
    const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    const data = (iso: string | null): string => {
      if (!iso) return "—";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "—";
      return `${String(d.getDate()).padStart(2, "0")} ${MESES[d.getMonth()]}`;
    };
    const estado = (status: InviteCode["status"]): Convite["estado"] => {
      if (status === "active") return "ativo";
      if (status === "used") return "usado";
      // revogado e expirado não servem mais para entrar: a tela mostra como expirado
      return "expirado";
    };
    return convitesApp.map((c) => ({
      id: c.code,
      codigo: c.code,
      estado: estado(c.status),
      criadoPor: c.createdBy?.name ?? "—",
      nota: c.note ?? "",
      expiraEm: data(c.expiresAt),
      usadoPor: c.usedBy?.name ?? null,
    })) as Convite[];
  })();

  const dadosReaisDoInbox = (() => {
    const pasta = (m: InboxMessage): MensagemInbox["pasta"] => {
      if (m.deleted) return "lixeira";
      if (m.archived) return "arquivadas";
      if (m.starred) return "favoritas";
      if (m.folder === "sent") return "enviadas";
      return "entrada";
    };
    return _inboxMessages.map((m) => ({
      id: m.id,
      remetente: m.sender?.name ?? "—",
      iniciais: m.sender?.initials ?? "",
      assunto: m.subject,
      previa: m.body.slice(0, 120),
      corpo: m.body,
      quando: m.time,
      pasta: pasta(m),
      naoLida: m.unread,
      favorita: m.starred,
    })) as MensagemInbox[];
  })();

  const dadosReaisDeAgenda = (() => {
    const hoje = new Date();
    const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
    const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;

    return {
      objetivos: _okrs.map((o) => ({
        id: o.id,
        titulo: o.title,
        descricao: o.description ?? "",
        trimestre: `${o.quarter ?? ""} ${o.year ?? ""}`.trim(),
        dono: "—",
        progresso: o.progress,
        estado: o.progress >= 100 ? "concluido" : "andamento",
      })) as ObjetivoOkr[],
      mesAtual,
      hojeIso,
      eventos: calendarEvents.map((e) => ({
        id: e.id,
        titulo: e.title,
        data: e.date,
        hora: e.time ?? undefined,
        tipo: e.type === "meeting" ? "reuniao" : "evento",
      })) as EventoCalendario[],
      comunicados: announcements.map((a) => ({
        id: a.id,
        titulo: a.title,
        autor: a.author,
        area: "—",
        etiqueta: a.tag,
        estado: "publicado",
        quando: a.date,
        leitura: -1,
        fixado: a.pinned,
      })) as Comunicado[],
    };
  })();

  const dadosReaisDeListas = (() => {
    const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    const dia = (iso: string | null | undefined): string => {
      if (!iso) return "—";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso;
      return `${String(d.getDate()).padStart(2, "0")} ${MESES[d.getMonth()]}`;
    };

    const statusProjeto = (status: string): ProjetoItem["status"] => {
      const t = (status || "").toLowerCase();
      if (t.includes("conclu") || t.includes("done") || t.includes("complet")) return "concluido";
      if (t.includes("risco") || t.includes("atras") || t.includes("late")) return "emRisco";
      if (t.includes("paus") || t.includes("hold")) return "pausado";
      return "emDia";
    };

    const papelEquipe = (roleName: string): PapelEquipe => {
      const t = (roleName || "").toLowerCase();
      if (t.includes("owner") || t.includes("propriet")) return "owner";
      if (t.includes("admin")) return "admin";
      if (t.includes("gestor") || t.includes("manager")) return "manager";
      if (t.includes("rh") || t.includes("people") || t.includes("pessoas")) return "pessoas";
      if (t.includes("financ")) return "financeiro";
      return "membro";
    };

    const tipoNotificacao = (icon: string, titulo: string): TipoNotificacao => {
      const t = `${icon} ${titulo}`.toLowerCase();
      if (t.includes("check") || t.includes("task") || t.includes("tarefa")) return "tarefa";
      if (t.includes("user") || t.includes("team") || t.includes("equipe") || t.includes("pessoa")) return "equipe";
      return "sistema";
    };

    const grupoDe = (iso: string): string => {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "Hoje";
      const hoje = new Date();
      const k = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
      if (k(d) === k(hoje)) return "Hoje";
      const ontem = new Date(hoje); ontem.setDate(hoje.getDate() - 1);
      if (k(d) === k(ontem)) return "Ontem";
      return dia(iso);
    };

    return {
      projetos: projects.map((p) => ({
        id: p.id,
        nome: p.name,
        cliente: p.status || "—",
        progresso: p.progress,
        status: statusProjeto(p.status),
        prazo: dia(p.deadline),
        equipe: p.team ?? [],
      })) as ProjetoItem[],
      membros: team.map((m) => ({
        id: m.id,
        nome: m.name,
        iniciais: m.initials,
        cargo: m.role,
        departamento: m.dept,
        papel: papelEquipe(m.role),
        email: "",
        ultimoAcesso: m.status === "online" ? "agora" : "—",
        online: m.status === "online",
        situacao: "ativo",
      })) as MembroEquipe[],
      notificacoes: notifications.map((n) => ({
        id: n.id,
        tipo: tipoNotificacao(n.icon, n.title),
        titulo: n.title,
        corpo: n.body,
        quando: n.time,
        grupo: grupoDe(n.time),
        lida: !n.isNew,
      })) as Notificacao[],
    };
  })();

  const dadosReaisDoPainel = (() => {
    const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    const hoje = new Date();
    const chaveDia = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const hojeChave = chaveDia(hoje);
    const amanha = new Date(hoje); amanha.setDate(hoje.getDate() + 1);
    const ontem = new Date(hoje); ontem.setDate(hoje.getDate() - 1);

    const prazo = (t: Task): string => {
      const iso = t.dueDate ?? null;
      if (!iso) return t.date || "—";
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return t.date || "—";
      const k = chaveDia(d);
      if (k === hojeChave) return "hoje";
      if (k === chaveDia(amanha)) return "amanhã";
      if (k === chaveDia(ontem)) return "ontem";
      return `${d.getDate()} ${MESES[d.getMonth()]}`;
    };

    const statusPainel = (t: Task): PainelTarefa["status"] => {
      if (t.done || t.status === "done") return "Concluída";
      if (t.status === "in_progress") return "Em andamento";
      if (t.status === "review") return "Em análise";
      return "A fazer";
    };

    const statusTarefas = (t: Task): TarefaItem["status"] => {
      if (t.done || t.status === "done") return "concluida";
      if (t.status === "in_progress") return "emAndamento";
      if (t.status === "review") return "emAnalise";
      return "todo";
    };

    const prioridade = (t: Task): TarefaItem["prioridade"] => {
      if (t.priority === "urgent") return "critica";
      if (t.priority === "high") return "alta";
      if (t.priority === "low") return "baixa";
      return "normal";
    };

    const responsavel = (t: Task): string => t.assigneeName ?? (t.assignees?.[0]?.name ?? "—");

    const ordenadas = [...tasks].sort((a, b) => {
      const da = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      const db = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
      return da - db;
    });

    const abertas = ordenadas.filter((t) => !t.done && t.status !== "done");

    const nomesDoTime = team.map((m) => m.name).sort((a, b) => b.length - a.length);
    const separarAutor = (texto: string): { quem: string; oQue: string } => {
      const achado = nomesDoTime.find((n) => texto.startsWith(n));
      if (achado) return { quem: achado, oQue: texto.slice(achado.length).trim() };
      return { quem: "", oQue: texto };
    };

    return {
      nome: user.name.split(" ")[0],
      pendentes: stats.todoPending,
      naoLidas: stats.inboxUnread,
      reunioes: stats.meetings,
      projetos: stats.openProjects,
      tarefasPainel: abertas.slice(0, 5).map((t) => ({
        id: t.id,
        titulo: t.title,
        responsavel: responsavel(t),
        prazo: prazo(t),
        status: statusPainel(t),
      })) as PainelTarefa[],
      atividade: activity.slice(0, 4).map((a) => {
        const { quem, oQue } = separarAutor(a.text);
        return { id: a.id, quem, o_que: oQue, quando: a.time };
      }),
      tarefasTela: ordenadas.map((t) => ({
        id: t.id,
        titulo: t.title,
        projeto: t.projectName ?? t.tag ?? "—",
        responsavel: responsavel(t),
        prazo: prazo(t),
        prioridade: prioridade(t),
        status: statusTarefas(t),
      })) as TarefaItem[],
    };
  })();

  if (roleName === "pending") {
    return (
      <>
        <div className="bg-canvas">{[1,2,3,4,5].map(i => <div key={i} className="bg-blob" />)}</div>
        <div className="pending-screen">
          <div className="pending-card">
            <div className="pending-icon-wrap">
              <div className="pending-icon"><Icon name="briefcase" size={32} sw={1.5} /></div>
              <div className="pending-icon-ring" />
            </div>
            <div className="pending-title">Aguardando atribuição de cargo</div>
            <div className="pending-sub">Sua conta foi criada com sucesso. Um administrador irá definir seu cargo e permissões em breve. Você receberá acesso completo assim que for aprovado.</div>
            <div className="pending-status-row">
              <div className="pending-status-dot" />
              <span>Conta verificada · Aguardando cargo</span>
            </div>
            <div className="pending-actions">
              <button className="btn btn-primary btn-sm" onClick={() => { setAuthed(false); }}>
                <Icon name="log-out" size={15} />Sair
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  const safeRoleName: RoleName = ROLE_META[roleName] ? roleName : "employee";

  const navLinksAll = [
    { page: "overview" as Page,       icon: "layout-grid",  label: "Visão geral" },
    { page: "inbox" as Page,          icon: "mail",         label: "Caixa de entrada", count: stats.inbox,       countClass: "" },
    { page: "todo" as Page,          icon: "check-square", label: "Tarefas" },
    { page: "projects" as Page,       icon: "folder",       label: "Projetos" },
    { page: "calendar" as Page,       icon: "calendar",     label: "Calendário" },
    { page: "team" as Page,           icon: "users",        label: "Equipe" },
    { page: "hiring" as Page,         icon: "user-plus",    label: "Contratação" },
    { page: "reports" as Page,        icon: "bar-chart-2",  label: "Relatórios" },
    { page: "finances" as Page,       icon: "briefcase",    label: "Financeiro" },
    { page: "okr" as Page,            icon: "target",       label: "OKR" },
    { page: "pulse" as Page,          icon: "zap",          label: "Pulse" },
    { page: "management" as Page,     icon: "ticket",       label: "Gestão" },
    { page: "notifications" as Page,  icon: "bell",         label: "Notificações",  count: notifCount,        countClass: "red-badge" },
    { page: "announcements" as Page,  icon: "megaphone",    label: "Comunicados" },
    { page: "feedback" as Page,       icon: "message-square", label: "Feedback" },
  ];
  const navLinks   = filterNavLinks(navLinksAll, safeRoleName);

  return (
    <>
      <style>{`
        @keyframes slideInRight {
          from { transform: translateX(100%); opacity: 0; }
          to   { transform: translateX(0);    opacity: 1; }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes downloadProgress {
          0%   { transform: translateX(-100%); }
          50%  { transform: translateX(0%); }
          100% { transform: translateX(100%); }
        }
      `}</style>
      {roleChangeToast && (
      <div style={{
        position: "fixed", bottom: 28, left: "50%", transform: "translateX(-50%)",
        zIndex: 9999, padding: "12px 20px",
        background: "var(--blue-tint)",
        border: "1.5px solid rgba(0,113,227,0.3)",
        color: "var(--blue)",
        borderRadius: 12, fontSize: 13, fontWeight: 600,
        display: "flex", alignItems: "center", gap: 8,
        backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
        boxShadow: "0 4px 24px rgba(0,113,227,0.18)",
        animation: "modalIn 0.25s cubic-bezier(0.2,0.8,0.2,1) both",
        whiteSpace: "nowrap",
      }}>
        <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
        </svg>
        {roleChangeToast}
      </div>
    )}
      {updaterState.available && (
        <div style={{
          position: "fixed", bottom: 24, right: 24, zIndex: 10000,
          width: 308,
          background: "var(--glass-bg-heavy)",
          backdropFilter: "var(--glass-blur)",
          WebkitBackdropFilter: "var(--glass-blur)",
          border: "1px solid var(--glass-border)",
          borderRadius: 18,
          padding: "16px 18px 14px",
          boxShadow: "0 12px 48px rgba(0,0,0,0.18), 0 2px 8px rgba(0,0,0,0.10), inset 0 1px 0 rgba(255,255,255,0.5)",
          animation: "modalIn 0.3s cubic-bezier(0.2,0.8,0.2,1) both",
        }}>
          {/* Header */}
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 11 }}>
              <div style={{
                width: 38, height: 38, borderRadius: 11, flexShrink: 0,
                background: "var(--blue-tint)",
                display: "flex", alignItems: "center", justifyContent: "center",
              }}>
                <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                </svg>
              </div>
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text)", letterSpacing: "-0.02em", lineHeight: 1.2 }}>
                  Atualização disponível
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text3)", marginTop: 2, fontWeight: 500 }}>
                  {updaterState.currentVersion
                    ? `${updaterState.currentVersion} → ${updaterState.newVersion}`
                    : `Versão ${updaterState.newVersion}`}
                </div>
              </div>
            </div>
            <button
              onClick={dismissUpdate}
              style={{
                background: "var(--surface-inset)", border: "1px solid var(--glass-border)",
                borderRadius: 8, color: "var(--text3)", cursor: "pointer",
                padding: "4px 5px", lineHeight: 1, display: "flex", alignItems: "center",
                transition: "all 0.15s",
              }}
            >
              <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>

          {/* Progress bar ao baixar */}
          {updaterState.downloading && (
            <div style={{ marginBottom: 12 }}>
              <div style={{ height: 4, borderRadius: 99, background: "var(--surface-inset)", overflow: "hidden" }}>
                <div style={{
                  height: "100%", borderRadius: 99, width: "100%",
                  background: "linear-gradient(90deg, var(--blue) 0%, #34aadc 100%)",
                  animation: "downloadProgress 1.8s ease-in-out infinite",
                }} />
              </div>
              <div style={{ fontSize: 11, color: "var(--text4)", marginTop: 5, fontWeight: 500 }}>
                Baixando atualização…
              </div>
            </div>
          )}

          {/* Ações */}
          <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
            <button
              onClick={dismissUpdate}
              style={{
                flex: 1, padding: "8px 0", borderRadius: 10, fontSize: 12.5, fontWeight: 600,
                background: "var(--surface-inset)", border: "1px solid var(--glass-border)",
                color: "var(--text3)", cursor: "pointer", transition: "all 0.15s",
              }}
            >
              Depois
            </button>
            <button
              onClick={downloadAndInstall}
              disabled={updaterState.downloading}
              style={{
                flex: 2, padding: "8px 0", borderRadius: 10, fontSize: 12.5, fontWeight: 700,
                background: updaterState.downloading ? "var(--blue-tint)" : "var(--blue)",
                border: "none", color: updaterState.downloading ? "var(--blue)" : "#fff",
                cursor: updaterState.downloading ? "default" : "pointer",
                transition: "all 0.15s", display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
              }}
            >
              {updaterState.downloading
                ? <><Spinner sm />Instalando…</>
                : <>
                    <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 01-2 2H5a2 2 0 01-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                    </svg>
                    Instalar agora
                  </>}
            </button>
          </div>
        </div>
      )}

      <div className="bg-canvas">{[1,2,3,4,5].map(i => <div key={i} className="bg-blob" />)}</div>

      <NewTaskModal open={newTaskOpen} onClose={() => setNewTaskOpen(false)} onAdd={handleAddTask} team={team} />

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <div className="app">
        <div className="casca-faixa" data-tauri-drag-region>
          <button aria-label="Minimizar" tabIndex={-1} onClick={() => acaoJanela("minimize")}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M2 6h8"/></svg></button>
          <button aria-label="Maximizar" tabIndex={-1} onClick={() => acaoJanela("toggleMaximize")}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="2.4" y="2.4" width="7.2" height="7.2" rx="1.2"/></svg></button>
          <button aria-label="Fechar" className="casca-fechar" tabIndex={-1} onClick={() => acaoJanela("close")}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M3 3l6 6M9 3l-6 6"/></svg></button>
        </div>

        <aside className={`sidebar${sidebarOpen ? " sidebar-open" : ""}`}>
          <div className="sidebar-top">
            <div className="logo-area">
              <div className="logo-mark">
                <img src="/logo-preto.png" className="splash-logo-light" alt="Inserth" />
                <img src="/logo-branco.png" className="splash-logo-dark"  alt="Inserth" />
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
                <button className="casca-icone-topo" aria-label="Recolher menu" onClick={() => setSidebarOpen(v => !v)}>
                  <IconeAlternarSidebar aberto={!sidebarOpen} size={17} />
                </button>
              </span>
            </div>

            <label className="casca-busca">
              <Icon name="search" size={14} sw={1.6} />
              <input type="text" placeholder="Buscar" />
              <span className="casca-atalho">⌘K</span>
            </label>

            <div className="nav-group">
              {navLinks.map(l => (
                <div key={l.page} className={`nav-link${page === l.page ? " active" : ""}`} onClick={() => nav(l.page)}>
                  <div className="nav-icon"><Icon name={l.icon} size={23} sw={1.75} filled /></div>
                  <span className="nav-link-label">{l.label}</span>
                  {l.count != null && l.count > 0 && <span className={`nav-count${l.countClass ? " " + l.countClass : ""}`}>{l.count}</span>}
                </div>
              ))}
            </div>
          </div>

          <div className="sidebar-bottom">
            <div className={`nav-link${page === "settings" ? " active" : ""}`} onClick={() => nav("settings")}>
              <div className="nav-icon"><Icon name="settings" size={15} sw={1.6} filled /></div>
              <span className="nav-link-label">Configurações</span>
            </div>

            <div className="user-pill">
              <div style={{ position: "relative", flexShrink: 0 }}>
                <div className="user-av" style={{ background: user.avatarGradient }}>
                  {avatarPhoto ? <img src={avatarPhoto} alt="" /> : user.initials}
                </div>
              </div>
              <div className="user-info">
                <div className="user-name">{user.name}</div>
                <div className="user-dept">{ROLE_META[safeRoleName].label}</div>
              </div>
              <button className="casca-icone-topo" aria-label="Notificações" onClick={() => nav("notifications")} style={{ position: "relative" }}>
                <Icon name="bell" size={14} sw={1.6} filled />
              </button>
            </div>
          </div>
        </aside>

        <div className="main">
          <div className="content">
            <div className={`page${page === "overview"      ? " active" : ""}`}>
              {telaNova("overview") ? (
                <Painel
                  nome={dadosReaisDoPainel.nome}
                  pendentes={dadosReaisDoPainel.pendentes}
                  naoLidas={dadosReaisDoPainel.naoLidas}
                  reunioes={dadosReaisDoPainel.reunioes}
                  projetos={dadosReaisDoPainel.projetos}
                  tarefas={dadosReaisDoPainel.tarefasPainel}
                  atividade={dadosReaisDoPainel.atividade}
                />
              ) : (
                <PageOverview user={user} stats={stats} messages={messages} tasks={tasks} activity={activity} taskChart={taskChart} messageChart={messageChart} onNav={nav} onNewTask={() => setNewTaskOpen(true)} avatarPhoto={avatarPhoto} />
              )}
            </div>
            <div className={`page${page === "inbox"         ? " active" : ""}`}>
              {telaNova("inbox") ? (
                <Inbox mensagens={dadosReaisDoInbox} />
              ) : (
                <PageInbox messages={messages} team={team} currentUserRoleName={safeRoleName} currentUserId={user.id} />
              )}
            </div>
            <div className={`page${page === "todo"          ? " active" : ""}`}>
              {telaNova("todo") ? (
                <Tarefas tarefas={dadosReaisDoPainel.tarefasTela} aoCriar={() => setNewTaskOpen(true)} />
              ) : (
                <PageTodo tasks={tasks} onNewTask={() => setNewTaskOpen(true)} currentUserId={user.id} roleName={safeRoleName} allMembers={team.map(m => ({ id: m.id, name: m.name, initials: m.initials, avatarGradient: m.avatarGradient }))} />
              )}
            </div>
            <div className={`page${page === "notifications" ? " active" : ""}`}>
              {telaNova("notifications") ? (
                <Notificacoes notificacoes={dadosReaisDeListas.notificacoes} />
              ) : (
                <PageNotification notifications={notifications} readIds={readNotifIds} onRead={handleNotifRead} />
              )}
            </div>
            <div className={`page${page === "calendar"      ? " active" : ""}`}>
              {telaNova("calendar") ? <Calendario mes={dadosReaisDeAgenda.mesAtual} hoje={dadosReaisDeAgenda.hojeIso} eventos={dadosReaisDeAgenda.eventos} /> : <PageCalendar
              tasks={tasks}
              projects={projects}
              calendarEvents={calendarEvents}
              onCreateEvent={async (payload) => {
                try {
                  const ev = await calendarApi.create(payload);
                  setCalendarEvents(p => [...p, ev]);
                  return ev;
                } catch { return null; }
              }}
              onUpdateEvent={async (id, payload) => {
                try {
                  const ev = await calendarApi.update(id, payload);
                  setCalendarEvents(p => p.map(e => e.id === id ? ev : e));
                  return ev;
                } catch { return null; }
              }}
              onDeleteEvent={async (id) => {
                try {
                  await calendarApi.delete(id);
                  setCalendarEvents(p => p.filter(e => e.id !== id));
                  return true;
                } catch { return false; }
              }}
            />}
            </div>
            <div className={`page${page === "team"          ? " active" : ""}`}>
              {telaNova("team") ? (
                <Equipe membros={dadosReaisDeListas.membros} />
              ) : (
                <PageTeam team={team} currentUserId={user.id} currentUserRoleName={safeRoleName} />
              )}
            </div>
            <div className={`page${page === "projects"      ? " active" : ""}`}>
              {telaNova("projects") ? <Projetos projetos={dadosReaisDeListas.projetos} /> : <PageProjects canManage={hasPermission(safeRoleName, "create:okr")} />}
            </div>
            <div className={`page${page === "okr"           ? " active" : ""}`}>
              {telaNova("okr") ? <Okrs objetivos={dadosReaisDeAgenda.objetivos} trimestreAtual={dadosReaisDeAgenda.objetivos[0]?.trimestre} /> : <PageOKR canManage={hasPermission(safeRoleName, "create:okr")} />}
            </div>
            <div className={`page${page === "reports"       ? " active" : ""}`}>
              {telaNova("reports") ? <Relatorios /> : <PageReports />}
            </div>
            <div className={`page${page === "announcements" ? " active" : ""}`}>
              {telaNova("announcements") ? <Comunicados comunicados={dadosReaisDeAgenda.comunicados} /> : <PageAnnouncements announcements={announcements} />}
            </div>
            <div className={`page${page === "finances"      ? " active" : ""}`}>
              {telaNova("finances") ? <Financeiro /> : <PageFinances />}
            </div>
            <div className={`page${page === "hiring" ? " active" : ""}`}>
              {telaNova("hiring") ? <Recrutamento /> : <PageHiring canManage={hasPermission(safeRoleName, "invite:member")} />}
            </div>
            <div className={`page${page === "pulse" ? " active" : ""}`}>
              {telaNova("pulse") ? <Pulse /> : <PagePulse team={team} activity={activity} tasks={tasks} />}
            </div>
            <div className={`page${page === "management"    ? " active" : ""}`}>
              {telaNova("management") ? <Gestao convites={dadosReaisDeConvites} /> : <PageManagement currentUserRoleName={safeRoleName} />}
            </div>
            <div className={`page${page === "feedback"      ? " active" : ""}`}>
              {telaNova("feedback") ? <TelaFeedback relatos={dadosReaisDoFeedback.relatos} acessos={dadosReaisDoFeedback.acessos} /> : <PageFeedback isOwner={feedbackAccess?.isOwner ?? false} currentUserId={user.id} />}
            </div>
            <div className={`page${page === "settings"      ? " active" : ""}`}>
              {telaNova("settings") ? (
                <Preferencias
                  nome={user.name}
                  email={user.email}
                  cargo={user.roleName === "admin" ? "Administrador" : user.roleName === "manager" ? "Gestor" : "Colaborador"}
                  area={user.dept}
                  tema={dark ? "escuro" : "claro"}
                />
              ) : (
              <PageSettings user={user} dark={dark} onToggleDark={() => setDark(v => !v)} onLogout={handleLogout} onDeleteAccount={handleDeleteAccount} onUpdateUser={handleUpdateUser} roleName={safeRoleName} onUserUpdate={(updates) => setUser(u => u ? { ...u, ...updates } : u)} onNav={setPage} avatarPhoto={avatarPhoto} onAvatarChange={handleAvatarPhoto} updaterState={updaterState} onCheckUpdates={checkForUpdates} onInstallUpdate={downloadAndInstall} />
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}