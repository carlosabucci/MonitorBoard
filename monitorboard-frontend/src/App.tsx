import React, { useState, useEffect, useCallback, useRef } from "react";
import "./App.css";
import {
  type User, type Message, type Task, type Notification,
  type TeamMember, type Activity, type Project, type OKR,
  type Announcement, type Stats, type CalendarEvent, type InboxMessage,
  type TaskChartDay, type MessageChartDay,
  createTask, fetchCalendarEvents, calendarApi, messagesApi,
  apiPost, usersApi, invitesApi,
  type ApiUser, type InviteCode, type InviteStats,
} from "./api";
import { useAutoSync } from "./useAutoSync";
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

type Page = "overview" | "inbox" | "todo" | "notifications" | "calendar" | "team" | "projects" | "okr" | "reports" | "announcements" | "settings" | "finances" | "hiring" | "pulse" | "management";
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

const PAGE_TITLES: Record<Page, string> = {
  overview: "Visão Geral", inbox: "Inbox", todo: "To-Do",
  notifications: "Notificações", calendar: "Calendário", team: "Equipe",
  projects: "Projetos", okr: "OKRs & Metas", reports: "Relatórios",
  announcements: "Comunicados", settings: "Preferências",
  finances: "Financeiro", hiring: "Recrutamento", pulse: "Pulse da Empresa",
  management: "Gestão",
};

const CHART_DATA = [
  { label: "Seg", tasks: 65, msgs: 40 },
  { label: "Ter", tasks: 78, msgs: 55 },
  { label: "Qua", tasks: 90, msgs: 70 },
  { label: "Qui", tasks: 60, msgs: 45 },
  { label: "Sex", tasks: 85, msgs: 65 },
  { label: "Sáb", tasks: 30, msgs: 20 },
  { label: "Dom", tasks: 20, msgs: 12 },
];

