import React, { Suspense, lazy, useId, useState, useEffect, useCallback, useMemo, useRef } from "react";
import type { ReactNode } from "react";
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
  createTask, fetchCalendarEvents, calendarApi, messagesApi, toggleTask, deleteTask,
  usersApi, invitesApi, authApi, preferencesApi, TokenStore,
  fetchStats, fetchMessages, fetchTasks, fetchNotifications,
  fetchTeam, fetchActivity, fetchProjects, fetchOKRs, fetchAnnouncements,
  type InviteCode, type InviteStats,
  type ApiSession,
  financeApi, feedbackApi, projectsApi, markAllNotificationsRead, hrApi, type Feedback, type FeedbackAccessUser, type FeedbackStatus,
  type CreateFeedbackDto,
  deleteAccount,
} from "./api";
import { invoke } from "@tauri-apps/api/core";
import { useAutoSync } from "./useAutoSync";
import { useUpdater } from "./hooks/useUpdater";

//TEMP
import { check } from "@tauri-apps/plugin-updater";
if (import.meta.env.DEV) {
  (window as unknown as { __checkUpdate?: unknown }).__checkUpdate = check;
}


import { canAccessPage, filterNavLinks } from "./permissions";
import { GrupoNavegacao, ItemNavegacao } from "./casca/NavegacaoLateral";
import { focarTelaQuandoMontar } from "./a11y/foco-tela";
import { AuthScreen } from "./AuthScreen";
import { PageCalendar } from "./PageCalendar";
import { PageFinances } from "./PageFinances";
import { PageReports } from "./PageReports";
import { PageOKR } from "./PageOkr";
import { PageHiring } from "./PageHiring";
import { PagePulse }  from "./Pagepulse";
import type { PainelTarefa } from "./Painel";
import type { TarefaItem } from "./features/todo/todo-page";
import type { ProjetoItem } from "./features/projects/projects-page";


import { montarFinanceiro, type DadosFinanceiro } from "./financeiro-dados";
import { montarPulse, type DadosPulse } from "./pulse-dados";
import { montarRelatorios } from "./relatorios-dados";
import type { EventoCalendario } from "./Calendario";
import type { MensagemInbox } from "./features/inbox/inbox-page";
import { ComposeModal } from "./features/inbox/compose-modal";
import { ForwardModal } from "./features/inbox/forward-modal";
import type { Notificacao, TipoNotificacao } from "./features/notifications/notifications-page";
import type { MembroEquipe, PapelEquipe } from "./features/team/team-page";
import { InviteModal } from "./features/team/invite-modal";
import type { ObjetivoOkr } from "./Okrs";

import type { Comunicado } from "./features/announcements/announcements-page";
import type { PreferenciasSalvas } from "./features/settings/settings-page";
import type { Convite } from "./Gestao";
import type { Relato, AcessoFeedback } from "./Feedback";
import { definirIdiomaAtivo, formatarComFormato } from "./format";
import { mocksAtivos } from "./mocks";
import { guardarIdioma, guardarTema, idiomaSalvo, temaSalvo } from "./preferencias-locais";
import type { Idioma } from "./i18n";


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
  "reports",
  "finances",
  "hiring",
  "pulse",
]);

const telaNova = (pagina: string): boolean => TELAS_NOVAS && TELAS_COM_DADOS_REAIS.has(pagina);

/**
 * Temas escuros do app. O ui-kit usa `data-mb-tema="escuro"` para trocar os
 * próprios tokens, então a lista mora aqui, num lugar só: quem pintar o app
 * de escuro também pinta o kit.
 */

/** Mensagem de erro para o aviso: `unknown` porque qualquer coisa pode ser lançada. */
function mensagemDeErro(erro: unknown, padrao: string): string {
  return erro instanceof Error && erro.message ? erro.message : padrao;
}

/**
 * Uma tela do casco. Só a ativa é montada (#39): com as 16 montadas juntas,
 * escondidas por CSS, nenhuma rota preguiçosa economizaria nada — todas as
 * telas carregariam de uma vez, do mesmo jeito de antes.
 */
function Pagina({ ativa, visitada, children }: { ativa: boolean; visitada: boolean; children: ReactNode }) {
  return (
    <div className={`page${ativa ? " active" : ""}`}>
      {visitada ? <Suspense fallback={<EsqueletoTela />}>{children}</Suspense> : null}
    </div>
  );
}

/**
 * Esqueleto do carregamento com as medidas do conteúdo final (#86): cabeçalho,
 * quatro cartões e um bloco grande. Sem isso a tela pula quando o chunk chega e
 * o ganho de carregar depois vira prejuízo visual.
 */
function EsqueletoTela() {
  const barra = (largura: string | number, altura: number, extra?: React.CSSProperties): React.CSSProperties => ({
    width: largura,
    height: altura,
    borderRadius: 6,
    background: "var(--p-inset, var(--mb-surface-2))",
    ...extra,
  });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }} aria-hidden="true">
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
        <div style={barra(240, 26)} />
        <div style={barra(120, 32, { borderRadius: 8 })} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(215px, 1fr))", gap: 16 }}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} style={{ ...barra("100%", 79), borderRadius: 12 }} />
        ))}
      </div>
      <div style={{ ...barra("100%", 320), borderRadius: 12 }} />
    </div>
  );
}

/**
 * Cada tela num chunk próprio (#39). O `import()` fica numa função nomeada
 * porque o mesmo carregador serve para o `lazy` e para o prefetch do item da
 * sidebar: uma lista só, sem caminho de import duplicado para sair de sincronia.
 */
const carregarPainel = () => import("./Painel");
const carregarTarefas = () => import("./features/todo/todo-page");
const carregarProjetos = () => import("./features/projects/projects-page");
const carregarRelatorios = () => import("./Relatorios");
const carregarFinanceiro = () => import("./Financeiro");
const carregarCalendario = () => import("./Calendario");
const carregarInbox = () => import("./features/inbox/inbox-page");
const carregarNotificacoes = () => import("./features/notifications/notifications-page");
const carregarEquipe = () => import("./features/team/team-page");
const carregarOkrs = () => import("./Okrs");
const carregarPulse = () => import("./PulseEnps");
const carregarComunicados = () => import("./features/announcements/announcements-page");
const carregarPreferencias = () => import("./features/settings/settings-page");
const carregarGestao = () => import("./Gestao");
const carregarFeedback = () => import("./Feedback");
const carregarContratacao = () => import("./Recrutamento");

