import { useState, useEffect, useCallback } from "react";
import "./App.css";
import {
  fetchCurrentUser, fetchStats, fetchMessages, fetchTasks,
  fetchNotifications, fetchTeam, fetchActivity, fetchProjects,
  fetchOKRs, fetchAnnouncements,
  type User, type Message, type Task, type Notification,
  type TeamMember, type Activity, type Project, type OKR,
  type Announcement, type Stats,
} from "./api";

type Page = "overview" | "inbox" | "todo" | "notifications" | "calendar" | "team" | "projects" | "okr" | "reports" | "announcements" | "settings" | "finances" | "hiring" | "pulse";
type Role = "admin" | "employee";
type AuthStep = "login" | "register1" | "register2" | "register3" | "register4" | "success";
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

// Eventos fixos de exemplo no calendário (dia → lista)
const STATIC_EVENTS: Record<string, { title: string; color: string; time: string }[]> = {
  "5":  [{ title: "Sprint Review", color: "var(--blue)", time: "10:00" }],
  "10": [{ title: "1:1 com Rafael", color: "var(--purple)", time: "14:00" }, { title: "Deploy v2", color: "var(--green)", time: "16:00" }],
  "14": [{ title: "Reunião de equipe", color: "var(--orange)", time: "09:00" }],
  "18": [{ title: "Client Call — Brasiltech", color: "var(--blue)", time: "11:30" }],
  "22": [{ title: "Planning Sprint #15", color: "var(--indigo)", time: "10:00" }],
  "25": [{ title: "Offsite T1 2025", color: "var(--red)", time: "08:00" }],
  "28": [{ title: "Entrega Dashboard v2", color: "var(--green)", time: "18:00" }],
};