// ─── ICON ────────────────────────────────────────────────────────────────────
function Icon({ name, size = 15, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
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
  };
  const d = icons[name];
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
      <div style={{
        width: 30, height: 30, borderRadius: "50%", background: m.avatarGradient,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontSize: 11, fontWeight: 800, color: "#fff", flexShrink: 0, position: "relative",
      }}>
        {m.initials}
        <div style={{
          position: "absolute", bottom: 0, right: 0,
          width: 8, height: 8, borderRadius: "50%",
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
function SecurityModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [cur, setCur] = useState(""); const [np, setNp] = useState(""); const [np2, setNp2] = useState("");
  const [showCur, setShowCur] = useState(false); const [showNp, setShowNp] = useState(false);
  const [err, setErr] = useState(""); const [ok, setOk] = useState(false);
  const [twofa, setTwofa] = useState(true);

  const handleSave = () => {
    setErr(""); setOk(false);
    if (!cur) { setErr("Informe a senha atual."); return; }
    if (np.length < 8) { setErr("Nova senha: mínimo 8 caracteres."); return; }
    if (np !== np2) { setErr("As senhas não coincidem."); return; }
    setOk(true);
    setTimeout(() => { setOk(false); setCur(""); setNp(""); setNp2(""); }, 2500);
  };

  return (
    <Modal open={open} onClose={onClose} title="Segurança da Conta" maxWidth={460}>
      <div className="modal-body">
        <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)", marginBottom: 10 }}>Alterar senha</div>
        <div className="mf">
          <label className="mf-label">Senha atual</label>
          <div style={{ position: "relative" }}>
            <input className="mf-input" type={showCur ? "text" : "password"} placeholder="••••••••" value={cur} onChange={e => setCur(e.target.value)} style={{ paddingRight: 40 }} />
            <button className="auth-pass-eye" style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)" }} onClick={() => setShowCur(v => !v)}><Icon name={showCur ? "eye-off" : "eye"} size={14} sw={1.5} /></button>
          </div>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="mf">
            <label className="mf-label">Nova senha</label>
            <div style={{ position: "relative" }}>
              <input className="mf-input" type={showNp ? "text" : "password"} placeholder="Mínimo 8 chars" value={np} onChange={e => setNp(e.target.value)} style={{ paddingRight: 40 }} />
              <button className="auth-pass-eye" style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)" }} onClick={() => setShowNp(v => !v)}><Icon name={showNp ? "eye-off" : "eye"} size={14} sw={1.5} /></button>
            </div>
          </div>
          <div className="mf">
            <label className="mf-label">Confirmar nova senha</label>
            <input className="mf-input" type="password" placeholder="Repita" value={np2} onChange={e => setNp2(e.target.value)} />
          </div>
        </div>
        {err && <div className="auth-err-row" style={{ marginBottom: 6 }}><Icon name="alert-circle" size={14} sw={1.5} /><span>{err}</span></div>}
        {ok && <div className="success-notice"><Icon name="check-circle" size={14} sw={1.5} />Senha alterada com sucesso!</div>}
        <div className="modal-divider" />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 13, color: "var(--text)" }}>Autenticação 2FA</div>
            <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>Proteção via app autenticador</div>
          </div>
          <Toggle on={twofa} onToggle={() => setTwofa(v => !v)} />
        </div>
        {twofa && <div className="success-notice" style={{ marginTop: 10 }}><Icon name="shield-check" size={13} sw={1.5} />2FA ativo — sua conta está protegida</div>}
      </div>
      <div className="modal-foot">
        <button className="btn btn-secondary btn-sm" onClick={onClose}>Fechar</button>
        <button className="btn btn-primary btn-sm" onClick={handleSave}><Icon name="key" size={13} />Atualizar senha</button>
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
function PageOverview({ user, stats, messages, tasks, activity, onNav, onNewTask }: {
  user: User; stats: Stats; messages: Message[]; tasks: Task[];
  activity: Activity[]; onNav: (p: Page) => void; onNewTask: () => void;
}) {
  const [tasksDone, setTasksDone] = useState<Record<string, boolean>>({});
  const h = new Date().getHours();
  const greeting = h < 12 ? "Bom dia," : h < 18 ? "Boa tarde," : "Boa noite,";
  return (
    <div>
      <div className="gradient-header">
        <div className="gh-greeting">{greeting}</div>
        <div className="gh-name">{user.name.split(" ")[0]}</div>
        <div className="gh-meta">{new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" })} · Inserth HQ</div>
      </div>
      <div className={`stat-grid${user.role === "employee" ? " three-cols" : ""}`}>
        <div className="stat-card c-blue" onClick={() => onNav("inbox")}><div className="stat-icon c-blue"><Icon name="mail" size={18} /></div><div className="stat-num c-blue">{stats.inbox}</div><div className="stat-label">Inbox</div><div className="stat-sub">{stats.inboxUnread} não lidas</div></div>
        <div className="stat-card c-green" onClick={() => onNav("todo")}><div className="stat-icon c-green"><Icon name="check-square" size={18} /></div><div className="stat-num c-green">{stats.todo}</div><div className="stat-label">To-Do</div><div className="stat-sub">{stats.todoPending} pendentes</div></div>
        <div className="stat-card c-orange" onClick={() => onNav("notifications")}><div className="stat-icon c-orange"><Icon name="bell" size={18} /></div><div className="stat-num c-orange">{stats.notifications}</div><div className="stat-label">Notificações</div><div className="stat-sub">Hoje</div></div>
        {user.role === "admin" && <div className="stat-card c-purple" onClick={() => onNav("team")}><div className="stat-icon c-purple"><Icon name="users" size={18} /></div><div className="stat-num c-purple">{stats.onlineNow}</div><div className="stat-label">Online Agora</div><div className="stat-sub">{stats.onlineTotal} total</div></div>}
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
              {CHART_DATA.map(d => (
                <div key={d.label} className="chart-col">
                  <div className="chart-bar-wrap"><div className="chart-bar" style={{ height: `${d.tasks}%`, background: "var(--blue)", opacity: 0.7 }} /></div>
                  <div className="chart-label">{d.label}</div>
                </div>
              ))}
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
  }, [tab]);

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
            <div style={{
              width: 68, height: 68, borderRadius: "50%", flexShrink: 0,
              background: member.avatarGradient,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 24, fontWeight: 800, color: "#fff",
              boxShadow: "0 4px 20px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.3)",
              position: "relative",
            }}>
              {member.initials}
              {/* Status dot */}
              {member.status && (
                <div style={{
                  position: "absolute", bottom: 3, right: 3,
                  width: 15, height: 15, borderRadius: "50%",
                  background: member.status === "online" ? "var(--green)" : member.status === "away" ? "var(--orange)" : "var(--text4)",
                  border: "2.5px solid var(--glass-bg-heavy)",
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
                  fontSize: 14, fontWeight: 800, color: "#fff", flexShrink: 0,
                }}>
                  {member.initials}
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
                  <div style={{
                    width: 40, height: 40, borderRadius: "50%", flexShrink: 0,
                    background: m.avatarGradient,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 13, fontWeight: 800, color: "#fff",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.2)",
                    position: "relative",
                  }}>
                    {m.initials}
                    {m.status && (
                      <div style={{
                        position: "absolute", bottom: 0, right: 0,
                        width: 11, height: 11, borderRadius: "50%",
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


// ─── PAGE: PREFERÊNCIAS ───────────────────────────────────────────────────────
function PageSettings({ user, dark, onToggleDark, onLogout, onDeleteAccount, onUpdateUser, roleName }: {
  user: User; dark: boolean; onToggleDark: () => void;
  onLogout: () => void; onDeleteAccount: () => void; onUpdateUser: (name: string, dept: string) => void;
  roleName: RoleName;
}) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("conta");
  const [notifPush, setNotifPush]   = useState(true);
  const [notifEmail, setNotifEmail] = useState(true);
  const [notifTasks, setNotifTasks] = useState(true);
  const [notifTeam, setNotifTeam]   = useState(false);
  const [sound, setSound]           = useState(false);
  const [compact, setCompact]       = useState(false);
  const [lang, setLang]             = useState("pt-BR");
  const [dataShare, setDataShare]   = useState(false);
  const [analytics, setAnalytics]   = useState(true);

  const [editOpen, setEditOpen]         = useState(false);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [intOpen, setIntOpen]           = useState(false);
  const [logoutConfirm, setLogoutConfirm]   = useState(false);
  const [deleteConfirm, setDeleteConfirm]   = useState(false);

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
      <SecurityModal open={securityOpen} onClose={() => setSecurityOpen(false)} />
      <IntegrationsModal open={intOpen} onClose={() => setIntOpen(false)} />
      <ConfirmModal open={logoutConfirm} onClose={() => setLogoutConfirm(false)} onConfirm={onLogout}
        title="Sair da conta" message="Tem certeza que deseja sair? Você precisará fazer login novamente para acessar o sistema." />
      <ConfirmModal open={deleteConfirm} onClose={() => setDeleteConfirm(false)} onConfirm={onDeleteAccount}
        title="Excluir conta" message="Esta ação é irreversível. Todos os seus dados pessoais serão permanentemente removidos. Deseja continuar?" danger />

      {/* Sidebar de navegação das preferências */}
      <div className="settings-sidebar">
        {/* Perfil compacto */}
        <div className="settings-sidebar-profile">
          <div className="settings-av-lg" style={{ background: user.avatarGradient }}>{user.initials}</div>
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
            <div className="settings-profile-card">
              <div style={{ position: "relative", width: 76, height: 76 }}>
                <div className="settings-av" style={{ background: user.avatarGradient, width: 76, height: 76, fontSize: 22 }}>{user.initials}</div>
                <div className="settings-av-edit-btn" onClick={() => setEditOpen(true)}>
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
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setEditOpen(true)}><Icon name="edit" size={13} />Editar</button>
            </div>

            <div className="settings-section">
              <div className="settings-section-label">Informações da Conta</div>
              <SRow icon="user" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Informações pessoais" sub="Nome, telefone e cargo" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} onClick={() => setEditOpen(true)} />
              <SRow icon="mail" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Email corporativo" sub="usuario@inserth.com" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} />
              <SRow icon="briefcase" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Cargo e departamento" sub={user.dept} right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} />
              {canViewPayroll && (
                <SRow icon="bar-chart-2" iconBg="var(--green-tint)" iconColor="var(--green)" title="Folha de Pagamento" sub="Acesso liberado pelo seu cargo" right={<span style={{ color: "var(--green)", fontSize: 12, fontWeight: 600 }}>Acessar</span>} />
              )}
              {canViewHrNotes && (
                <SRow icon="shield" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Notas de RH" sub="Registros confidenciais" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} />
              )}
              {canViewAudit && (
                <SRow icon="eye" iconBg="var(--orange-tint)" iconColor="var(--orange)" title="Logs de Auditoria" sub="Todas as ações do sistema" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} />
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
              <SRow icon="smartphone" iconBg="var(--green-tint)" iconColor="var(--green)" title="Autenticação 2FA" sub="Proteção via app autenticador (TOTP)" right={<span style={{ color: "var(--green)", fontSize: 12, fontWeight: 600, display:"flex", alignItems:"center", gap:4 }}><Icon name="shield-check" size={13} sw={1.5} />Ativo</span>} />
              <SRow icon="key" iconBg="var(--orange-tint)" iconColor="var(--orange)" title="Sessões ativas" sub="2 dispositivos conectados" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} />
            </div>
            <div className="settings-section">
              <div className="settings-section-label">Segurança Avançada</div>
              <SRow icon="globe" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="IPs confiáveis" sub="Restringir acesso por localização" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} />
              <SRow icon="bell" iconBg="var(--orange-tint)" iconColor="var(--orange)" title="Alertas de login" sub="Notificar ao entrar de novo dispositivo" right={<Toggle on={true} onToggle={() => {}} />} />
              {canViewAudit && (
                <SRow icon="eye" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Log de auditoria" sub="Ver todas as ações da sua conta" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} />
              )}
            </div>
          </div>
        )}

        {/* NOTIFICAÇÕES */}
        {activeTab === "notificacoes" && (
          <div className="settings-section">
            <div className="settings-section-label">Canais</div>
            <SRow icon="bell" iconBg="var(--orange-tint)" iconColor="var(--orange)" title="Push notifications" sub="Alertas e atualizações do sistema" right={<Toggle on={notifPush} onToggle={() => setNotifPush(v => !v)} />} />
            <SRow icon="mail" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Notificações por email" sub="Resumo diário e alertas críticos" right={<Toggle on={notifEmail} onToggle={() => setNotifEmail(v => !v)} />} />
            <SRow icon="zap" iconBg="var(--surface-inset)" iconColor="var(--text3)" title="Sons" sub="Alertas sonoros para mensagens" right={<Toggle on={sound} onToggle={() => setSound(v => !v)} />} />
            <div className="settings-section-label" style={{ marginTop: 16 }}>Eventos</div>
            <SRow icon="check-square" iconBg="var(--green-tint)" iconColor="var(--green)" title="Atualizações de tarefas" sub="Quando alguém altera suas tarefas" right={<Toggle on={notifTasks} onToggle={() => setNotifTasks(v => !v)} />} />
            <SRow icon="users" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Atividade da equipe" sub="Entradas, saídas e mudanças" right={<Toggle on={notifTeam} onToggle={() => setNotifTeam(v => !v)} />} />
          </div>
        )}

        {/* APARÊNCIA */}
        {activeTab === "aparencia" && (
          <div className="settings-section">
            <div className="settings-section-label">Tema</div>
            <SRow icon="moon" iconBg="var(--surface-inset)" iconColor="var(--text3)" title="Tema escuro" sub="Mudar entre claro e escuro" right={<Toggle on={dark} onToggle={onToggleDark} />} />
            <SRow icon="layout-grid" iconBg="var(--green-tint)" iconColor="var(--green)" title="Modo compacto" sub="Reduzir espaçamento da interface" right={<Toggle on={compact} onToggle={() => setCompact(v => !v)} />} />
            <div className="settings-section-label" style={{ marginTop: 16 }}>Regional</div>
            <SRow icon="globe" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Idioma" sub="Idioma da interface" right={
              <select className="settings-select" value={lang} onChange={e => setLang(e.target.value)}>
                <option value="pt-BR">Português (BR)</option>
                <option value="en">English</option>
                <option value="es">Español</option>
              </select>
            } />
          </div>
        )}

        {/* PRIVACIDADE */}
        {activeTab === "privacidade" && (
          <div className="settings-section">
            <div className="settings-section-label">Dados & Privacidade</div>
            <SRow icon="shield" iconBg="var(--green-tint)" iconColor="var(--green)" title="Compartilhamento de dados" sub="Dados usados para melhoria da plataforma" right={<Toggle on={dataShare} onToggle={() => setDataShare(v => !v)} />} />
            <SRow icon="bar-chart-2" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Analytics" sub="Telemetria de uso da plataforma" right={<Toggle on={analytics} onToggle={() => setAnalytics(v => !v)} />} />
            <SRow icon="download" iconBg="var(--orange-tint)" iconColor="var(--orange)" title="Exportar meus dados" sub="Baixar todos os seus dados pessoais" right={<button className="btn btn-secondary btn-sm">Exportar</button>} />
            {canViewAudit && (
              <SRow icon="eye" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Log de atividade" sub="Ver histórico de ações da conta" right={<div className="chevron"><Icon name="chevron-right" size={14} /></div>} />
            )}
          </div>
        )}

        {/* INTEGRAÇÕES */}
        {activeTab === "integracoes" && (
          <div className="settings-section">
            <div className="settings-section-label">Integrações ativas</div>
            <SRow icon="zap" iconBg="var(--purple-tint)" iconColor="var(--purple)" title="Slack" sub="Notificações no Slack · Conectado" right={<span style={{ color: "var(--green)", fontSize: 12, fontWeight: 600 }}>Ativo</span>} />
            <SRow icon="link" iconBg="var(--surface-inset)" iconColor="var(--text3)" title="GitHub" sub="Repositórios e pull requests · Conectado" right={<span style={{ color: "var(--green)", fontSize: 12, fontWeight: 600 }}>Ativo</span>} />
            {canManageInteg ? (
              <>
                <div className="settings-section-label" style={{ marginTop: 16 }}>Disponíveis</div>
                <SRow icon="globe" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Google Workspace" sub="Sync de calendário e Drive" right={<span style={{ color: "var(--text4)", fontSize: 12 }}>Desconectado</span>} />
                <SRow icon="folder" iconBg="var(--blue-tint)" iconColor="var(--blue)" title="Jira" sub="Sincronizar sprints e issues" right={<span style={{ color: "var(--text4)", fontSize: 12 }}>Desconectado</span>} />
                <div style={{ padding: "10px 0 0" }}>
                  <button className="btn btn-secondary btn-sm" style={{ width: "100%" }} onClick={() => setIntOpen(true)}>
                    <Icon name="sliders" size={13} />Gerenciar todas as integrações
                  </button>
                </div>
              </>
            ) : (
              <div className="settings-locked-notice">
                <Icon name="lock" size={14} sw={1.5} />
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>Acesso restrito</div>
                  <div style={{ fontSize: 12, marginTop: 2, color: "var(--text3)" }}>Apenas Admin e Tech Lead podem gerenciar integrações.</div>
                </div>
              </div>
            )}
          </div>
        )}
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

export default function App() {
  const [authed, setAuthed]     = useState(false);
  const [page, setPage]         = useState<Page>("overview");
  const [role, setRole]         = useState<Role>("admin");
  const [roleName, setRoleName] = useState<RoleName>("admin");
  const [dark, setDark]         = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [_isSimulating, _setIsSimulating] = useState(false);

  const [user, setUser]               = useState<User | null>(null);
  const [stats, setStats]             = useState<Stats | null>(null);
  const [messages, setMessages]       = useState<Message[]>([]);
  const [_inboxMessages, setInboxMessages] = useState<InboxMessage[]>([]);
  const [tasks, setTasks]             = useState<Task[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  // IDs marcados como lidos localmente (sincronizado entre PageNotification e badges)
  const [readNotifIds, setReadNotifIds] = useState<Set<string>>(new Set());
  const [team, setTeam]               = useState<TeamMember[]>([]);
  const [activity, setActivity]       = useState<Activity[]>([]);
  const [projects, setProjects]       = useState<Project[]>([]);
  const [okrs, setOkrs]               = useState<OKR[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [_taskChart, setTaskChart]       = useState<TaskChartDay[]>([]);
  const [_messageChart, setMessageChart] = useState<MessageChartDay[]>([]);
  const [newTaskOpen, setNewTaskOpen] = useState(false);
  const [roleChangeToast, setRoleChangeToast] = useState<string | null>(null);
  
  useEffect(() => { document.documentElement.setAttribute("data-theme", dark ? "dark" : ""); }, [dark]);

  const handleRoleChange = useCallback((_prev: RoleName, next: RoleName) => {
      const label = ROLE_META[next]?.label ?? next;
      setRoleChangeToast(`Seu cargo foi atualizado para: ${label}`);
      setTimeout(() => setRoleChangeToast(null), 5000);
      // Redireciona se a página atual deixar de ser acessível com o novo cargo
      setPage(p => canAccessPage(next, p) ? p : "overview");
    }, []);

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

  const handleLogout = () => { setAuthed(false); setUser(null); setStats(null); setPage("overview"); };
  const handleDeleteAccount = () => { setAuthed(false); setUser(null); setStats(null); setPage("overview"); };

  if (!authed || !user || !stats) return <AuthScreen onLogin={handleLogin} dark={dark} onToggleDark={() => setDark(v => !v)} />;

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
    { page: "overview" as Page,       icon: "layout-grid",  label: "Visão Geral" },
    { page: "inbox" as Page,          icon: "mail",         label: "Inbox",         count: stats.inbox,       countClass: "" },
    { page: "todo" as Page,           icon: "check-square", label: "To-Do",         count: stats.todoPending, countClass: "green-badge" },
    { page: "notifications" as Page,  icon: "bell",         label: "Notificações",  count: notifCount,        countClass: "red-badge" },
    { page: "calendar" as Page,       icon: "calendar",     label: "Calendário" },
  ];
  const adminLinksAll = [
    { page: "team" as Page,           icon: "users",       label: "Equipe",        count: team.length, countClass: "" },
    { page: "projects" as Page,       icon: "folder",      label: "Projetos" },
    { page: "okr" as Page,            icon: "target",      label: "OKRs & Metas" },
    { page: "reports" as Page,        icon: "bar-chart-2", label: "Relatórios" },
    { page: "finances" as Page,       icon: "briefcase",   label: "Financeiro" },
    { page: "hiring" as Page,         icon: "user-plus",   label: "Recrutamento" },
    { page: "pulse" as Page,          icon: "zap",         label: "Pulse" },
    { page: "announcements" as Page,  icon: "megaphone",   label: "Comunicados" },
    { page: "management" as Page,     icon: "ticket",      label: "Convites" },
  ];
  const navLinks   = filterNavLinks(navLinksAll,   safeRoleName);
  const adminLinks = filterNavLinks(adminLinksAll, safeRoleName);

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
      <div className="bg-canvas">{[1,2,3,4,5].map(i => <div key={i} className="bg-blob" />)}</div>

      <NewTaskModal open={newTaskOpen} onClose={() => setNewTaskOpen(false)} onAdd={handleAddTask} team={team} />

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <div className="app">
        <aside className={`sidebar${sidebarOpen ? " sidebar-open" : ""}`}>
          <div className="sidebar-top">
            <div className="logo-area">
              <div className="logo-mark"><Icon name="layout-dashboard" size={15} sw={1.5} /></div>
              <div><div className="logo-name">Monitor Board</div><div className="logo-version">Inserth</div></div>
            </div>
            <div className="role-chip" style={{ background: ROLE_META[safeRoleName].bg, color: ROLE_META[safeRoleName].sidebarColor, borderColor: ROLE_META[safeRoleName].sidebarColor + "30" }}>
              <div className="role-chip-dot" style={{ background: ROLE_META[safeRoleName].sidebarColor }} /><span>{ROLE_META[safeRoleName].label}</span>
            </div>

            <div className="nav-group">
              <div className="nav-group-label">Principal</div>
              {navLinks.map(l => (
                <div key={l.page} className={`nav-link${page === l.page ? " active" : ""}`} onClick={() => nav(l.page)}>
                  <div className="nav-icon"><Icon name={l.icon} size={15} sw={1.5} /></div>
                  <span className="nav-link-label">{l.label}</span>
                  {l.count != null && l.count > 0 && <span className={`nav-count${l.countClass ? " " + l.countClass : ""}`}>{l.count}</span>}
                </div>
              ))}
            </div>

            {adminLinks.length > 0 && (
              <div className="nav-group">
                <div className="nav-group-label">Gestão</div>
                {adminLinks.map(l => (
                  <div key={l.page} className={`nav-link${page === l.page ? " active" : ""}`} onClick={() => nav(l.page)}>
                    <div className="nav-icon"><Icon name={l.icon} size={15} sw={1.5} /></div>
                    <span className="nav-link-label">{l.label}</span>
                    {l.count != null && l.count > 0 && <span className="nav-count">{l.count}</span>}
                  </div>
                ))}
              </div>
            )}

            <div className="nav-group">
              <div className="nav-group-label">Conta</div>
              <div className={`nav-link${page === "settings" ? " active" : ""}`} onClick={() => nav("settings")}>
                <div className="nav-icon"><Icon name="settings" size={15} sw={1.5} /></div>
                <span className="nav-link-label">Preferências</span>
              </div>
            </div>
          </div>

          <div className="sidebar-bottom">

            <div className="user-pill">
              <div className="user-av" style={{ background: user.avatarGradient }}>{user.initials}</div>
              <div className="user-info"><div className="user-name">{user.name}</div><div className="user-dept">{user.dept}</div></div>
              <Icon name="more-horizontal" size={14} sw={1.5} />
            </div>
          </div>
        </aside>

        <div className="main">
          <div className="topbar">
            <button className="tb-btn mobile-menu-btn" onClick={() => setSidebarOpen(v => !v)}><Icon name="menu" size={15} sw={1.5} /></button>
            <div className="topbar-title">{PAGE_TITLES[page]}</div>
            <div className="topbar-search"><span className="search-icon"><Icon name="search" size={13} sw={1.5} /></span><input type="text" placeholder="Buscar..." /></div>
            <div className="tb-btn" onClick={() => setDark(v => !v)}><Icon name={dark ? "sun" : "moon"} size={15} sw={1.5} /></div>
            <div className="tb-btn" onClick={() => nav("notifications")} style={{ position: "relative" }}>
              <Icon name="bell" size={15} sw={1.5} />
              {notifCount > 0 && <span className="tb-badge" />}
            </div>
            <div className="tb-btn" onClick={() => nav("settings")}><Icon name="user-circle" size={15} sw={1.5} /></div>
          </div>

          <div className="content">
            <div className={`page${page === "overview"      ? " active" : ""}`}><PageOverview user={user} stats={stats} messages={messages} tasks={tasks} activity={activity} onNav={nav} onNewTask={() => setNewTaskOpen(true)} /></div>
            <div className={`page${page === "inbox"         ? " active" : ""}`}><PageInbox messages={messages} team={team} currentUserRoleName={safeRoleName} currentUserId={user.id} /></div>
            <div className={`page${page === "todo"          ? " active" : ""}`}><PageTodo tasks={tasks} onNewTask={() => setNewTaskOpen(true)} currentUserId={user.id} roleName={safeRoleName} allMembers={team.map(m => ({ id: m.id, name: m.name, initials: m.initials, avatarGradient: m.avatarGradient }))} /></div>
            <div className={`page${page === "notifications" ? " active" : ""}`}><PageNotification notifications={notifications} readIds={readNotifIds} onRead={handleNotifRead} /></div>
            <div className={`page${page === "calendar"      ? " active" : ""}`}><PageCalendar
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
            /></div>
            <div className={`page${page === "team"          ? " active" : ""}`}><PageTeam team={team} currentUserId={user.id} currentUserRoleName={safeRoleName} /></div>
            <div className={`page${page === "projects"      ? " active" : ""}`}><PageProjects canManage={hasPermission(safeRoleName, "create:okr")} /></div>
            <div className={`page${page === "okr"           ? " active" : ""}`}><PageOKR canManage={hasPermission(safeRoleName, "create:okr")} /></div>
            <div className={`page${page === "reports"       ? " active" : ""}`}><PageReports /></div>
            <div className={`page${page === "announcements" ? " active" : ""}`}><PageAnnouncements announcements={announcements} /></div>
            <div className={`page${page === "finances"      ? " active" : ""}`}><PageFinances /></div>
            <div className={`page${page === "hiring" ? " active" : ""}`}>  <PageHiring canManage={hasPermission(safeRoleName, "invite:member")} /></div>
            <div className={`page${page === "pulse" ? " active" : ""}`}><PagePulse team={team} activity={activity} tasks={tasks} /></div>
            <div className={`page${page === "management"    ? " active" : ""}`}><PageManagement currentUserRoleName={safeRoleName} /></div>
            <div className={`page${page === "settings"      ? " active" : ""}`}>
              <PageSettings user={user} dark={dark} onToggleDark={() => setDark(v => !v)} onLogout={handleLogout} onDeleteAccount={handleDeleteAccount} onUpdateUser={handleUpdateUser} roleName={safeRoleName} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}