const Painel = lazy(() => carregarPainel().then((m) => ({ default: m.Painel })));
const TodoPage = lazy(() => carregarTarefas().then((m) => ({ default: m.TodoPage })));
const ProjectsPage = lazy(() => carregarProjetos().then((m) => ({ default: m.ProjectsPage })));
const Relatorios = lazy(() => carregarRelatorios().then((m) => ({ default: m.Relatorios })));
const Financeiro = lazy(() => carregarFinanceiro().then((m) => ({ default: m.Financeiro })));
const Calendario = lazy(() => carregarCalendario().then((m) => ({ default: m.Calendario })));
const InboxPage = lazy(() => carregarInbox().then((m) => ({ default: m.InboxPage })));
const NotificationsPage = lazy(() => carregarNotificacoes().then((m) => ({ default: m.NotificationsPage })));
const TeamPage = lazy(() => carregarEquipe().then((m) => ({ default: m.TeamPage })));
const Okrs = lazy(() => carregarOkrs().then((m) => ({ default: m.Okrs })));
const Pulse = lazy(() => carregarPulse().then((m) => ({ default: m.Pulse })));
const AnnouncementsPage = lazy(() => carregarComunicados().then((m) => ({ default: m.AnnouncementsPage })));
const SettingsPage = lazy(() => carregarPreferencias().then((m) => ({ default: m.SettingsPage })));
const Gestao = lazy(() => carregarGestao().then((m) => ({ default: m.Gestao })));
const TelaFeedback = lazy(() => carregarFeedback().then((m) => ({ default: m.Feedback })));
const Recrutamento = lazy(() => carregarContratacao().then((m) => ({ default: m.Recrutamento })));

/** Prefetch por intenção: passar o mouse ou focar o item já busca o chunk. */
const PREFETCH: Partial<Record<Page, () => Promise<unknown>>> = {
  overview: carregarPainel,
  inbox: carregarInbox,
  todo: carregarTarefas,
  notifications: carregarNotificacoes,
  calendar: carregarCalendario,
  team: carregarEquipe,
  projects: carregarProjetos,
  okr: carregarOkrs,
  reports: carregarRelatorios,
  announcements: carregarComunicados,
  finances: carregarFinanceiro,
  hiring: carregarContratacao,
  pulse: carregarPulse,
  management: carregarGestao,
  feedback: carregarFeedback,
  settings: carregarPreferencias,
};