// ─── ICON ────────────────────────────────────────────────────────────────────
function Icon({ name, size = 15, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
  const icons: Record<string, JSX.Element> = {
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
  const parts: JSX.Element[] = [];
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

// ─── AUTH SCREEN ─────────────────────────────────────────────────────────────
function AuthScreen({ onLogin, dark, onToggleDark }: { onLogin: () => void; dark: boolean; onToggleDark: () => void }) {
  const [step, setStep] = useState<AuthStep>("login");
  const [showPass, setShowPass] = useState(false);
  const [showPass2, setShowPass2] = useState(false);
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(false);

  // Login
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [loginErr, setLoginErr] = useState("");

  // Registro
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPass, setRegPass] = useState("");
  const [regPass2, setRegPass2] = useState("");
  const [regCode, setRegCode] = useState(["", "", "", ""]);
  const [regCodeDash, setRegCodeDash] = useState(["", "", "", ""]);
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [otpErr, setOtpErr] = useState("");
  const [regErr, setRegErr] = useState("");
  const [reg1Err, setReg1Err] = useState("");

  const doShake = () => { setShake(true); setTimeout(() => setShake(false), 400); };
  const doLoad = (cb: () => void) => { setLoading(true); setTimeout(() => { setLoading(false); cb(); }, 1000); };

  const handleLogin = () => {
    setLoginErr("");
    if (!loginEmail || !loginPass) { setLoginErr("Preencha email e senha."); doShake(); return; }
    if (!loginEmail.includes("@")) { setLoginErr("Email inválido."); doShake(); return; }
    doLoad(() => setStep("success"));
  };

  const handleReg1 = () => {
    setReg1Err("");
    if (!regName.trim()) { setReg1Err("Informe seu nome completo."); doShake(); return; }
    if (!regEmail.includes("@")) { setReg1Err("Email corporativo inválido."); doShake(); return; }
    if (regCode.some(c => !c) || regCodeDash.some(c => !c)) { setReg1Err("Informe o código completo da empresa."); doShake(); return; }
    doLoad(() => setStep("register2"));
  };

  const handleReg2 = () => {
    setRegErr("");
    if (regPass.length < 8) { setRegErr("Senha mínima: 8 caracteres."); doShake(); return; }
    if (regPass !== regPass2) { setRegErr("As senhas não coincidem."); doShake(); return; }
    doLoad(() => setStep("register3"));
  };

  const handleOtp = () => {
    setOtpErr("");
    const code = otp.join("");
    if (code.length < 6) { setOtpErr("Informe os 6 dígitos."); doShake(); return; }
    doLoad(() => setStep("register4"));
  };

  const handleFinal = () => { doLoad(() => setStep("success")); };

  const handleCodeInput = (arr: string[], setArr: (a: string[]) => void, idx: number, val: string, prefix: string) => {
    const n = [...arr]; n[idx] = val.toUpperCase().slice(-1); setArr(n);
    if (val && idx < arr.length - 1) document.getElementById(`${prefix}${idx + 1}`)?.focus();
  };

  const handleOtpInput = (idx: number, val: string) => {
    const digits = val.replace(/\D/g, "");
    const n = [...otp]; n[idx] = digits.slice(-1); setOtp(n);
    if (digits && idx < 5) document.getElementById(`otp${idx + 1}`)?.focus();
  };

  const pwStrength = (p: string) => {
    let s = 0;
    if (p.length >= 8) s++; if (/[A-Z]/.test(p)) s++;
    if (/[0-9]/.test(p)) s++; if (/[^a-zA-Z0-9]/.test(p)) s++;
    return s;
  };
  const str = pwStrength(regPass);
  const strLabel = ["", "Fraca", "Razoável", "Boa", "Forte"][str];
  const strColor = ["", "var(--red)", "var(--orange)", "var(--blue)", "var(--green)"][str];
  const stepNum = { login: 0, register1: 1, register2: 2, register3: 3, register4: 4, success: 5 }[step];

  return (
    <div className="auth-page">
      <div className="bg-canvas">{[1,2,3,4,5].map(i => <div key={i} className="bg-blob" />)}</div>
      <div className="auth-top-ctrl">
        <div className="auth-ctrl-btn" onClick={onToggleDark}><Icon name={dark ? "sun" : "moon"} size={16} sw={1.5} /></div>
      </div>
      <div className="auth-wrap">
        <div className={`auth-card${shake ? " auth-shake" : ""}`}>
          <div className="auth-card-header">
            <div className="auth-logo-mark"><Icon name="layout-grid" size={24} sw={1.5} /></div>
            <div className="auth-brand-name">Inserth</div>
            <div className="auth-brand-tagline">Plataforma exclusiva para funcionários</div>
          </div>

          {step !== "login" && step !== "success" && (
            <div className="auth-step-progress">
              {[1,2,3,4].map((n, i) => (
                <div key={n} style={{ display: "flex", alignItems: "center" }}>
                  <div className={`auth-step-dot${stepNum === n ? " active" : ""}${stepNum > n ? " done" : ""}`}>
                    {stepNum > n ? <Icon name="check" size={12} sw={2.5} /> : n}
                  </div>
                  {i < 3 && <div className="auth-step-line"><div className={`auth-step-line-fill${stepNum > n ? " full" : ""}`} /></div>}
                </div>
              ))}
            </div>
          )}

          {/* LOGIN */}
          {step === "login" && (
            <div className="auth-panel">
              <div className="auth-panel-title">Bem-vindo(a) de volta</div>
              <div className="auth-panel-sub">Entre na sua conta Inserth</div>
              <div className="auth-form-field">
                <label className="auth-form-label">Email</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon"><Icon name="mail" size={15} sw={1.5} /></span>
                  <input className="auth-f-input" type="email" placeholder="voce@empresa.com" value={loginEmail} onChange={e => setLoginEmail(e.target.value)} onKeyDown={e => e.key === "Enter" && handleLogin()} />
                </div>
              </div>
              <div className="auth-form-field">
                <label className="auth-form-label">Senha</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon"><Icon name="lock" size={15} sw={1.5} /></span>
                  <input className="auth-f-input" type={showPass ? "text" : "password"} placeholder="Sua senha" value={loginPass} onChange={e => setLoginPass(e.target.value)} onKeyDown={e => e.key === "Enter" && handleLogin()} />
                  <button className="auth-pass-eye" onClick={() => setShowPass(v => !v)}><Icon name={showPass ? "eye-off" : "eye"} size={15} sw={1.5} /></button>
                </div>
              </div>
              {loginErr && <div className="auth-err-row"><Icon name="alert-circle" size={14} sw={1.5} /><span>{loginErr}</span></div>}
              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`} onClick={handleLogin} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : "Entrar"}
              </button>
              <div className="auth-divider"><span>ou</span></div>
              <button className="auth-btn auth-btn-ghost" onClick={() => setStep("register1")}>Criar nova conta</button>
            </div>
          )}

          {/* REGISTER 1 */}
          {step === "register1" && (
            <div className="auth-panel">
              <div className="auth-back-link" onClick={() => setStep("login")}><Icon name="arrow-left" size={13} sw={1.5} /> Voltar ao login</div>
              <div className="auth-panel-title">Criar conta</div>
              <div className="auth-panel-sub">Dados do funcionário e código da empresa</div>
              <div className="auth-form-row2">
                <div className="auth-form-field">
                  <label className="auth-form-label">Nome completo</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon"><Icon name="user" size={15} sw={1.5} /></span>
                    <input className="auth-f-input" type="text" placeholder="Rafael Alves" value={regName} onChange={e => setRegName(e.target.value)} />
                  </div>
                </div>
                <div className="auth-form-field">
                  <label className="auth-form-label">Email corporativo</label>
                  <div className="auth-input-wrap">
                    <span className="auth-input-icon"><Icon name="mail" size={15} sw={1.5} /></span>
                    <input className="auth-f-input" type="email" placeholder="voce@empresa.com" value={regEmail} onChange={e => setRegEmail(e.target.value)} />
                  </div>
                </div>
              </div>
              <div className="auth-form-field">
                <label className="auth-form-label">Código da empresa</label>
                <div className="auth-code-wrap">
                  <div className="auth-code-seg">
                    {[0,1,2,3].map(i => (
                      <input key={i} id={`rc${i}`} className="auth-code-char" maxLength={1} value={regCode[i]}
                        onChange={e => handleCodeInput(regCode, setRegCode, i, e.target.value, "rc")}
                        onKeyDown={e => { if (e.key === "Backspace" && !regCode[i] && i > 0) document.getElementById(`rc${i-1}`)?.focus(); }} />
                    ))}
                  </div>
                  <div className="auth-code-dash">—</div>
                  <div className="auth-code-seg">
                    {[0,1,2,3].map(i => (
                      <input key={i} id={`rd${i}`} className="auth-code-char" maxLength={1} value={regCodeDash[i]}
                        onChange={e => handleCodeInput(regCodeDash, setRegCodeDash, i, e.target.value, "rd")}
                        onKeyDown={e => { if (e.key === "Backspace" && !regCodeDash[i] && i > 0) document.getElementById(`rd${i-1}`)?.focus(); }} />
                    ))}
                  </div>
                </div>
                <div className="auth-hint">Solicite o código com o administrador da empresa</div>
              </div>
              {reg1Err && <div className="auth-err-row"><Icon name="alert-circle" size={14} sw={1.5} /><span>{reg1Err}</span></div>}
              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`} onClick={handleReg1} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : "Continuar"}
              </button>
            </div>
          )}

          {/* REGISTER 2 */}
          {step === "register2" && (
            <div className="auth-panel">
              <div className="auth-back-link" onClick={() => setStep("register1")}><Icon name="arrow-left" size={13} sw={1.5} /> Voltar</div>
              <div className="auth-panel-title">Defina sua senha</div>
              <div className="auth-panel-sub">Crie uma senha segura para sua conta</div>
              <div className="auth-info-notice">
                <Icon name="briefcase" size={14} sw={1.5} />
                <span>Seu cargo será definido pelo administrador após o cadastro.</span>
              </div>
              <div className="auth-form-field">
                <label className="auth-form-label">Senha</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon"><Icon name="lock" size={15} sw={1.5} /></span>
                  <input className="auth-f-input" type={showPass ? "text" : "password"} placeholder="Mínimo 8 caracteres" value={regPass} onChange={e => setRegPass(e.target.value)} />
                  <button className="auth-pass-eye" onClick={() => setShowPass(v => !v)}><Icon name={showPass ? "eye-off" : "eye"} size={15} sw={1.5} /></button>
                </div>
                {regPass.length > 0 && (
                  <div style={{ marginTop: 6 }}>
                    <div className="auth-str-bars">{[1,2,3,4].map(n => <div key={n} className="auth-s-bar" style={{ background: str >= n ? strColor : "var(--divider)" }} />)}</div>
                    <div className="auth-str-label" style={{ color: strColor }}>{strLabel}</div>
                  </div>
                )}
              </div>
              <div className="auth-form-field">
                <label className="auth-form-label">Confirmar senha</label>
                <div className="auth-input-wrap">
                  <span className="auth-input-icon"><Icon name="lock" size={15} sw={1.5} /></span>
                  <input className="auth-f-input" type={showPass2 ? "text" : "password"} placeholder="Repita a senha" value={regPass2} onChange={e => setRegPass2(e.target.value)} />
                  <button className="auth-pass-eye" onClick={() => setShowPass2(v => !v)}><Icon name={showPass2 ? "eye-off" : "eye"} size={15} sw={1.5} /></button>
                </div>
              </div>
              {regErr && <div className="auth-err-row"><Icon name="alert-circle" size={14} sw={1.5} /><span>{regErr}</span></div>}
              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`} onClick={handleReg2} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : "Continuar"}
              </button>
            </div>
          )}

          {/* REGISTER 3 – OTP */}
          {step === "register3" && (
            <div className="auth-panel">
              <div className="auth-back-link" onClick={() => setStep("register2")}><Icon name="arrow-left" size={13} sw={1.5} /> Voltar</div>
              <div className="auth-panel-title">Verifique seu email</div>
              <div className="auth-panel-sub">Enviamos um código de 6 dígitos para <strong>{regEmail || "voce@empresa.com"}</strong>. Verifique sua caixa de entrada.</div>
              <div className="auth-otp-wrap">
                {[0,1,2,3,4,5].map(i => (
                  <input key={i} id={`otp${i}`} className="auth-otp-digit" maxLength={1} inputMode="numeric" value={otp[i]}
                    onChange={e => handleOtpInput(i, e.target.value)}
                    onKeyDown={e => { if (e.key === "Backspace" && !otp[i] && i > 0) document.getElementById(`otp${i-1}`)?.focus(); }} />
                ))}
              </div>
              {otpErr && <div className="auth-err-row"><Icon name="alert-circle" size={14} sw={1.5} /><span>{otpErr}</span></div>}
              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`} onClick={handleOtp} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : "Confirmar código"}
              </button>
              <div style={{ textAlign: "center", marginTop: 14, fontSize: 12.5, color: "var(--text4)" }}>
                Não recebeu? <span style={{ color: "var(--blue)", fontWeight: 600, cursor: "pointer" }} onClick={() => setOtp(["","","","","",""])}>Reenviar código</span>
              </div>
            </div>
          )}

          {/* REGISTER 4 – Review */}
          {step === "register4" && (
            <div className="auth-panel">
              <div className="auth-panel-title">Confirmar cadastro</div>
              <div className="auth-panel-sub">Revise seus dados antes de finalizar.</div>
              <div className="auth-review-card">
                <div className="auth-rev-av">{(regName || "RA").split(" ").slice(0,2).map(w => w[0]).join("").toUpperCase()}</div>
                <div style={{ flex: 1 }}>
                  <div className="auth-rev-name">{regName || "Seu Nome"}</div>
                  <div className="auth-rev-role">Inserth · Nova conta</div>
                </div>
                <div className="auth-rev-badge" style={{ background: "var(--surface-inset)", color: "var(--text3)" }}>Aguardando cargo</div>
              </div>
              <div className="auth-rev-rows">
                <div className="auth-rev-row"><span className="auth-rev-row-label">Email</span><span className="auth-rev-row-val">{regEmail || "—"}</span></div>
                <div className="auth-rev-row"><span className="auth-rev-row-label">Código da empresa</span><span className="auth-rev-row-val">{regCode.join("") || "—"}-{regCodeDash.join("") || "—"}</span></div>
                <div className="auth-rev-row"><span className="auth-rev-row-label">Email verificado</span><span className="auth-rev-row-val" style={{ color: "var(--green)", display: "flex", alignItems: "center", gap: 4 }}><Icon name="shield-check" size={13} sw={1.5} /> Confirmado</span></div>
              </div>
              <div className="auth-terms">Ao confirmar, você concorda com os Termos de Uso e Política de Privacidade da Inserth.</div>
              <button className={`auth-btn auth-btn-primary${loading ? " loading" : ""}`} onClick={handleFinal} disabled={loading}>
                {loading ? <span className="auth-spinner" /> : "Criar conta e acessar"}
              </button>
              <button className="auth-btn auth-btn-ghost" style={{ marginTop: 10 }} onClick={() => setStep("register2")}>Editar dados</button>
            </div>
          )}

          {/* SUCCESS */}
          {step === "success" && (
            <div className="auth-success">
              <div className="auth-success-ring"><Icon name="check" size={32} sw={2.5} /></div>
              <div className="auth-success-title">{loginEmail ? "Login realizado!" : "Conta criada!"}</div>
              <div className="auth-success-sub">
                {loginEmail ? "Bem-vindo(a) de volta. Acesse o sistema." : `Bem-vindo(a), ${regName.split(" ")[0] || "usuário"}! Conta verificada com sucesso.`}
              </div>
              <button className="auth-btn auth-btn-primary" onClick={onLogin}>Acessar o sistema</button>
            </div>
          )}
        </div>
        <div className="auth-footer">
          {step === "login" ? <>Novo funcionário? <span className="auth-footer-link" onClick={() => setStep("register1")}>Criar conta</span></>
           : step !== "success" ? <>Já tem conta? <span className="auth-footer-link" onClick={() => setStep("login")}>Fazer login</span></> : null}
        </div>
      </div>
    </div>
  );
}

// ─── NOVA TAREFA MODAL ────────────────────────────────────────────────────────
function NewTaskModal({ open, onClose, onAdd, team }: {
  open: boolean; onClose: () => void;
  onAdd: (task: Task) => void; team: TeamMember[];
}) {
  const [title, setTitle]     = useState("");
  const [tag, setTag]         = useState("Dev");
  const [date, setDate]       = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState("normal");
  const [err, setErr]         = useState("");

  const tagOptions = [
    { label: "Dev",    cls: "tag-dev" },
    { label: "Design", cls: "tag-design" },
    { label: "Urgente",cls: "tag-urgent" },
    { label: "Reunião",cls: "tag-meeting" },
    { label: "Mkt",    cls: "tag-mkt" },
  ];

  const reset = () => { setTitle(""); setTag("Dev"); setDate(""); setAssignee(""); setPriority("normal"); setErr(""); };

  const handleAdd = () => {
    setErr("");
    if (!title.trim()) { setErr("Informe o título da tarefa."); return; }
    if (!date) { setErr("Selecione uma data de entrega."); return; }
    const member = team.find(t => t.id === assignee) || team[0];
    const formatted = new Date(date + "T00:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "short" });
    const newTask: Task = {
      id: `task-${Date.now()}`,
      title: title.trim(),
      tag,
      tagClass: tagOptions.find(t => t.label === tag)?.cls || "tag-dev",
      date: formatted,
      assigneeInitials: member?.initials || "?",
      assigneeColor: member?.avatarGradient || "#0071e3",
      done: false,
    };
    onAdd(newTask);
    reset();
    onClose();
  };

  return (
    <Modal open={open} onClose={() => { reset(); onClose(); }} title="Nova Tarefa" maxWidth={480}>
      <div className="modal-body">
        <div className="mf">
          <label className="mf-label">Título da tarefa</label>
          <input className="mf-input" type="text" placeholder="Ex: Revisar PRs do sprint #15" value={title} onChange={e => setTitle(e.target.value)} onKeyDown={e => e.key === "Enter" && handleAdd()} autoFocus />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <div className="mf">
            <label className="mf-label">Categoria</label>
            <select className="mf-input" value={tag} onChange={e => setTag(e.target.value)}>
              {tagOptions.map(t => <option key={t.label}>{t.label}</option>)}
            </select>
          </div>
          <div className="mf">
            <label className="mf-label">Prioridade</label>
            <select className="mf-input" value={priority} onChange={e => setPriority(e.target.value)}>
              <option value="baixa">Baixa</option>
              <option value="normal">Normal</option>
              <option value="alta">Alta</option>
              <option value="critica">Crítica</option>
            </select>
          </div>
        </div>
        <div className="mf">
          <label className="mf-label">Data de entrega</label>
          <input className="mf-input" type="date" value={date} onChange={e => setDate(e.target.value)} min={new Date().toISOString().split("T")[0]} />
        </div>
        <div className="mf">
          <label className="mf-label">Responsável</label>
          <select className="mf-input" value={assignee} onChange={e => setAssignee(e.target.value)}>
            <option value="">Selecionar membro...</option>
            {team.map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        {err && <div className="auth-err-row" style={{ marginTop: 4 }}><Icon name="alert-circle" size={14} sw={1.5} /><span>{err}</span></div>}
      </div>
      <div className="modal-foot">
        <button className="btn btn-secondary btn-sm" onClick={() => { reset(); onClose(); }}>Cancelar</button>
        <button className="btn btn-primary btn-sm" onClick={handleAdd}><Icon name="plus" size={13} />Adicionar tarefa</button>
      </div>
    </Modal>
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

// ─── FILTER BAR ───────────────────────────────────────────────────────────────
function FilterBar({ tabs, active, onTab, sortOptions, sort, onSort }: {
  tabs: string[]; active: string; onTab: (t: string) => void;
  sortOptions?: { value: string; label: string }[]; sort?: string; onSort?: (s: string) => void;
}) {
  return (
    <div className="filter-bar">
      <div className="filter-tabs">
        {tabs.map(t => <div key={t} className={`f-tab${active === t ? " active" : ""}`} onClick={() => onTab(t)}>{t}</div>)}
      </div>
      {sortOptions && onSort && (
        <div className="filter-sort">
          <Icon name="sort-desc" size={13} sw={1.5} />
          <select className="sort-select" value={sort} onChange={e => onSort(e.target.value)}>
            {sortOptions.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

// ─── PAGE: INBOX ──────────────────────────────────────────────────────────────
function PageInbox({ messages }: { messages: Message[] }) {
  const [tab, setTab] = useState("Todos");
  const [sort, setSort] = useState("recentes");
  const filtered = messages.filter(m => {
    if (tab === "Não lidas") return m.unread;
    if (tab === "Arquivadas") return false;
    return true;
  });
  const sorted = [...filtered].sort((a, b) => sort === "nome" ? a.name.localeCompare(b.name) : 0);
  return (
    <div>
      <div className="sec-head"><span className="sec-title">Inbox</span><span className="sec-count">{filtered.length} mensagens</span></div>
      <div className="panel">
        <FilterBar tabs={["Todos","Não lidas","Arquivadas"]} active={tab} onTab={setTab}
          sortOptions={[{value:"recentes",label:"Mais recentes"},{value:"nome",label:"Por nome"},{value:"antigas",label:"Mais antigas"}]}
          sort={sort} onSort={setSort} />
        <div className="panel-divider" />
        {sorted.length === 0 && <div className="empty-state">Nenhuma mensagem aqui.</div>}
        {sorted.map(m => (
          <div key={m.id} className="msg-item">
            {m.unread && <div className="msg-unread-dot" />}
            <div className="msg-av" style={{ background: m.avatarColor }}>{m.initials}</div>
            <div className="msg-body"><div className="msg-name">{m.name}</div><div className="msg-preview">{m.preview}</div></div>
            <div className="msg-time">{m.time}</div>
          </div>
        ))}
        <div className="add-row"><Icon name="plus" /><span>Nova mensagem</span></div>
      </div>
    </div>
  );
}

// ─── PAGE: TODO ───────────────────────────────────────────────────────────────
function PageTodo({ tasks, onNewTask }: { tasks: Task[]; onNewTask: () => void }) {
  const [items, setItems] = useState(tasks);
  const [tab, setTab] = useState("Todas");
  const [sort, setSort] = useState("data");

  useEffect(() => { setItems(tasks); }, [tasks]);

  const toggle = (id: string) => setItems(p => p.map(t => t.id === id ? { ...t, done: !t.done } : t));

  const filtered = items.filter(t => {
    if (tab === "Pendentes") return !t.done;
    if (tab === "Concluídas") return t.done;
    return true;
  });
  const sorted = [...filtered].sort((a, b) => {
    if (sort === "az") return a.title.localeCompare(b.title);
    if (sort === "status") return (a.done ? 1 : 0) - (b.done ? 1 : 0);
    return 0;
  });

  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">To-Do</span>
        <span className="sec-count">{items.filter(t => !t.done).length} pendentes</span>
        <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }} onClick={onNewTask}><Icon name="plus" size={13} />Nova tarefa</button>
      </div>
      <div className="panel">
        <FilterBar tabs={["Todas","Pendentes","Concluídas"]} active={tab} onTab={setTab}
          sortOptions={[{value:"data",label:"Por data"},{value:"az",label:"A → Z"},{value:"status",label:"Por status"}]}
          sort={sort} onSort={setSort} />
        <div className="panel-divider" />
        {sorted.length === 0 && <div className="empty-state">Nenhuma tarefa neste filtro.</div>}
        {sorted.map(t => (
          <div key={t.id} className="task-row">
            <div className={`t-check${t.done ? " done" : ""}`} onClick={() => toggle(t.id)} />
            <div className="t-info">
              <div className={`t-title${t.done ? " done" : ""}`}>{t.title}</div>
              <div className="t-meta"><span className={`t-tag ${t.tagClass}`}>{t.tag}</span><span className="t-date">{t.date}</span></div>
            </div>
            <div className="t-assignee" style={{ background: t.assigneeColor }}>{t.assigneeInitials}</div>
          </div>
        ))}
        <div className="add-row" onClick={onNewTask}><Icon name="plus" /><span>Nova tarefa</span></div>
      </div>
    </div>
  );
}

// ─── PAGE: NOTIFICAÇÕES ───────────────────────────────────────────────────────
function PageNotifications({ notifications }: { notifications: Notification[] }) {
  const [tab, setTab] = useState("Todas");
  const [sort, setSort] = useState("recentes");
  const [read, setRead] = useState<Record<string, boolean>>({});

  const filtered = notifications.filter(n => {
    if (tab === "Novas") return n.isNew && !read[n.id];
    if (tab === "Sistema") return ["alert-circle", "check-circle", "file-text", "shield-check"].includes(n.icon);
    if (tab === "Lidas") return !!read[n.id];
    return true;
  });
  const sorted = [...filtered].sort((a, b) => sort === "antigas" ? (b.isNew ? 1 : -1) : (a.isNew ? -1 : 1));
  const newCount = notifications.filter(n => n.isNew && !read[n.id]).length;

  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">Notificações</span>
        <span className="sec-count">{newCount} novas</span>
        {newCount > 0 && (
          <span className="panel-action" style={{ marginLeft: "auto", fontSize: 12 }} onClick={() => setRead(Object.fromEntries(notifications.map(n => [n.id, true])))}>
            Marcar todas como lidas
          </span>
        )}
      </div>
      <div className="panel">
        <FilterBar tabs={["Todas","Novas","Sistema","Lidas"]} active={tab} onTab={setTab}
          sortOptions={[{value:"recentes",label:"Mais recentes"},{value:"antigas",label:"Mais antigas"}]}
          sort={sort} onSort={setSort} />
        <div className="panel-divider" />
        {sorted.length === 0 && <div className="empty-state">Sem notificações neste filtro.</div>}
        {sorted.map(n => (
          <div key={n.id} className={`notif-row${(n.isNew && !read[n.id]) ? " is-new" : ""}`} onClick={() => setRead(p => ({ ...p, [n.id]: true }))}>
            <div className="notif-ico" style={{ background: n.iconBg, color: n.iconColor }}><Icon name={n.icon} size={16} /></div>
            <div className="notif-content">
              <div className="notif-title">{n.title}</div>
              <div className="notif-body">{n.body}</div>
              <div className="notif-time">{n.time}</div>
            </div>
            {n.isNew && !read[n.id] && <div className="notif-new-dot" />}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAGE: CALENDÁRIO ─────────────────────────────────────────────────────────
function PageCalendar() {
  const today = new Date();
  const [viewDate, setViewDate] = useState(new Date(today.getFullYear(), today.getMonth()));
  const [selectedDay, setSelectedDay] = useState<number | null>(today.getDate());
  const [customEvents, setCustomEvents] = useState<Record<string, { title: string; color: string; time: string }[]>>({});
  const [addOpen, setAddOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTime, setNewTime] = useState("09:00");
  const [newColor, setNewColor] = useState("var(--blue)");
  const [view, setView] = useState<"mes" | "semana">("mes");

  const y = viewDate.getFullYear(), m = viewDate.getMonth();
  const monthName = viewDate.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const firstDow = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const prevDays = new Date(y, m, 0).getDate();

  const cells: { day: number; cur: boolean; isToday: boolean }[] = [];
  for (let i = firstDow - 1; i >= 0; i--) cells.push({ day: prevDays - i, cur: false, isToday: false });
  for (let d = 1; d <= daysInMonth; d++) {
    const isToday = d === today.getDate() && m === today.getMonth() && y === today.getFullYear();
    cells.push({ day: d, cur: true, isToday });
  }
  while (cells.length % 7 !== 0) cells.push({ day: cells.length - daysInMonth - firstDow + 2, cur: false, isToday: false });

  const evKey = (day: number) => `${y}-${m}-${day}`;
  const getEvents = (day: number) => [...(STATIC_EVENTS[String(day)] || []), ...(customEvents[evKey(day)] || [])];

  const addEvent = () => {
    if (!newTitle.trim() || !selectedDay) return;
    const k = evKey(selectedDay);
    setCustomEvents(p => ({ ...p, [k]: [...(p[k] || []), { title: newTitle.trim(), color: newColor, time: newTime }] }));
    setNewTitle(""); setNewTime("09:00"); setAddOpen(false);
  };

  const selEvents = selectedDay ? getEvents(selectedDay) : [];

  // Semana view: current week days
  const weekStart = new Date(today); weekStart.setDate(today.getDate() - today.getDay());
  const weekDays = Array.from({ length: 7 }, (_, i) => { const d = new Date(weekStart); d.setDate(weekStart.getDate() + i); return d; });

  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">Calendário</span>
        <div style={{ display: "flex", gap: 6, marginLeft: "auto" }}>
          <div className="view-toggle">
            <div className={`vt-btn${view === "mes" ? " active" : ""}`} onClick={() => setView("mes")}>Mês</div>
            <div className={`vt-btn${view === "semana" ? " active" : ""}`} onClick={() => setView("semana")}>Semana</div>
          </div>
        </div>
      </div>

      <div className="cal-layout">
        <div className="panel" style={{ padding: 0, flex: 1, minWidth: 0 }}>
          {/* Cabeçalho do calendário */}
          <div className="cal-nav">
            <span style={{ textTransform: "capitalize", fontWeight: 600, fontSize: 14, color: "var(--text)", letterSpacing: "-0.03em" }}>{monthName}</span>
            <div style={{ display: "flex", gap: 4 }}>
              <div className="tb-btn" onClick={() => setViewDate(new Date(y, m - 1))}><Icon name="chevron-left" size={14} /></div>
              <div className="tb-btn" style={{ fontSize: 11, fontWeight: 600, padding: "0 10px" }} onClick={() => { setViewDate(new Date(today.getFullYear(), today.getMonth())); setSelectedDay(today.getDate()); }}>Hoje</div>
              <div className="tb-btn" onClick={() => setViewDate(new Date(y, m + 1))}><Icon name="chevron-right" size={14} /></div>
            </div>
          </div>
          <div className="panel-divider" />

          {view === "mes" && (
            <div style={{ padding: "10px 14px 14px" }}>
              <div className="cal-grid-header">
                {["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map(d => <div key={d} className="cal-header-cell">{d}</div>)}
              </div>
              <div className="cal-grid">
                {cells.map((c, i) => {
                  const evts = c.cur ? getEvents(c.day) : [];
                  const isSel = c.cur && selectedDay === c.day;
                  return (
                    <div key={i} className={`cal-cell${c.isToday ? " today" : ""}${!c.cur ? " other" : ""}${isSel && !c.isToday ? " selected" : ""}`}
                      onClick={() => c.cur && setSelectedDay(c.day)}>
                      {c.day}
                      {evts.length > 0 && (
                        <div className="cal-event-dots">
                          {evts.slice(0, 3).map((ev, j) => <div key={j} className="cal-event-dot" style={{ background: ev.color }} />)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === "semana" && (
            <div style={{ padding: "10px 14px 14px" }}>
              <div className="week-grid">
                {weekDays.map((d, i) => {
                  const isToday = d.toDateString() === today.toDateString();
                  const evts = getEvents(d.getDate());
                  return (
                    <div key={i} className={`week-col${isToday ? " week-today" : ""}`} onClick={() => { setViewDate(new Date(d.getFullYear(), d.getMonth())); setSelectedDay(d.getDate()); }}>
                      <div className="week-col-day">{d.toLocaleDateString("pt-BR", { weekday: "short" })}</div>
                      <div className="week-col-num">{d.getDate()}</div>
                      <div className="week-col-events">
                        {evts.map((ev, j) => (
                          <div key={j} className="week-event" style={{ background: ev.color + "22", borderLeft: `3px solid ${ev.color}` }}>
                            <span style={{ color: ev.color, fontSize: 10.5, fontWeight: 600 }}>{ev.time}</span> {ev.title}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Painel lateral */}
        <div className="cal-side">
          <div className="panel" style={{ padding: 0 }}>
            <div className="panel-head" style={{ padding: "14px 16px 10px" }}>
              <div>
                <div className="panel-title">
                  {selectedDay ? `${selectedDay} de ${viewDate.toLocaleDateString("pt-BR", { month: "long" })}` : "Selecione um dia"}
                </div>
                <div className="panel-sub">
                  {selectedDay ? new Date(y, m, selectedDay).toLocaleDateString("pt-BR", { weekday: "long" }) : "Clique no calendário"}
                </div>
              </div>
              {selectedDay && (
                <button className="btn btn-primary btn-sm" onClick={() => setAddOpen(v => !v)}>
                  <Icon name="plus" size={12} />Evento
                </button>
              )}
            </div>
            <div className="panel-divider" />

            {/* Formulário inline para adicionar evento */}
            {addOpen && selectedDay && (
              <div className="cal-add-form">
                <input className="mf-input" type="text" placeholder="Título do evento" value={newTitle} onChange={e => setNewTitle(e.target.value)} onKeyDown={e => e.key === "Enter" && addEvent()} autoFocus />
                <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
                  <input className="mf-input" type="time" value={newTime} onChange={e => setNewTime(e.target.value)} style={{ flex: 1 }} />
                  <div style={{ display: "flex", gap: 4 }}>
                    {["var(--blue)","var(--green)","var(--orange)","var(--purple)","var(--red)"].map(c => (
                      <div key={c} onClick={() => setNewColor(c)} style={{ width: 18, height: 18, borderRadius: "50%", background: c, cursor: "pointer", border: newColor === c ? "2.5px solid var(--text)" : "2px solid transparent" }} />
                    ))}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                  <button className="btn btn-primary btn-sm" style={{ flex: 1 }} onClick={addEvent}>Adicionar</button>
                  <button className="btn btn-secondary btn-sm" onClick={() => setAddOpen(false)}>Cancelar</button>
                </div>
              </div>
            )}

            {!selectedDay && (
              <div className="empty-state" style={{ padding: "32px 16px" }}>
                <Icon name="calendar" size={28} sw={1} />
                <div style={{ marginTop: 8 }}>Selecione um dia para ver os eventos</div>
              </div>
            )}

            {selectedDay && selEvents.length === 0 && !addOpen && (
              <div className="empty-state" style={{ padding: "24px 16px" }}>
                Nenhum evento neste dia.<br />
                <span style={{ color: "var(--blue)", cursor: "pointer", fontWeight: 500 }} onClick={() => setAddOpen(true)}>+ Adicionar evento</span>
              </div>
            )}

            {selEvents.map((ev, i) => (
              <div key={i} className="cal-event-item">
                <div style={{ width: 3, alignSelf: "stretch", borderRadius: 3, background: ev.color, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", letterSpacing: "-0.02em" }}>{ev.title}</div>
                  <div style={{ fontSize: 11.5, color: "var(--text4)", marginTop: 2, display: "flex", alignItems: "center", gap: 4 }}>
                    <Icon name="clock" size={11} sw={1.5} />{ev.time}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── PAGE: EQUIPE ─────────────────────────────────────────────────────────────
function PageTeam({ team }: { team: TeamMember[] }) {
  const [tab, setTab] = useState("Todos");
  const [sort, setSort] = useState("nome");
  const filtered = team.filter(m => {
    if (tab === "Online") return m.status === "online";
    if (tab === "Ausente") return m.status === "away";
    if (tab === "Offline") return m.status === "offline";
    return true;
  });
  const sorted = [...filtered].sort((a, b) => sort === "dept" ? a.dept.localeCompare(b.dept) : a.name.localeCompare(b.name));
  return (
    <div>
      <div className="sec-head"><span className="sec-title">Equipe</span><span className="sec-count">{team.length} membros</span></div>
      <div className="panel">
        <FilterBar tabs={["Todos","Online","Ausente","Offline"]} active={tab} onTab={setTab}
          sortOptions={[{value:"nome",label:"Por nome"},{value:"dept",label:"Por departamento"}]}
          sort={sort} onSort={setSort} />
        <div className="panel-divider" />
        {sorted.map(m => (
          <div key={m.id} className="team-row">
            <div className="team-av" style={{ background: m.avatarGradient }}>{m.initials}<div className={`online-dot${m.status !== "online" ? " " + m.status : ""}`} /></div>
            <div className="team-info"><div className="team-name">{m.name}</div><div className="team-dept">{m.dept}</div></div>
            <div className="team-role-badge" style={{ background: m.roleBg, color: m.roleColor }}>{m.role}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAGE: PROJETOS ───────────────────────────────────────────────────────────
function PageProjects({ projects }: { projects: Project[] }) {
  const [sort, setSort] = useState("nome");
  const ac = ["#0071e3","#5856d6","#af52de","#28cd41","#ff9500"];
  const sorted = [...projects].sort((a, b) => sort === "progresso" ? b.progress - a.progress : sort === "prazo" ? a.deadline.localeCompare(b.deadline) : a.name.localeCompare(b.name));
  return (
    <div>
      <div className="sec-head"><span className="sec-title">Projetos</span><span className="sec-count">{projects.length} ativos</span></div>
      <div className="panel">
        <div className="filter-bar">
          <div className="filter-tabs" />
          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            <div className="filter-sort">
              <Icon name="sort-desc" size={13} sw={1.5} />
              <select className="sort-select" value={sort} onChange={e => setSort(e.target.value)}>
                <option value="nome">Por nome</option><option value="progresso">Por progresso</option><option value="prazo">Por prazo</option>
              </select>
            </div>
            <button className="btn btn-primary btn-sm"><Icon name="plus" size={13} />Novo Projeto</button>
          </div>
        </div>
        <div className="panel-divider" />
        {sorted.map(p => (
          <div key={p.id} className="project-row">
            <div className="project-info">
              <div className="project-name">{p.name}</div>
              <div className="project-meta">
                <div className="project-team">{p.team.map((t, i) => <div key={i} className="project-av" style={{ background: ac[i % ac.length] }}>{t}</div>)}</div>
                <span className="project-deadline">Prazo: {p.deadline}</span>
              </div>
              <div className="progress-wrap">
                <div className="prog-bar"><div className="prog-fill" style={{ width: `${p.progress}%`, background: p.color }} /></div>
                <div className="prog-label">{p.progress}%</div>
              </div>
            </div>
            <div className="project-status" style={{ background: p.statusBg, color: p.statusColor }}>{p.status}</div>
          </div>
        ))}
        <div className="add-row"><Icon name="plus" /><span>Novo projeto</span></div>
      </div>
    </div>
  );
}

// ─── PAGE: OKR ────────────────────────────────────────────────────────────────
function PageOKR({ okrs }: { okrs: OKR[] }) {
  return (
    <div>
      <div className="sec-head"><span className="sec-title">OKRs & Metas</span></div>
      <div className="panel">
        <div className="panel-head"><div className="panel-title">Metas do Trimestre</div><div className="panel-sub" style={{ marginTop: 0 }}>T1 2025</div></div>
        <div className="panel-divider" />
        {okrs.map(o => (
          <div key={o.id} className={`goal-item ${o.colorClass}`}>
            <div className="goal-head"><div className="goal-title">{o.title}</div><div className="goal-pct">{o.progress}%</div></div>
            <div className="goal-bar"><div className="goal-bar-fill" style={{ width: `${o.progress}%` }} /></div>
            <div className="goal-desc">{o.description}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAGE: RELATÓRIOS ─────────────────────────────────────────────────────────
function PageReports() {
  const [period, setPeriod] = useState("fev");
  const kpis = [
    { label: "Receita MRR",    val: "R$148k", trend: "↑ 12%",  up: true  },
    { label: "NPS Score",      val: "74",     trend: "↑ 6pts", up: true  },
    { label: "Churn Rate",     val: "2.1%",   trend: "↓ 0.4%", up: false },
    { label: "Tickets Abertos",val: "38",     trend: "↓ 14%",  up: true  },
  ];
  return (
    <div>
      <div className="sec-head"><span className="sec-title">Relatórios</span></div>
      <div className="panel">
        <div className="panel-head">
          <div><div className="panel-title">KPIs do Mês</div><div className="panel-sub">Fevereiro 2025</div></div>
          <div style={{ display: "flex", gap: 8 }}>
            <select className="sort-select" value={period} onChange={e => setPeriod(e.target.value)} style={{ fontSize: 12, padding: "5px 10px" }}>
              <option value="jan">Janeiro</option><option value="fev">Fevereiro</option><option value="mar">Março</option>
            </select>
            <button className="btn btn-secondary btn-sm"><Icon name="download" size={13} />Exportar</button>
          </div>
        </div>
        <div className="panel-divider" />
        <div className="kpi-grid">
          {kpis.map(k => (
            <div key={k.label} className="kpi-box">
              <div className="kpi-label">{k.label}</div>
              <div className="kpi-val">{k.val}</div>
              <div className={`kpi-trend ${k.up ? "trend-up" : "trend-down"}`}>{k.trend} vs mês anterior</div>
            </div>
          ))}
        </div>
      </div>
      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-head"><div className="panel-title">Atividade Semanal</div></div>
        <div className="panel-divider" />
        <div className="chart-bars" style={{ height: 130 }}>
          {CHART_DATA.map(d => (
            <div key={d.label} className="chart-col">
              <div className="chart-bar-wrap" style={{ gap: 2, display: "flex", alignItems: "flex-end" }}>
                <div style={{ width: "45%", background: "var(--blue)", borderRadius: "5px 5px 0 0", height: `${d.tasks}%`, opacity: 0.85 }} />
                <div style={{ width: "45%", background: "var(--green)", borderRadius: "5px 5px 0 0", height: `${d.msgs}%`, opacity: 0.85 }} />
              </div>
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
  );
}

// ─── PAGE: COMUNICADOS ────────────────────────────────────────────────────────
function PageAnnouncements({ announcements }: { announcements: Announcement[] }) {
  const [sort, setSort] = useState("recentes");
  const sorted = [...announcements].sort((a, b) => sort === "az" ? a.title.localeCompare(b.title) : 0);
  return (
    <div>
      <div className="sec-head"><span className="sec-title">Comunicados</span><span className="sec-count">{announcements.length} comunicados</span></div>
      <div className="panel">
        <div className="filter-bar">
          <div className="filter-tabs" />
          <div style={{ display: "flex", gap: 8, marginLeft: "auto" }}>
            <div className="filter-sort">
              <Icon name="sort-desc" size={13} sw={1.5} />
              <select className="sort-select" value={sort} onChange={e => setSort(e.target.value)}>
                <option value="recentes">Mais recentes</option><option value="az">A → Z</option>
              </select>
            </div>
            <button className="btn btn-primary btn-sm"><Icon name="plus" size={13} />Novo</button>
          </div>
        </div>
        <div className="panel-divider" />
        {sorted.map(a => (
          <div key={a.id} className="announce-item">
            <div className="ann-head"><div className="ann-tag" style={{ background: a.tagBg, color: a.tagColor }}>{a.tag}</div><div className="ann-title">{a.title}</div><div className="ann-date">{a.date}</div></div>
            <div className="ann-body">{a.body}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAGE: FINANCEIRO ─────────────────────────────────────────────────────────
function PageFinances() {
  const [period, setPeriod] = useState("fev");
  const revenue = [
    { month: "Out", val: 112 }, { month: "Nov", val: 128 }, { month: "Dez", val: 135 },
    { month: "Jan", val: 141 }, { month: "Fev", val: 148 },
  ];
  const expenses = [
    { category: "Folha de Pagamento", val: 68400, pct: 62, color: "var(--blue)" },
    { category: "Infraestrutura",     val: 12300, pct: 11, color: "var(--purple)" },
    { category: "Marketing",          val: 9800,  pct:  9, color: "var(--orange)" },
    { category: "Ferramentas & SaaS", val: 7200,  pct:  7, color: "var(--teal)" },
    { category: "Outros",             val: 12300, pct: 11, color: "var(--text4)" },
  ];
  const transactions = [
    { id: "1", desc: "Fatura Brasiltech — Fev/25",    val: "+R$ 24.000",  tag: "Receita",    tagC: "var(--green)",  date: "14 Fev" },
    { id: "2", desc: "AWS — Infraestrutura Fev",      val: "−R$ 4.320",   tag: "Infra",      tagC: "var(--purple)", date: "12 Fev" },
    { id: "3", desc: "Fatura TechBrasil — Fev/25",    val: "+R$ 18.500",  tag: "Receita",    tagC: "var(--green)",  date: "10 Fev" },
    { id: "4", desc: "Folha Fev/25",                  val: "−R$ 68.400",  tag: "Folha",      tagC: "var(--blue)",   date: "05 Fev" },
    { id: "5", desc: "Google Workspace — Fev",        val: "−R$ 1.240",   tag: "SaaS",       tagC: "var(--teal)",   date: "01 Fev" },
    { id: "6", desc: "Fatura Nexus Ltda — Jan/25",    val: "+R$ 31.000",  tag: "Receita",    tagC: "var(--green)",  date: "28 Jan" },
  ];
  const maxRev = Math.max(...revenue.map(r => r.val));
  return (
    <div>
      <div className="sec-head"><span className="sec-title">Financeiro</span>
        <select className="sort-select" style={{ marginLeft: "auto" }} value={period} onChange={e => setPeriod(e.target.value)}>
          <option value="jan">Janeiro</option><option value="fev">Fevereiro</option><option value="mar">Março</option>
        </select>
      </div>
      <div className="fin-kpi-grid">
        {[
          { label: "MRR",         val: "R$ 148k", trend: "↑ 12%", up: true,  color: "var(--blue)",   bg: "var(--blue-tint)" },
          { label: "ARR",         val: "R$ 1,77M",trend: "↑ 9%",  up: true,  color: "var(--purple)", bg: "var(--purple-tint)" },
          { label: "Despesas",    val: "R$ 110k", trend: "↑ 3%",  up: false, color: "var(--orange)", bg: "var(--orange-tint)" },
          { label: "Lucro Líq.",  val: "R$ 38k",  trend: "↑ 24%", up: true,  color: "var(--green)",  bg: "var(--green-tint)" },
        ].map(k => (
          <div key={k.label} className="fin-kpi-card" style={{ borderTop: `3px solid ${k.color}` }}>
            <div className="fin-kpi-label" style={{ color: k.color }}>{k.label}</div>
            <div className="fin-kpi-val">{k.val}</div>
            <div className={`fin-kpi-trend ${k.up ? "up" : "down"}`}>{k.trend} vs mês ant.</div>
          </div>
        ))}
      </div>
      <div className="fin-grid">
        <div className="panel">
          <div className="panel-head"><div><div className="panel-title">Receita Mensal</div><div className="panel-sub">Últimos 5 meses</div></div></div>
          <div className="panel-divider" />
          <div className="fin-bar-chart">
            {revenue.map(r => (
              <div key={r.month} className="fin-bar-col">
                <div className="fin-bar-label-top">R${r.val}k</div>
                <div className="fin-bar-wrap"><div className="fin-bar-fill" style={{ height: `${(r.val / maxRev) * 100}%`, background: "var(--blue)" }} /></div>
                <div className="fin-bar-month">{r.month}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head"><div><div className="panel-title">Despesas por categoria</div><div className="panel-sub">Fevereiro 2025</div></div></div>
          <div className="panel-divider" />
          <div style={{ padding: "12px 20px 16px" }}>
            {expenses.map(ex => (
              <div key={ex.category} className="fin-exp-row">
                <div className="fin-exp-label">{ex.category}</div>
                <div className="fin-exp-bar-wrap">
                  <div className="fin-exp-bar" style={{ width: `${ex.pct}%`, background: ex.color }} />
                </div>
                <div className="fin-exp-pct">{ex.pct}%</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-head"><div className="panel-title">Transações Recentes</div><button className="btn btn-secondary btn-sm" style={{ marginLeft: "auto" }}><Icon name="download" size={13} />Exportar</button></div>
        <div className="panel-divider" />
        {transactions.map(t => (
          <div key={t.id} className="fin-tx-row">
            <div className="fin-tx-desc">{t.desc}</div>
            <div className="fin-tx-tag" style={{ color: t.tagC, background: t.tagC + "18" }}>{t.tag}</div>
            <div className="fin-tx-date">{t.date}</div>
            <div className="fin-tx-val" style={{ color: t.val.startsWith("+") ? "var(--green)" : "var(--red)" }}>{t.val}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAGE: RECRUTAMENTO ───────────────────────────────────────────────────────
function PageHiring() {
  const [tab, setTab] = useState("Abertos");
  const roles = [
    { id: "1", title: "Senior Frontend Engineer", dept: "Engenharia",   stage: "Entrevista Final", candidates: 3,  deadline: "28 Fev", urgency: "Alta",   urgencyC: "var(--red)",    urgencyBg: "var(--red-tint)" },
    { id: "2", title: "Product Manager",           dept: "Produto",      stage: "Triagem",          candidates: 11, deadline: "10 Mar", urgency: "Normal", urgencyC: "var(--blue)",   urgencyBg: "var(--blue-tint)" },
    { id: "3", title: "UX/UI Designer Pleno",      dept: "Design",       stage: "Teste Técnico",    candidates: 7,  deadline: "05 Mar", urgency: "Alta",   urgencyC: "var(--red)",    urgencyBg: "var(--red-tint)" },
    { id: "4", title: "DevOps Engineer",           dept: "Infra",        stage: "Triagem",          candidates: 5,  deadline: "15 Mar", urgency: "Normal", urgencyC: "var(--blue)",   urgencyBg: "var(--blue-tint)" },
    { id: "5", title: "Data Analyst",              dept: "Dados",        stage: "Oferta enviada",   candidates: 1,  deadline: "20 Fev", urgency: "Crítica",urgencyC: "var(--orange)", urgencyBg: "var(--orange-tint)" },
    { id: "6", title: "Customer Success Manager",  dept: "Comercial",    stage: "Encerrada",        candidates: 22, deadline: "10 Fev", urgency: "—",      urgencyC: "var(--text4)",  urgencyBg: "var(--surface-inset)" },
  ];
  const funnel = [
    { stage: "Inscrições", count: 87, color: "var(--blue)" },
    { stage: "Triagem",    count: 41, color: "var(--purple)" },
    { stage: "Técnico",    count: 18, color: "var(--orange)" },
    { stage: "Entrevista", count: 9,  color: "var(--teal)" },
    { stage: "Oferta",     count: 3,  color: "var(--green)" },
  ];
  const filtered = roles.filter(r => tab === "Todos" || (tab === "Abertos" ? r.stage !== "Encerrada" : r.stage === "Encerrada"));
  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">Recrutamento</span>
        <span className="sec-count">{roles.filter(r => r.stage !== "Encerrada").length} vagas abertas</span>
        <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }}><Icon name="plus" size={13} />Nova Vaga</button>
      </div>
      <div className="hire-grid">
        <div className="panel">
          <div className="panel-head"><div className="panel-title">Funil de Candidatos</div><div className="panel-sub">Todas as vagas</div></div>
          <div className="panel-divider" />
          <div style={{ padding: "14px 20px 18px" }}>
            {funnel.map((f, i) => (
              <div key={f.stage} className="hire-funnel-row" style={{ animationDelay: `${i * 60}ms` }}>
                <div className="hire-funnel-stage">{f.stage}</div>
                <div className="hire-funnel-bar-wrap">
                  <div className="hire-funnel-bar" style={{ width: `${(f.count / 87) * 100}%`, background: f.color }} />
                </div>
                <div className="hire-funnel-count" style={{ color: f.color }}>{f.count}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head"><div className="panel-title">Métricas</div></div>
          <div className="panel-divider" />
          <div style={{ padding: "10px 0" }}>
            {[
              { label: "Tempo médio de contratação", val: "24 dias", icon: "clock",    color: "var(--blue)" },
              { label: "Taxa de aceitação de oferta",val: "78%",     icon: "check-circle", color: "var(--green)" },
              { label: "Custo por contratação",      val: "R$ 3.2k", icon: "briefcase",color: "var(--orange)" },
              { label: "Entrevistas esta semana",    val: "7",       icon: "users",    color: "var(--purple)" },
            ].map(m => (
              <div key={m.label} className="hire-metric-row">
                <div className="hire-metric-icon" style={{ background: m.color + "18", color: m.color }}><Icon name={m.icon} size={14} sw={1.5} /></div>
                <div className="hire-metric-label">{m.label}</div>
                <div className="hire-metric-val" style={{ color: m.color }}>{m.val}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="panel" style={{ marginTop: 12 }}>
        <div className="panel-head">
          <div className="panel-title">Vagas</div>
          <div className="filter-tabs" style={{ marginLeft: "auto" }}>
            {["Abertos","Encerrados","Todos"].map(t => <div key={t} className={`f-tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>{t}</div>)}
          </div>
        </div>
        <div className="panel-divider" />
        {filtered.map(r => (
          <div key={r.id} className="hire-role-row">
            <div className="hire-role-info">
              <div className="hire-role-title">{r.title}</div>
              <div className="hire-role-dept">{r.dept} · {r.candidates} candidato{r.candidates !== 1 ? "s" : ""} · Prazo: {r.deadline}</div>
            </div>
            <div className="hire-role-stage">{r.stage}</div>
            <div className="hire-role-urgency" style={{ background: r.urgencyBg, color: r.urgencyC }}>{r.urgency}</div>
          </div>
        ))}
        <div className="add-row"><Icon name="plus" /><span>Nova vaga</span></div>
      </div>
    </div>
  );
}

// ─── PAGE: PULSE DA EMPRESA ───────────────────────────────────────────────────
function PagePulse({ team }: { team: TeamMember[] }) {
  const sentiment = [
    { label: "Satisfação geral",    score: 82, icon: "smile",       color: "var(--green)" },
    { label: "Carga de trabalho",   score: 61, icon: "zap",         color: "var(--orange)" },
    { label: "Reconhecimento",      score: 74, icon: "star",        color: "var(--blue)" },
    { label: "Alinhamento com missão", score: 89, icon: "target",   color: "var(--purple)" },
  ];
  const events = [
    { title: "Offsite T1 2025",          date: "25 Fev", type: "Evento",      color: "var(--blue)" },
    { title: "Onboarding — Lucas M.",     date: "03 Mar", type: "RH",          color: "var(--green)" },
    { title: "Revisão de desempenho Q1",  date: "15 Mar", type: "Avaliação",   color: "var(--orange)" },
    { title: "Encerramento sprint #15",   date: "22 Mar", type: "Engenharia",  color: "var(--purple)" },
  ];
  const birthdays = team.filter((_, i) => i < 3);
  const onlineCount = team.filter(m => m.status === "online").length;
  return (
    <div>
      <div className="sec-head"><span className="sec-title">Pulse da Empresa</span><span className="sec-count">Semana 7 · 2025</span></div>
      <div className="pulse-top-grid">
        <div className="panel">
          <div className="panel-head"><div><div className="panel-title">Sentimento da Equipe</div><div className="panel-sub">Última pesquisa · 14 Fev</div></div><span className="pulse-response-badge">76% de respostas</span></div>
          <div className="panel-divider" />
          <div style={{ padding: "12px 20px 16px" }}>
            {sentiment.map((s, i) => (
              <div key={s.label} className="pulse-sentiment-row" style={{ animationDelay: `${i * 80}ms` }}>
                <div className="pulse-sent-label">{s.label}</div>
                <div className="pulse-sent-bar-wrap">
                  <div className="pulse-sent-bar" style={{ width: `${s.score}%`, background: s.color }} />
                </div>
                <div className="pulse-sent-score" style={{ color: s.color }}>{s.score}%</div>
              </div>
            ))}
          </div>
        </div>
        <div className="panel">
          <div className="panel-head"><div className="panel-title">Status da Equipe</div></div>
          <div className="panel-divider" />
          <div className="pulse-status-stats">
            <div className="pulse-stat-circle" style={{ "--c": "var(--green)" } as React.CSSProperties}>
              <div className="pulse-stat-num">{onlineCount}</div>
              <div className="pulse-stat-lbl">Online</div>
            </div>
            <div className="pulse-stat-circle" style={{ "--c": "var(--orange)" } as React.CSSProperties}>
              <div className="pulse-stat-num">{team.filter(m => m.status === "away").length}</div>
              <div className="pulse-stat-lbl">Ausente</div>
            </div>
            <div className="pulse-stat-circle" style={{ "--c": "var(--text4)" } as React.CSSProperties}>
              <div className="pulse-stat-num">{team.filter(m => m.status === "offline").length}</div>
              <div className="pulse-stat-lbl">Offline</div>
            </div>
          </div>
          <div className="panel-divider" style={{ margin: "0 20px" }} />
          <div style={{ padding: "10px 20px 14px" }}>
            <div className="settings-section-label" style={{ padding: "6px 0", fontSize: 10 }}>Aniversários este mês 🎂</div>
            {birthdays.map(m => (
              <div key={m.id} className="pulse-bday-row">
                <div className="team-av" style={{ background: m.avatarGradient, width: 28, height: 28, fontSize: 10 }}>{m.initials}<div className={`online-dot${m.status !== "online" ? " " + m.status : ""}`} /></div>
                <div className="pulse-bday-name">{m.name}</div>
                <div className="pulse-bday-date">+{Math.floor(Math.random()*25)+1} Fev</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="fin-grid" style={{ marginTop: 12 }}>
        <div className="panel">
          <div className="panel-head"><div className="panel-title">Próximos Eventos</div><button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }}><Icon name="plus" size={13} />Evento</button></div>
          <div className="panel-divider" />
          {events.map(ev => (
            <div key={ev.title} className="pulse-event-row">
              <div className="pulse-event-stripe" style={{ background: ev.color }} />
              <div className="pulse-event-info">
                <div className="pulse-event-title">{ev.title}</div>
                <div className="pulse-event-meta"><span className="pulse-event-type" style={{ color: ev.color, background: ev.color + "18" }}>{ev.type}</span>{ev.date}</div>
              </div>
            </div>
          ))}
        </div>
        <div className="panel">
          <div className="panel-head"><div className="panel-title">Reconhecimentos</div><button className="btn btn-secondary btn-sm" style={{ marginLeft: "auto" }}><Icon name="plus" size={13} />Dar kudos</button></div>
          <div className="panel-divider" />
          {[
            { from: "Rafael A.", to: "Ana Beatriz",  msg: "Entrega incrível do Dashboard v2 🚀", time: "Hoje" },
            { from: "Mariana C.", to: "Pedro Souza", msg: "Deploy zero-downtime, mestre 🏆",     time: "Ontem" },
            { from: "Juliana R.", to: "Lucas M.",    msg: "Boas-vindas ao time! 🎉",             time: "3 dias" },
          ].map((k, i) => (
            <div key={i} className="pulse-kudos-row">
              <div className="pulse-kudos-header">
                <span className="pulse-kudos-from">{k.from}</span>
                <span className="pulse-kudos-arrow">→</span>
                <span className="pulse-kudos-to">{k.to}</span>
                <span className="pulse-kudos-time">{k.time}</span>
              </div>
              <div className="pulse-kudos-msg">{k.msg}</div>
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
export default function App() {
  const [authed, setAuthed]     = useState(false);
  const [page, setPage]         = useState<Page>("overview");
  const [role, setRole]         = useState<Role>("admin");
  const [roleName, setRoleName] = useState<RoleName>("admin");
  const [dark, setDark]         = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);

  const [user, setUser]               = useState<User | null>(null);
  const [stats, setStats]             = useState<Stats | null>(null);
  const [messages, setMessages]       = useState<Message[]>([]);
  const [tasks, setTasks]             = useState<Task[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [team, setTeam]               = useState<TeamMember[]>([]);
  const [activity, setActivity]       = useState<Activity[]>([]);
  const [projects, setProjects]       = useState<Project[]>([]);
  const [okrs, setOkrs]               = useState<OKR[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [newTaskOpen, setNewTaskOpen] = useState(false);

  useEffect(() => { document.documentElement.setAttribute("data-theme", dark ? "dark" : ""); }, [dark]);
  useEffect(() => { if (!authed) return; fetchCurrentUser(role).then(setUser); }, [role, authed]);
  useEffect(() => {
    if (!authed) return;
    fetchStats().then(setStats); fetchMessages().then(setMessages);
    fetchTasks().then(setTasks); fetchNotifications().then(setNotifications);
    fetchTeam().then(setTeam); fetchActivity().then(setActivity);
    fetchProjects().then(setProjects); fetchOKRs().then(setOkrs);
    fetchAnnouncements().then(setAnnouncements);
  }, [authed]);

  const nav = useCallback((p: Page) => { setPage(p); setSidebarOpen(false); }, []);
  const notifCount = notifications.filter(n => n.isNew).length;

  const handleAddTask = (task: Task) => {
    setTasks(p => [task, ...p]);
    setStats(p => p ? { ...p, todo: p.todo + 1, todoPending: p.todoPending + 1 } : p);
  };

  const handleUpdateUser = (name: string, dept: string) => {
    setUser(p => p ? { ...p, name, dept } : p);
  };

  const handleLogout = () => { setAuthed(false); setPage("overview"); };
  const handleDeleteAccount = () => { setAuthed(false); setPage("overview"); };

  if (!authed) return <AuthScreen onLogin={() => setAuthed(true)} dark={dark} onToggleDark={() => setDark(v => !v)} />;
  if (!user || !stats) return null;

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
              <button className="btn btn-secondary btn-sm" onClick={() => { setRoleName("admin"); setRole("admin"); }}>
                <Icon name="shield" size={13} />Entrar como Admin (demo)
              </button>
              <button className="btn btn-secondary btn-sm" onClick={() => { setAuthed(false); }}>
                <Icon name="log-out" size={13} />Sair
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  const navLinks = [
    { page: "overview" as Page,       icon: "layout-grid",  label: "Visão Geral" },
    { page: "inbox" as Page,          icon: "mail",         label: "Inbox",         count: stats.inbox,       countClass: "" },
    { page: "todo" as Page,           icon: "check-square", label: "To-Do",         count: stats.todoPending, countClass: "green-badge" },
    { page: "notifications" as Page,  icon: "bell",         label: "Notificações",  count: notifCount,        countClass: "red-badge" },
    { page: "calendar" as Page,       icon: "calendar",     label: "Calendário" },
  ];
  const adminLinks = [
    { page: "team" as Page,           icon: "users",       label: "Equipe",        count: team.length, countClass: "" },
    { page: "projects" as Page,       icon: "folder",      label: "Projetos" },
    { page: "okr" as Page,            icon: "target",      label: "OKRs & Metas" },
    { page: "reports" as Page,        icon: "bar-chart-2", label: "Relatórios" },
    { page: "finances" as Page,       icon: "briefcase",   label: "Financeiro" },
    { page: "hiring" as Page,         icon: "user-plus",   label: "Recrutamento" },
    { page: "pulse" as Page,          icon: "zap",         label: "Pulse" },
    { page: "announcements" as Page,  icon: "megaphone",   label: "Comunicados" },
  ];

  return (
    <>
      <div className="bg-canvas">{[1,2,3,4,5].map(i => <div key={i} className="bg-blob" />)}</div>

      <NewTaskModal open={newTaskOpen} onClose={() => setNewTaskOpen(false)} onAdd={handleAddTask} team={team} />

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <div className="app">
        <aside className={`sidebar${sidebarOpen ? " sidebar-open" : ""}`}>
          <div className="sidebar-top">
            <div className="logo-area">
              <div className="logo-mark"><Icon name="layout-dashboard" size={15} sw={1.5} /></div>
              <div><div className="logo-name">Monitor Board</div><div className="logo-version">Inserth · v3.0</div></div>
            </div>
            <div className="role-chip" style={{ background: ROLE_META[roleName].bg, color: ROLE_META[roleName].sidebarColor, borderColor: ROLE_META[roleName].sidebarColor + "30" }}>
              <div className="role-chip-dot" style={{ background: ROLE_META[roleName].sidebarColor }} /><span>{ROLE_META[roleName].label}</span>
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

            {role === "admin" && (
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
            {(role === "admin" || isSimulating) && (
              <div className="admin-role-manager">
                <div className="arm-label"><Icon name="key" size={11} sw={2} />Simular cargo</div>
                <select className="arm-select" value={roleName} onChange={e => {
                  const rn = e.target.value as RoleName;
                  if (rn === "pending") return;
                  setRoleName(rn);
                  const isAdminRole = ["owner","admin","manager","tech_lead","hr","recruiter","finance","legal"].includes(rn);
                  setRole(isAdminRole ? "admin" : "employee");
                  setIsSimulating(true);
                  nav("overview");
                }}>
                  <optgroup label="Liderança">
                    <option value="owner">Owner</option>
                    <option value="admin">Admin</option>
                    <option value="manager">Manager</option>
                    <option value="tech_lead">Tech Lead</option>
                    <option value="team_lead">Team Lead</option>
                  </optgroup>
                  <optgroup label="Gestão & Suporte">
                    <option value="hr">RH / Pessoas</option>
                    <option value="recruiter">Recrutamento</option>
                    <option value="finance">Financeiro</option>
                    <option value="legal">Jurídico</option>
                    <option value="data_analyst">Data Analyst</option>
                  </optgroup>
                  <optgroup label="Engenharia">
                    <option value="senior_dev">Senior Dev</option>
                    <option value="junior_dev">Junior Dev</option>
                    <option value="devops">DevOps</option>
                    <option value="qa_engineer">QA Engineer</option>
                  </optgroup>
                  <optgroup label="Design & Produto">
                    <option value="senior_designer">Senior Designer</option>
                    <option value="junior_designer">Junior Designer</option>
                    <option value="senior_pm">Senior PM</option>
                    <option value="junior_pm">Junior PM</option>
                  </optgroup>
                  <optgroup label="Outros">
                    <option value="employee">Funcionário</option>
                    <option value="intern">Estagiário</option>
                  </optgroup>
                </select>
                {isSimulating && (
                  <button className="arm-reset-btn" onClick={() => {
                    setRoleName("admin"); setRole("admin"); setIsSimulating(false); nav("overview");
                  }}>
                    <Icon name="x" size={11} sw={2} />Voltar ao Admin
                  </button>
                )}
              </div>
            )}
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
            <div className={`page${page === "inbox"         ? " active" : ""}`}><PageInbox messages={messages} /></div>
            <div className={`page${page === "todo"          ? " active" : ""}`}><PageTodo tasks={tasks} onNewTask={() => setNewTaskOpen(true)} /></div>
            <div className={`page${page === "notifications" ? " active" : ""}`}><PageNotifications notifications={notifications} /></div>
            <div className={`page${page === "calendar"      ? " active" : ""}`}><PageCalendar /></div>
            <div className={`page${page === "team"          ? " active" : ""}`}><PageTeam team={team} /></div>
            <div className={`page${page === "projects"      ? " active" : ""}`}><PageProjects projects={projects} /></div>
            <div className={`page${page === "okr"           ? " active" : ""}`}><PageOKR okrs={okrs} /></div>
            <div className={`page${page === "reports"       ? " active" : ""}`}><PageReports /></div>
            <div className={`page${page === "announcements" ? " active" : ""}`}><PageAnnouncements announcements={announcements} /></div>
            <div className={`page${page === "finances"      ? " active" : ""}`}><PageFinances /></div>
            <div className={`page${page === "hiring"        ? " active" : ""}`}><PageHiring /></div>
            <div className={`page${page === "pulse"         ? " active" : ""}`}><PagePulse team={team} /></div>
            <div className={`page${page === "settings"      ? " active" : ""}`}>
              <PageSettings user={user} dark={dark} onToggleDark={() => setDark(v => !v)} onLogout={handleLogout} onDeleteAccount={handleDeleteAccount} onUpdateUser={handleUpdateUser} roleName={roleName} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}