type Page = "overview" | "inbox" | "todo" | "notifications" | "calendar" | "team" | "projects" | "okr" | "reports" | "announcements" | "settings" | "finances" | "hiring" | "pulse" | "management" | "feedback";
type Role = "admin" | "employee";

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
  // Grupo, não rótulo solto: as opções são botões, e cada um anuncia se está
  // escolhido (#175). `useId` porque o mesmo componente aparece duas vezes no
  // formulário (categoria e prioridade).
  const idRotulo = useId();
  return (
    <div className="mf">
      <span className="mf-label" id={idRotulo}>{label}</span>
      <div
        role="group"
        aria-labelledby={idRotulo}
        style={{
          display: "flex", flexWrap: "wrap", gap: 6, padding: "9px 10px",
          background: "var(--surface-inset)", borderRadius: 10,
          border: "1.5px solid var(--input-border)",
        }}
      >
        {options.map(o => {
          const active = value === o.key;
          return (
            <button
              key={o.key}
              type="button"
              aria-pressed={active}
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
    } catch (e) {
      setSyncStatus("fail");
      setErr("Falha ao criar tarefa. Tente novamente.");
      console.error("[Tasks] Falha ao persistir no banco:", mensagemDeErro(e, "erro desconhecido"));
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
            <label className="mf-label" htmlFor="nova-tarefa-titulo">Título</label>
            <input
              id="nova-tarefa-titulo"
              className="mf-input" type="text" required
              placeholder="Ex: Revisar PRs do sprint #15"
              value={title} onChange={e => setTitle(e.target.value)}
              onKeyDown={e => e.key === "Enter" && handleAdd()}
              autoFocus
            />
          </div>

          {/* Descrição */}
          <div className="mf">
            <label className="mf-label" htmlFor="nova-tarefa-descricao">
              Descrição&nbsp;<span style={{ color: "var(--text4)", fontWeight: 400, textTransform: "none" }}>opcional</span>
            </label>
            <textarea
              id="nova-tarefa-descricao"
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
            <label className="mf-label" htmlFor="nova-tarefa-prazo">
              Data de entrega&nbsp;<span style={{ color: "var(--text4)", fontWeight: 400, textTransform: "none" }}>opcional</span>
            </label>
            <input
              id="nova-tarefa-prazo"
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
                  {formatarComFormato(new Date(date + "T00:00:00"), { day: "numeric", month: "short" })}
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
// ─── SEGURANÇA MODAL ──────────────────────────────────────────────────────────
// ─── INTEGRAÇÕES MODAL ────────────────────────────────────────────────────────
// ─── PAGE: OVERVIEW ───────────────────────────────────────────────────────────
function PageOverview({ user, stats, messages, tasks, activity, taskChart, messageChart, onNav, onNewTask, avatarPhoto }: {
  user: User; stats: Stats; messages: Message[]; tasks: Task[];
  activity: Activity[]; taskChart: TaskChartDay[]; messageChart: MessageChartDay[];
  onNav: (p: Page) => void; onNewTask: () => void; avatarPhoto?: string | null;
}) {
  const [tasksDone, setTasksDone] = useState<Record<string, boolean>>({});
  const now  = new Date();
  const weekday = formatarComFormato(now, { weekday: "long" });
  const dateStr = formatarComFormato(now, { day: "numeric", month: "long", year: "numeric" });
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




// ─── FILTER BAR (shared — a versão com sort mora em features/todo/todo-page.tsx) ─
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

// ─── PAGE: INBOX — ver features/inbox/inbox-page.tsx ────────────────────────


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



// ─── PAGE: EQUIPE ─────────────────────────────────────────────────────────────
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
    } catch (e) { showToast(mensagemDeErro(e, "Erro ao gerar convite"), false); }
    finally { setGenLoading(false); }
  };

  const handleRevoke = async (inv: InviteCode) => {
    try {
      await invitesApi.revoke(inv.code);
      setInvites(prev => prev.map(i => i.code === inv.code ? { ...i, status: "revoked" as const } : i));
      setStats(prev => ({ ...prev, active: Math.max(0, prev.active - 1), revoked: prev.revoked + 1 }));
      showToast(`Código ${inv.code} revogado`);
    } catch (e) { showToast(mensagemDeErro(e, "Erro ao revogar"), false); }
    setRevokeTarget(null);
  };

  const handleRevokeAll = async () => {
    try {
      const res = await invitesApi.revokeAll();
      setInvites(prev => prev.map(i => i.status === "active" ? { ...i, status: "revoked" as const } : i));
      setStats(prev => ({ ...prev, revoked: prev.revoked + prev.active, active: 0 }));
      showToast(res.message ?? "Todos os ativos revogados");
    } catch (e) { showToast(mensagemDeErro(e, "Erro"), false); }
    setRevokeAllOpen(false);
  };

  const handleCleanup = async () => {
    try {
      const res = await invitesApi.cleanup();
      setInvites(prev => prev.filter(i => i.status !== "expired"));
      setStats(prev => ({ ...prev, total: prev.total - prev.expired, expired: 0 }));
      showToast(res.message ?? "Limpeza concluída");
    } catch (e) { showToast(mensagemDeErro(e, "Erro"), false); }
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
    } catch (e) { showToast(mensagemDeErro(e, "Erro"), false); }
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
    formatarComFormato(new Date(d), { day: "2-digit", month: "short", year: "numeric" }) + " " +
    formatarComFormato(new Date(d), { hour: "2-digit", minute: "2-digit" });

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
              Expira: <strong style={{ color: "var(--text3)" }}>{formatarComFormato(new Date(Date.now() + genHours * 3600000), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</strong>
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
              Nova expiração: <strong style={{ color: "var(--text3)" }}>{formatarComFormato(new Date(Date.now() + editHours * 3600000), { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</strong>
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



// ─── MINI SPINNER ─────────────────────────────────────────────────────────────
function Spinner({ sm }: { sm?: boolean }) {
  const s = sm ? 13 : 22;
  return <div style={{ width: s, height: s, border: `${sm ? 1.8 : 2.5}px solid var(--divider)`, borderTopColor: "var(--blue)", borderRadius: "50%", animation: "spin 0.7s linear infinite", flexShrink: 0 }} />;
}

// ─── SESSÕES MODAL (dados reais via API) ──────────────────────────────────────
// ─── IPS CONFIÁVEIS MODAL ─────────────────────────────────────────────────────
// ─── NOTAS DE RH MODAL ────────────────────────────────────────────────────────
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
                {/* Grupo, não rótulo solto: o tipo é escolhido entre botões, e
                    cada um anuncia se está escolhido (#175). */}
                <span className="mf-label" id="fb-tipo">Tipo</span>
                <div className="fb-type-seg" role="group" aria-labelledby="fb-tipo">
                  <button type="button" className={`fb-type-btn${fType === "bug_report" ? " active bug" : ""}`} aria-pressed={fType === "bug_report"} onClick={() => setFType("bug_report")}>
                    <Icon name="bug" size={14} sw={1.5} />Bug
                  </button>
                  <button type="button" className={`fb-type-btn${fType === "suggestion" ? " active sug" : ""}`} aria-pressed={fType === "suggestion"} onClick={() => setFType("suggestion")}>
                    <Icon name="lightbulb" size={14} sw={1.5} />Sugestão
                  </button>
                </div>
              </div>
              {/* título */}
              <div className="mf-field">
                <label className="mf-label" htmlFor="fb-titulo">Título <span className="mf-required" aria-hidden="true">*</span></label>
                <input id="fb-titulo" className="mf-input" required aria-invalid={fError ? true : undefined} aria-describedby={fError ? "fb-erro" : undefined} placeholder={fType === "bug_report" ? "Ex: Botão de salvar não funciona na tela de tarefas" : "Ex: Adicionar filtro por data no calendário"} value={fTitle} onChange={e => setFTitle(e.target.value)} maxLength={300} />
              </div>
              {/* prioridade */}
              <div className="mf-field">
                <span className="mf-label" id="fb-prioridade">Prioridade</span>
                <div className="fb-prio-seg" role="group" aria-labelledby="fb-prioridade">
                  {(["low","medium","high","critical"] as const).map(p => (
                    <button type="button" key={p} className={`fb-prio-btn${fPrio === p ? " active" : ""}`} aria-pressed={fPrio === p} data-prio={p} onClick={() => setFPrio(p)}>
                      {/* A cor do ponto é reforço: o rótulo ao lado é o que
                          diz a prioridade para quem não vê cor. */}
                      <span className="fb-prio-dot" aria-hidden="true" style={{ background: PRIO_LABELS[p].color }} />
                      {PRIO_LABELS[p].label}
                    </button>
                  ))}
                </div>
              </div>
              {/* descrição */}
              <div className="mf-field">
                <label className="mf-label" htmlFor="fb-descricao">Descrição <span className="mf-required" aria-hidden="true">*</span></label>
                <textarea id="fb-descricao" className="mf-input mf-textarea" required aria-invalid={fError ? true : undefined} aria-describedby={fError ? "fb-erro fb-contador" : "fb-contador"} placeholder={fType === "bug_report" ? "Descreva o bug: o que aconteceu, como reproduzir, qual era o comportamento esperado..." : "Descreva sua sugestão: qual problema resolve, como deveria funcionar..."} value={fDesc} onChange={e => setFDesc(e.target.value)} rows={5} maxLength={5000} />
                <div className="mf-counter" id="fb-contador">{fDesc.length} / 5000</div>
              </div>
              {fError && (
                <div className="fb-form-error" role="alert" id="fb-erro">
                  <Icon name="alert-circle" size={14} sw={2} aria-hidden="true" />{fError}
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

// ─── PAGE: PREFERÊNCIAS ───────────────────────────────────────────────────────// Dados pré-carregados que chegam do AuthScreen após o login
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
  const [dark, setDark]         = useState(temaSalvo);
  // Idioma da interface: chega da preferência salva e vale para texto e formato
  // de data/número. Antes só o texto tinha idioma, e a data saía sempre em pt-BR.
  const [idioma, setIdioma]     = useState<Idioma>(idiomaSalvo);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  /**
   * Telas já abertas pelo menos uma vez (#39). A tela carrega na primeira
   * visita e depois fica montada, escondida como antes: trocar de tela e
   * voltar não pode perder filtro, formulário pela metade nem rolagem.
   */
  const [visitadas, setVisitadas] = useState<Set<Page>>(() => new Set<Page>([page]));
  /**
   * Lateral recolhida no desktop (#54). É preferência do usuário e persiste:
   * quem trabalha com a janela estreita não quer recolher de novo a cada
   * abertura. No celular quem manda é `sidebarOpen`, que é a gaveta.
   */
  const [lateralRecolhida, setLateralRecolhida] = useState(() => {
    try {
      return window.localStorage.getItem("inserth:lateral-recolhida") === "1";
    } catch {
      return false;
    }
  });

  const alternarLateral = () => {
    // No celular o mesmo botão fecha a gaveta; no desktop ele recolhe a coluna.
    if (typeof window.matchMedia === "function" && window.matchMedia("(max-width: 980px)").matches) {
      setSidebarOpen(false);
      return;
    }
    setLateralRecolhida((recolhida) => {
      const proxima = !recolhida;
      try {
        window.localStorage.setItem("inserth:lateral-recolhida", proxima ? "1" : "0");
      } catch {
        // Sem localStorage (modo restrito) a preferência vale só nesta sessão.
      }
      return proxima;
    });
  };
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
  const [financeiro, setFinanceiro] = useState<DadosFinanceiro | null>(null);
  /**
   * Estado da tela de financeiro. Antes, sem acesso ou com as três rotas fora
   * do ar, o efeito saía sem setar nada e a tela ficava em "Carregando…" para
   * sempre. Agora cada caso tem seu estado e o de falha oferece tentar de novo.
   */
  const [financeiroEstado, setFinanceiroEstado] = useState<"carregando" | "pronto" | "indisponivel" | "sem_acesso">("carregando");
  /** Muda para refazer a busca quando a pessoa clica em "Tentar de novo". */
  const [tentativaFinanceiro, setTentativaFinanceiro] = useState(0);
  /** Pulse com o que a API devolve: kudos e agregados reais, `null` onde não há fonte. */
  const [pulse, setPulse] = useState<DadosPulse | null>(null);
  const [pulseEstado, setPulseEstado] = useState<"carregando" | "pronto" | "indisponivel">("carregando");
  const [tentativaPulse, setTentativaPulse] = useState(0);
  // IDs marcados como lidos localmente (sincronizado entre PageNotification e badges)
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(new Set());
  const [team, setTeam]               = useState<TeamMember[]>([]);
  const [activity, setActivity]       = useState<Activity[]>([]);
  const [projects, setProjects]       = useState<Project[]>([]);

  // Relatórios sai das mesmas tabelas que as telas usam: tarefas, equipe e
  // projetos. O que não tem fonte no sistema (tempo de ciclo, horas) volta null
  // e a tela mostra "—", nunca número inventado.
  const dadosRelatorios = useMemo(() => montarRelatorios(tasks, team, projects), [tasks, team, projects]);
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
  // Convite de pessoa, aberto pelo botão da tela de equipe (#382).
  const [conviteAberto, setConviteAberto] = useState(false);
  // Compositor da caixa de entrada (#381).
  const [comporAberto, setComporAberto] = useState(false);
  const [respondendo, setRespondendo] = useState<MensagemInbox | null>(null);
  const [encaminhando, setEncaminhando] = useState<MensagemInbox | null>(null);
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
    definirIdiomaAtivo(idioma);
    document.documentElement.lang = idioma === "pt" ? "pt-BR" : idioma;
    // Cópia local: a próxima abertura já sai no idioma certo, antes da API.
    guardarIdioma(idioma);
  }, [idioma]);

  useEffect(() => {
    guardarTema(dark);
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
    // Modo de demonstração: ninguém digita senha. A sessão é aberta com a API
    // de demonstração que o dev server serve; daqui para baixo o caminho é o
    // mesmo de uma sessão restaurada de verdade.
    (async () => {
      if (import.meta.env.VITE_MOCKS === "1") {
        await authApi.login({ email: "demo@inserth.com", password: "demo" }).catch(() => {});
      }
      return authApi.tryRestoreSession();
    })()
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
          // `projects`, `okrs` e `announcements` já vêm tipados da camada de API (#43)
          // com a forma que as telas novas usam. `PreloadedData` ainda fala a forma
          // antiga, das telas que vão sair do repositório — o cast morre com elas.
          handleLogin({
            user: userData,
            stats: stats as Stats,
            messages: messages ?? [],
            tasks: tasks ?? [],
            notifications: notifications ?? [],
            team: team ?? [],
            activity: activity ?? [],
            projects: (projects ?? []) as unknown as Project[],
            okrs: (okrs ?? []) as unknown as OKR[],
            announcements: (announcements ?? []) as unknown as Announcement[],
          });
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

  // Toda tela aberta entra em `visitadas` e passa a ficar montada.
  useEffect(() => {
    setVisitadas((anteriores) => (anteriores.has(page) ? anteriores : new Set(anteriores).add(page)));
  }, [page]);

  const nav = useCallback((p: Page) => {
    const safeRole: RoleName = ROLE_META[roleName] ? roleName : "employee";
    if (!canAccessPage(safeRole, p)) return;
    setPage(p);
    setSidebarOpen(false);
  }, [roleName]);

  /**
   * Foco na troca de tela (#170): quem navega por teclado ou leitor de tela
   * precisa saber que a tela mudou. O foco vai para o título da tela nova e não
   * fica preso no item da lateral. A tela de entrada não rouba o foco de quem
   * acabou de fazer login.
   */
  const primeiraTela = useRef(true);
  useEffect(() => {
    if (primeiraTela.current) {
      primeiraTela.current = false;
      return;
    }
    return focarTelaQuandoMontar();
  }, [page]);

  // Badge count: isNew da API E ainda não marcado como lido localmente
  const notifCount = notifications.filter(n => n.isNew && !readNotifIds.has(n.id)).length;

  const handleAddTask = (task: Task) => {
    // task já é a resposta real da API (UUID do banco) — sem otimista, sem duplicata
    setTasks(p => [task, ...p]);
    setStats(p => p ? { ...p, todo: p.todo + 1, todoPending: p.todoPending + 1 } : p);
  };

  /**
   * Salvar o perfil pela tela nova. `PATCH /users/:id` é a rota que existe (a
   * `PATCH /users/me` do `updateProfile` antigo não está no controller), e o
   * servidor devolve o usuário atualizado — usamos a resposta, não o rascunho.
   */
  const handleSalvarPerfil = async (perfil: { nome: string; departamento: string }) => {
    const uid = userRef.current?.id;
    if (!uid) throw new Error("Sessão sem usuário. Entre de novo.");
    const atualizado = await usersApi.updateProfile(uid, { name: perfil.nome, dept: perfil.departamento });
    setUser((p) => (p ? { ...p, name: atualizado.name ?? perfil.nome, dept: atualizado.dept ?? perfil.departamento } : p));
  };

  /** 2FA pela tela nova: mesmas três rotas da tela antiga. */
  const handleIniciar2FA = () => authApi.setup2FA();
  const handleAtivar2FA = async (codigo: string) => {
    await authApi.enable2FA(codigo);
    setUser((p) => (p ? { ...p, twoFactorEnabled: true } : p));
  };
  const handleDesativar2FA = async (codigo: string) => {
    await authApi.disable2FA(codigo);
    setUser((p) => (p ? { ...p, twoFactorEnabled: false } : p));
  };

  /** Trocar a senha pela tela nova: mesma rota da tela antiga (`PATCH /auth/change-password`). */
  const handleAlterarSenha = async (dados: { senhaAtual: string; novaSenha: string }) => {
    await authApi.changePassword({ currentPassword: dados.senhaAtual, newPassword: dados.novaSenha });
  };

  /**
   * Excluir a conta pela tela nova: `DELETE /users/me` (rota criada na #399) e,
   * só depois do sucesso, a sessão local some. Se a API falhar, o erro sobe
   * para o modal e o usuário continua logado.
   */
  const handleExcluirConta = async () => {
    await deleteAccount();
    setAuthed(false);
    setUser(null);
    setStats(null);
    setPage("overview");
  };

  const handleLogout = () => {
    TokenStore.clearTokens();
    TokenStore.setRememberMe(false);
    setAuthed(false); setUser(null); setStats(null); setPage("overview");
  };

  /** Concluir e reabrir tarefa: `PATCH /tasks/:id` com `done`; a resposta manda no estado. */
  const handleConcluirTarefa = (tarefa: TarefaItem) =>
    toggleTask(tarefa.id, true).then((atualizada) =>
      setTasks((lista) => lista.map((item) => (item.id === atualizada.id ? atualizada : item))),
    );

  const handleReabrirTarefa = (tarefa: TarefaItem) =>
    toggleTask(tarefa.id, false).then((atualizada) =>
      setTasks((lista) => lista.map((item) => (item.id === atualizada.id ? atualizada : item))),
    );

  /**
   * Financeiro com dado real. As três rotas já existiam (`/finances/overview`,
   * `/health`, `/payroll`) e alimentavam a tela antiga; a tela nova vivia de
   * fixture. Só busca para quem tem `view:finance_reports`.
   */
  useEffect(() => {
    const papel = user?.roleName as RoleName | undefined;
    if (!authed || !papel) return;
    if (!hasPermission(papel, "view:finance_reports")) {
      setFinanceiroEstado("sem_acesso");
      return;
    }
    let vivo = true;
    Promise.all([
      financeApi.getOverview().catch(() => null),
      financeApi.getHealth().catch(() => null),
      financeApi.getTeamPayroll().catch(() => null),
    ]).then(([overview, saude, folha]) => {
      if (!vivo) return;
      // Só considera carregado se ao menos uma rota respondeu: três falhas é
      // servidor fora do ar, e aí a tela não deve mostrar zeros como verdade —
      // nem pode continuar dizendo "Carregando…" indefinidamente.
      if (!overview && !saude && !folha) {
        setFinanceiroEstado("indisponivel");
        return;
      }
      setFinanceiro(montarFinanceiro(overview, saude, folha));
      setFinanceiroEstado("pronto");
    });
    return () => {
      vivo = false;
    };
  }, [authed, user?.roleName, tentativaFinanceiro]);

  /**
   * Pulse com dado real: `/hr/pulse` entrega os kudos do mês e os agregados.
   * Quando a rota falha a tela diz que não deu para carregar, em vez de mostrar
   * exemplo como se fosse dado da empresa.
   */
  useEffect(() => {
    if (!authed) return;
    let vivo = true;
    hrApi
      .getPulse()
      .then((dados) => {
        if (!vivo) return;
        setPulse(montarPulse(dados));
        setPulseEstado("pronto");
      })
      .catch(() => {
        if (vivo) setPulseEstado("indisponivel");
      });
    return () => {
      vivo = false;
    };
  }, [authed, tentativaPulse]);

  /** Marcar todas as mensagens como lidas: `POST /messages/read-all`, e recarrega a caixa. */
  const handleMarcarTodasMensagens = async () => {
    try {
      await messagesApi.markAllRead();
      const lista = await messagesApi.getInbox();
      if (Array.isArray(lista)) setInboxMessages(lista);
    } catch {
      // Sem rede a lista fica como está; o próximo carregamento sincroniza.
    }
  };

  /** Marcar todas as notificações como lidas: `PATCH /notifications/read-all`. */
  const handleMarcarTodasNotificacoes = () => {
    setNotifications((p) => p.map((n) => ({ ...n, read: true })));
    markAllNotificationsRead().catch(() => {
      // Se a API recusar, o próximo carregamento devolve o estado real.
      fetchNotifications()
        .then((lista) => setNotifications(Array.isArray(lista) ? lista : []))
        .catch(() => undefined);
    });
  };

  /** Excluir projeto: `DELETE /projects/:id`; o cartão só sai depois da resposta. */
  const handleExcluirProjeto = async (projeto: { id: string }) => {
    await projectsApi.remove(projeto.id);
    setProjects((p) => p.filter((item) => item.id !== projeto.id));
  };

  /** Excluir tarefa: `DELETE /tasks/:id`; a linha sai da lista só depois do sucesso. */
  const handleExcluirTarefa = async (tarefa: TarefaItem) => {
    await deleteTask(tarefa.id);
    setTasks((p) => p.filter((t) => t.id !== tarefa.id));
  };

  /** Salvar da tela de configurações: manda o que a tela tem para a API. */
  const handleSalvarPreferencias = async (prefs: PreferenciasSalvas) => {
    // Aplica antes de salvar: a tela responde na hora, e a API confirma depois.
    setIdioma(prefs.idioma);
    await preferencesApi.update({
      dark: prefs.tema === "escuro",
      lang: prefs.idioma,
      compact: prefs.densidade === "compacta",
      notifPush: prefs.notificacoes.push,
      notifEmail: prefs.notificacoes.email,
      notifTasks: prefs.notificacoes.tarefas,
      notifTeam: prefs.notificacoes.equipe,
      dataShare: prefs.compartilharDados,
      analytics: prefs.analytics,
    });
  };

  /** Exportar meus dados: mesmo JSON que a tela antiga baixava. */
  const handleExportarDados = async () => {
    const me = await authApi.me().catch(() => null);
    const sessoes = await authApi.getSessions().catch(() => []);
    const dados = {
      exportedAt: new Date().toISOString(),
      profile: {
        id: user?.id, name: me?.name ?? user?.name, email: me?.email ?? user?.email ?? "",
        dept: me?.dept ?? user?.dept, roleName: safeRoleName,
        createdAt: me?.createdAt ?? null, lastLoginAt: me?.lastLoginAt ?? null,
        twoFactorEnabled: me?.twoFactorEnabled ?? user?.twoFactorEnabled,
      },
      sessions: (sessoes as ApiSession[]).map((s) => ({ id: s.id, browser: s.browser, os: s.os, ip: s.ip, location: s.location, lastUsed: s.lastUsed, current: s.current })),
    };
    const blob = new Blob([JSON.stringify(dados, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `monitorboard-dados-${(user?.name ?? "conta").replace(/\s+/g, "-").toLowerCase()}-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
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

  /**
   * Preferências salvas: o idioma vale desde a primeira tela.
   *
   * Antes o idioma só existia na tela de Configurações: o app abria em português
   * mesmo para quem tinha escolhido inglês, e a data saía em pt-BR até a pessoa
   * entrar nas preferências de novo.
   */
  useEffect(() => {
    if (!authed) return;
    let vivo = true;
    preferencesApi
      .get()
      .then(({ preferences }) => {
        if (!vivo) return;
        const salvo = preferences?.lang;
        if (salvo === "pt" || salvo === "en" || salvo === "es") setIdioma(salvo);

        // O tema só entra quando existe: o JSON de preferências nasce vazio e a
        // tela de Configurações é quem grava `dark`. Ausente quer dizer "nunca
        // escolheu", e aí vale o padrão do app (escuro), não um padrão do servidor.
        if (typeof preferences?.dark === "boolean") setDark(preferences.dark);
      })
      .catch(() => undefined);
    return () => {
      vivo = false;
    };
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
      remetenteId: m.sender?.id,
      iniciais: m.sender?.initials ?? "",
      assunto: m.subject,
      contexto: m.sender ? `${m.subject.includes("API") ? "API em Rust" : "Conversa"} · conversa com 2 pessoas` : undefined,
      // A prévia é texto puro: a marcação de negrito da conversa não aparece aqui.
      previa: m.body.replace(/\*\*/g, "").slice(0, 120),
      corpo: m.body,
      quando: m.time,
      pasta: pasta(m),
      naoLida: m.unread,
      favorita: m.starred,
    })) as MensagemInbox[];
  })();

/** "Q4 2026" vira "out – dez 2026": é como o mockup escreve o trimestre na faixa. */
function rotuloTrimestre(trimestre: string, ano: number): string {
  const MESES: Record<string, string> = { Q1: "jan – mar", Q2: "abr – jun", Q3: "jul – set", Q4: "out – dez" };
  const meses = MESES[trimestre];
  return meses ? `${meses} ${ano}` : `${trimestre} ${ano}`.trim();
}

/** "2026-12-28" vira "28 dez", sem passar por fuso: a data é do calendário.
 *  O mês sai do idioma ativo (formatarComFormato), não de uma lista fixa em
 *  português; por isso a coluna não precisa mais cortar o ano por regex. */
function prazoDoProjeto(iso: string | null | undefined): string {
  if (!iso) return "—";
  const data = new Date(`${iso.split("T")[0]}T12:00:00`);
  if (Number.isNaN(data.getTime())) return "—";
  return formatarComFormato(data, { day: "numeric", month: "short" })
    .replace(".", "")
    .replace(" de ", " ");
}

/** "2026-12-26T18:20" vira "26 dez · 18:20", como o mockup escreve. */
function quandoDoComunicado(iso: string | null | undefined): string {
  if (!iso) return "—";
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "—";
  const dia = formatarComFormato(data, { day: "2-digit", month: "short" })
    .replace(".", "")
    .replace(" de ", " ");
  const temHora = iso.includes("T");
  return temHora ? `${dia} · ${formatarComFormato(data, { hour: "2-digit", minute: "2-digit" })}` : dia;
}

  const dadosReaisDeAgenda = (() => {
    const hoje = new Date();
    const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}`;
    const hojeIso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;

    return {
      objetivos: _okrs.map((o) => ({
        id: o.id,
        titulo: o.title,
        descricao: o.description ?? "",
        trimestre: rotuloTrimestre(o.quarter ?? "", o.year ?? 0),
        dono: (o as unknown as { owner?: string }).owner ?? "—",
        progresso: o.progress,
        estado: o.progress >= 100 ? "concluido" : o.progress < 40 ? "risco" : "andamento",
        resultados: ((o as unknown as { keyResults?: { id: string; label: string; note?: string; pct: number }[] }).keyResults ?? []).map(
          (k) => ({ id: k.id, rotulo: k.label, nota: k.note, atual: k.pct, alvo: 100, progresso: k.pct }),
        ),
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
      comunicados: announcements.map((a) => {
        const extra = a as unknown as { body?: string; status?: string; reads?: number; comments?: number };
        return {
          id: a.id,
          titulo: a.title,
          autor: a.author,
          area: "—",
          etiqueta: a.tag,
          estado: (extra.status ?? "publicado") as Comunicado["estado"],
          quando: quandoDoComunicado(a.date),
          leitura: -1,
          fixado: a.pinned,
          corpo: extra.body,
          leituras: extra.reads,
          comentarios: extra.comments,
        };
      }) as Comunicado[],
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
      projetos: projects.map((p) => {
        // Contagem real de tarefas do projeto: total e concluídas. Sem tarefa
        // nenhuma, o campo fica indefinido e a tela mostra "—".
        const doProjeto = tasks.filter((t) => t.projectId === p.id);
        return {
          id: p.id,
          nome: p.name,
          cliente: p.status || "—",
          progresso: p.progress,
          status: statusProjeto(p.status),
          prazo: prazoDoProjeto(p.deadline),
          equipe: p.team ?? [],
          dono: (p as unknown as { owner?: string }).owner,
          // As fixtures trazem a contagem do mockup; sem ela, conta as tarefas reais.
          tarefas:
            (() => {
              const contagem = (p as unknown as { tasks?: { done: number; total: number } }).tasks;
              return contagem ? { feitas: contagem.done, total: contagem.total } : undefined;
            })() ??
            (doProjeto.length > 0
              ? { feitas: doProjeto.filter((t) => t.done || t.status === "done").length, total: doProjeto.length }
              : undefined),
        };
      }) as ProjetoItem[],
      membros: team.map((m) => ({
        id: m.id,
        nome: m.name,
        iniciais: m.initials,
        cargo: m.role,
        departamento: m.dept,
        papel: (m as unknown as { acesso?: PapelEquipe }).acesso ?? papelEquipe(m.role),
        email: "",
        ultimoAcesso: (m as unknown as { ultimoLogin?: string }).ultimoLogin ?? (m.status === "online" ? "agora" : "—"),
        online: m.status === "online",
        situacao: "ativo",
      })) as MembroEquipe[],
      notificacoes: notifications.map((n) => {
        const extra = n as unknown as { kind?: string; group?: string; iconColor?: string };
        return {
          id: n.id,
          tipo: tipoNotificacao(n.icon, n.title),
          titulo: n.title,
          corpo: n.body,
          quando: n.time,
          grupo: extra.group ?? grupoDe(n.time),
          lida: !n.isNew,
          mencao: extra.kind === "mencao",
          atribuida: extra.kind === "atribuida",
          icone: n.icon,
          cor: extra.iconColor,
        };
      }) as Notificacao[],
    };
  })();

  const dadosReaisDoPainel = (() => {
    const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
    const hoje = new Date();
    const chaveDia = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    // Comparar dias por instante do começo do dia: a chave em texto acima serve
    // de identidade, não de ordem ("2026-11-5" ordena errado contra "2026-9-20").
    const inicioDoDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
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
        // Atrasada é vencida e aberta, comparando o dia do prazo com hoje: a
        // tarefa que vence hoje ainda não está atrasada.
        atrasada:
          !t.done && t.status !== "done" && !!t.dueDate && !Number.isNaN(new Date(t.dueDate).getTime())
            ? inicioDoDia(new Date(t.dueDate)) < inicioDoDia(hoje)
            : false,
        concluidaEm: t.completedAt ?? null,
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
      <InviteModal aberto={conviteAberto} aoFechar={() => setConviteAberto(false)} />
      <ForwardModal
        aberto={encaminhando !== null}
        aoFechar={() => setEncaminhando(null)}
        mensagem={encaminhando ? { id: encaminhando.id, assunto: encaminhando.assunto, remetente: encaminhando.remetente } : null}
        pessoas={team.map((m) => ({ id: m.id, name: m.name }))}
        aoEncaminhar={async (mensagemId, destinatarioId, nota) => {
          await messagesApi.forward(mensagemId, { recipientId: destinatarioId, note: nota });
          const lista = await messagesApi.getInbox().catch(() => null);
          if (lista) setInboxMessages(Array.isArray(lista) ? lista : []);
        }}
      />
      <ComposeModal
        aberto={comporAberto || respondendo !== null}
        aoFechar={() => {
          setComporAberto(false);
          setRespondendo(null);
        }}
        pessoas={team.map((m) => ({ id: m.id, name: m.name }))}
        podeTransmitir={safeRoleName === "owner" || safeRoleName === "admin"}
        destinatarioInicial={respondendo?.remetenteId ?? ""}
        assuntoInicial={respondendo ? (respondendo.assunto.startsWith("Re:") ? respondendo.assunto : `Re: ${respondendo.assunto}`) : ""}
        corpoInicial={respondendo ? `\n\n---\n${respondendo.remetente} escreveu:\n${respondendo.corpo}` : ""}
        aoEnviar={() => {
          messagesApi
            .getInbox()
            .then((lista) => setInboxMessages(Array.isArray(lista) ? lista : []))
            .catch(() => undefined);
        }}
      />

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <div className="app">
        {/* Primeiro foco do documento: pula a lateral inteira (#170). */}
        <a className="casca-pular" href="#conteudo">
          Pular para o conteúdo
        </a>
        <div className="casca-faixa" data-tauri-drag-region>
          <button aria-label="Minimizar" tabIndex={-1} onClick={() => acaoJanela("minimize")}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M2 6h8"/></svg></button>
          <button aria-label="Maximizar" tabIndex={-1} onClick={() => acaoJanela("toggleMaximize")}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="2.4" y="2.4" width="7.2" height="7.2" rx="1.2"/></svg></button>
          <button aria-label="Fechar" className="casca-fechar" tabIndex={-1} onClick={() => acaoJanela("close")}><svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M3 3l6 6M9 3l-6 6"/></svg></button>
        </div>

        <aside className={`sidebar${sidebarOpen ? " sidebar-open" : ""}${lateralRecolhida ? " sidebar-recolhida" : ""}`}>
          <div className="sidebar-top">
            <div className="logo-area">
              <div className="logo-mark">
                <img src="/logo-preto.png" className="splash-logo-light" alt="Inserth" />
                <img src="/logo-branco.png" className="splash-logo-dark"  alt="Inserth" />
              </div>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
                <button
                  className="casca-icone-topo"
                  aria-label={lateralRecolhida ? "Expandir menu" : "Recolher menu"}
                  aria-expanded={!lateralRecolhida}
                  onClick={alternarLateral}
                >
                  <IconeAlternarSidebar aberto={!lateralRecolhida} size={17} />
                </button>
              </span>
            </div>

            <label className="casca-busca">
              <Icon name="search" size={14} sw={1.6} />
              {/* O rótulo visível é o ícone: sem nome acessível o campo fica
                  mudo para leitor de tela, e o placeholder some ao digitar. */}
              <input type="text" placeholder="Buscar" aria-label="Buscar" />
              <span className="casca-atalho" aria-hidden="true">⌘K</span>
            </label>

            <GrupoNavegacao rotulo="Navegação principal">
              {navLinks.map(l => (
                <ItemNavegacao
                  key={l.page}
                  rotulo={l.label}
                  icone={<Icon name={l.icon} size={23} sw={1.75} filled />}
                  ativo={page === l.page}
                  contador={l.count}
                  classeContador={l.countClass}
                  aoAbrir={() => nav(l.page)}
                  aoPreaquecer={() => void PREFETCH[l.page]?.()}
                />
              ))}
            </GrupoNavegacao>
          </div>

          <div className="sidebar-bottom">
            <GrupoNavegacao rotulo="Conta">
              <ItemNavegacao
                rotulo="Configurações"
                icone={<Icon name="settings" size={15} sw={1.6} filled />}
                ativo={page === "settings"}
                aoAbrir={() => nav("settings")}
                aoPreaquecer={() => void PREFETCH.settings?.()}
              />
            </GrupoNavegacao>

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

        <main id="conteudo" className="main" tabIndex={-1}>
          <div className="content content--faixa-cheia">
            <Pagina ativa={page === "overview"} visitada={visitadas.has("overview")}>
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
            </Pagina>
            <Pagina ativa={page === "inbox"} visitada={visitadas.has("inbox")}>
              <InboxPage
                mensagens={dadosReaisDoInbox}
                aoEscrever={() => setComporAberto(true)}
                aoResponder={(m) => setRespondendo(m)}
                aoEncaminhar={(m) => setEncaminhando(m)}
                aoMarcarTodasLidas={handleMarcarTodasMensagens}
                nomeDoUsuario={user?.name}
              />
            </Pagina>
            <Pagina ativa={page === "todo"} visitada={visitadas.has("todo")}>
              <TodoPage
                tarefas={dadosReaisDoPainel.tarefasTela}
                aoCriar={() => setNewTaskOpen(true)}
                aoConcluir={handleConcluirTarefa}
                aoReabrir={handleReabrirTarefa}
                aoExcluir={handleExcluirTarefa}
              />
            </Pagina>
            <Pagina ativa={page === "notifications"} visitada={visitadas.has("notifications")}>
              <NotificationsPage
                notificacoes={dadosReaisDeListas.notificacoes}
                aoMarcarTodas={handleMarcarTodasNotificacoes}
              />
            </Pagina>
            <Pagina ativa={page === "calendar"} visitada={visitadas.has("calendar")}>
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
            </Pagina>
            <Pagina ativa={page === "team"} visitada={visitadas.has("team")}>
              <TeamPage membros={dadosReaisDeListas.membros} tarefas={tasks} aoConvidar={() => setConviteAberto(true)} />
            </Pagina>
            <Pagina ativa={page === "projects"} visitada={visitadas.has("projects")}>
              <ProjectsPage projetos={dadosReaisDeListas.projetos} aoExcluir={handleExcluirProjeto} />
            </Pagina>
            <Pagina ativa={page === "okr"} visitada={visitadas.has("okr")}>
              {telaNova("okr") ? (
                <Okrs
                  objetivos={dadosReaisDeAgenda.objetivos}
                  trimestreAtual={dadosReaisDeAgenda.objetivos[0]?.trimestre}
                  // O cartão de check-in da referência só aparece com dado: o
                  // sistema ainda não guarda check-in, então em produção ele não
                  // entra. No modo de demonstração vem com os números do mockup.
                  checkin={
                    mocksAtivos()
                      ? {
                          data: formatarComFormato(new Date(), { day: "numeric", month: "short" }).replace(".", "").replace(" de ", " "),
                          atualizados: 6,
                          total: 10,
                          pendentes: ["Rafael Lima", "Carla Nunes"],
                        }
                      : undefined
                  }
                />
              ) : (
                <PageOKR canManage={hasPermission(safeRoleName, "create:okr")} />
              )}
            </Pagina>
            <Pagina ativa={page === "reports"} visitada={visitadas.has("reports")}>
              {telaNova("reports") ? <Relatorios {...dadosRelatorios} onAbrirQuadro={() => setPage("projects")} /> : <PageReports />}
            </Pagina>
            <Pagina ativa={page === "announcements"} visitada={visitadas.has("announcements")}>
              <AnnouncementsPage comunicados={dadosReaisDeAgenda.comunicados} />
            </Pagina>
            <Pagina ativa={page === "finances"} visitada={visitadas.has("finances")}>
              {telaNova("finances") ? (
                financeiro ? (
                  <Financeiro {...financeiro} />
                ) : (
                  <div
                    role="status"
                    style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}
                  >
                    {financeiroEstado === "sem_acesso" ? (
                      "Seu cargo não tem acesso aos relatórios financeiros."
                    ) : financeiroEstado === "indisponivel" ? (
                      <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                        Não foi possível carregar o financeiro agora. Os números aparecem quando a API responder.
                        <button
                          type="button"
                          onClick={() => {
                            setFinanceiroEstado("carregando");
                            setTentativaFinanceiro((n) => n + 1);
                          }}
                          style={{
                            height: 30,
                            padding: "0 12px",
                            borderRadius: 8,
                            border: "1px solid var(--p-linha, var(--mb-border))",
                            background: "var(--p-painel, var(--mb-surface))",
                            color: "var(--mb-text)",
                            fontSize: 12.5,
                            cursor: "pointer",
                          }}
                        >
                          Tentar de novo
                        </button>
                      </span>
                    ) : (
                      "Carregando o financeiro…"
                    )}
                  </div>
                )
              ) : (
                <PageFinances />
              )}
            </Pagina>
            <Pagina ativa={page === "hiring"} visitada={visitadas.has("hiring")}>
              {telaNova("hiring") ? (
                /*
                 * Não existe módulo de contratação no backend (#419). A tela
                 * roda com o conteúdo de demonstração da referência, com o
                 * rótulo "dados de demonstração" na faixa.
                 */
                <Recrutamento />
              ) : (
                <PageHiring canManage={hasPermission(safeRoleName, "invite:member")} />
              )}
            </Pagina>
            <Pagina ativa={page === "pulse"} visitada={visitadas.has("pulse")}>
              {telaNova("pulse") ? (
                pulse ? (
                  <Pulse demonstracao={!pulse} />
                ) : (
                  <div role="status" style={{ padding: "28px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                    {pulseEstado === "indisponivel" ? (
                      <span style={{ display: "inline-flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
                        Não foi possível carregar o Pulse agora. Os reconhecimentos aparecem quando a API responder.
                        <button
                          type="button"
                          onClick={() => {
                            setPulseEstado("carregando");
                            setTentativaPulse((n) => n + 1);
                          }}
                          style={{
                            height: 30,
                            padding: "0 12px",
                            borderRadius: 8,
                            border: "1px solid var(--p-linha, var(--mb-border))",
                            background: "var(--p-painel, var(--mb-surface))",
                            color: "var(--mb-text)",
                            fontSize: 12.5,
                            cursor: "pointer",
                          }}
                        >
                          Tentar de novo
                        </button>
                      </span>
                    ) : (
                      "Carregando o Pulse…"
                    )}
                  </div>
                )
              ) : (
                <PagePulse team={team} activity={activity} tasks={tasks} />
              )}
            </Pagina>
            <Pagina ativa={page === "management"} visitada={visitadas.has("management")}>
              {telaNova("management") ? <Gestao membros={dadosReaisDeListas.membros} convites={dadosReaisDeConvites} /> : <PageManagement currentUserRoleName={safeRoleName} />}
            </Pagina>
            <Pagina ativa={page === "feedback"} visitada={visitadas.has("feedback")}>
              {telaNova("feedback") ? <TelaFeedback relatos={dadosReaisDoFeedback.relatos} acessos={dadosReaisDoFeedback.acessos} /> : <PageFeedback isOwner={feedbackAccess?.isOwner ?? false} currentUserId={user.id} />}
            </Pagina>
            <Pagina ativa={page === "settings"} visitada={visitadas.has("settings")}>
              <SettingsPage
                  idioma={idioma}
                  aoSair={handleLogout}
                  foto={avatarPhoto}
                  aoTrocarFoto={handleAvatarPhoto}
                  versao={updaterState.currentVersion}
                  atualizacao={{
                    verificando: updaterState.checking,
                    instalando: updaterState.downloading,
                    disponivel: updaterState.available,
                    verificado: updaterState.checked,
                    novaVersao: updaterState.newVersion,
                    erro: updaterState.error,
                  }}
                  aoVerificarAtualizacao={() => void checkForUpdates()}
                  aoInstalarAtualizacao={() => void downloadAndInstall()}
                  aoSalvarPerfil={handleSalvarPerfil}
                  aoAlterarSenha={handleAlterarSenha}
                  doisFatores={user.twoFactorEnabled}
                  aoIniciar2FA={handleIniciar2FA}
                  aoAtivar2FA={handleAtivar2FA}
                  aoDesativar2FA={handleDesativar2FA}
                  aoCarregarSessoes={() => authApi.getSessions()}
                  aoEncerrarSessao={async (id) => {
                    await authApi.revokeSession(id);
                  }}
                  aoEncerrarTodasSessoes={async () => {
                    await authApi.revokeAllSessions();
                  }}
                  aoExcluirConta={handleExcluirConta}
                  aoSalvar={handleSalvarPreferencias}
                  aoExportar={handleExportarDados}
                  nome={user.name}
                  email={user.email}
                  cargo={user.roleName === "admin" ? "Administrador" : user.roleName === "manager" ? "Gestor" : "Colaborador"}
                  area={user.dept}
                  tema={dark ? "escuro" : "claro"}
                />
            </Pagina>
          </div>
        </main>
      </div>
    </>
  );
}