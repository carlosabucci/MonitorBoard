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

type Page = "overview" | "inbox" | "todo" | "notifications" | "calendar" | "team" | "projects" | "okr" | "reports" | "announcements" | "settings";
type Role = "admin" | "employee";

const PAGE_TITLES: Record<Page, string> = {
  overview: "Visão Geral", inbox: "Inbox", todo: "To-Do",
  notifications: "Notificações", calendar: "Calendário", team: "Equipe",
  projects: "Projetos", okr: "OKRs & Metas", reports: "Relatórios",
  announcements: "Comunicados", settings: "Preferências",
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

function Icon({ name, size = 15, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
  const icons: Record<string, JSX.Element> = {
    "layout-dashboard": <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    "layout-grid": <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
    "mail": <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></>,
    "check-square": <><path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
    "bell": <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></>,
    "calendar": <><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></>,
    "users": <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    "folder": <><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></>,
    "target": <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>,
    "bar-chart-2": <><path d="M18 20V10M12 20V4M6 20v-6"/></>,
    "megaphone": <><path d="m3 11 19-9-9 19-2-8-8-2z"/></>,
    "settings": <><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></>,
    "more-horizontal": <><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></>,
    "search": <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></>,
    "moon": <><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/></>,
    "sun": <><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></>,
    "user-circle": <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/></>,
    "x": <><path d="M18 6 6 18M6 6l12 12"/></>,
    "plus": <><path d="M5 12h14M12 5v14"/></>,
    "chevron-right": <><path d="m9 18 6-6-6-6"/></>,
    "chevron-left": <><path d="m15 18-6-6 6-6"/></>,
    "check-circle": <><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></>,
    "alert-circle": <><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></>,
    "user-plus": <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></>,
    "file-text": <><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14,2 14,8 20,8"/><path d="M10 13H8M16 17H8M16 13h-2"/></>,
    "user": <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    "lock": <><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></>,
    "globe": <><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></>,
    "palette": <><circle cx="13.5" cy="6.5" r=".5"/><circle cx="17.5" cy="10.5" r=".5"/><circle cx="8.5" cy="7.5" r=".5"/><circle cx="6.5" cy="12.5" r=".5"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/></>,
    "shield": <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
    "download": <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>,
  };
  const d = icons[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {d || null}
    </svg>
  );
}

function Toggle({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  return <div className={`toggle${on ? " on" : ""}`} onClick={onToggle} />;
}

function renderActivityText(text: string, bolds: string[]) {
  let result = text;
  const parts: JSX.Element[] = [];
  const segments = text.split(/\{([^}]+)\}/g);
  let k = 0;
  for (let i = 0; i < segments.length; i++) {
    if (i % 2 === 0) {
      if (segments[i]) parts.push(<span key={k++}>{segments[i]}</span>);
    } else {
      parts.push(<strong key={k++}>{segments[i]}</strong>);
    }
  }
  return parts;
}

function PageOverview({ user, stats, messages, tasks, activity, onNav }: {
  user: User; stats: Stats; messages: Message[]; tasks: Task[];
  activity: Activity[]; onNav: (p: Page) => void;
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
        <div className="stat-card c-blue" onClick={() => onNav("inbox")}>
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
        {user.role === "admin" && (
          <div className="stat-card c-purple" onClick={() => onNav("team")}>
            <div className="stat-icon c-purple"><Icon name="users" size={18} /></div>
            <div className="stat-num c-purple">{stats.onlineNow}</div>
            <div className="stat-label">Online Agora</div>
            <div className="stat-sub">{stats.onlineTotal} total</div>
          </div>
        )}
      </div>

      <div className="overview-grid">
        <div className="overview-col">
          <div className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-title">Inbox Recente</div>
                <div className="panel-sub">Mensagens</div>
              </div>
              <span className="panel-action" onClick={() => onNav("inbox")}>Ver tudo</span>
            </div>
            <div className="panel-divider" />
            {messages.slice(0, 4).map(m => (
              <div key={m.id} className="msg-item">
                {m.unread && <div className="msg-unread-dot" />}
                <div className="msg-av" style={{ background: m.avatarColor }}>{m.initials}</div>
                <div className="msg-body">
                  <div className="msg-name">{m.name}</div>
                  <div className="msg-preview">{m.preview}</div>
                </div>
                <div className="msg-time">{m.time}</div>
              </div>
            ))}
          </div>

          <div className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-title">Atividade Recente</div>
                <div className="panel-sub">Equipe</div>
              </div>
            </div>
            <div className="panel-divider" />
            {activity.map((a, i) => (
              <div key={a.id} className="activity-row">
                <div className="act-line">
                  <div className="act-dot" style={{ background: a.dotColor }} />
                  {i < activity.length - 1 && <div className="act-connector" />}
                </div>
                <div className="act-content">
                  <div className="act-text">{renderActivityText(a.text, a.boldParts)}</div>
                  <div className="act-time">{a.time}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="overview-col">
          <div className="panel">
            <div className="panel-head">
              <div>
                <div className="panel-title">Tarefas Pendentes</div>
                <div className="panel-sub">Hoje</div>
              </div>
              <span className="panel-action" onClick={() => onNav("todo")}>Ver tudo</span>
            </div>
            <div className="panel-divider" />
            {tasks.slice(0, 5).map(t => (
              <div key={t.id} className="task-row">
                <div
                  className={`t-check${(tasksDone[t.id] ?? t.done) ? " done" : ""}`}
                  onClick={() => setTasksDone(p => ({ ...p, [t.id]: !p[t.id] }))}
                />
                <div className="t-info">
                  <div className={`t-title${(tasksDone[t.id] ?? t.done) ? " done" : ""}`}>{t.title}</div>
                  <div className="t-meta">
                    <span className={`t-tag ${t.tagClass}`}>{t.tag}</span>
                    <span className="t-date">{t.date}</span>
                  </div>
                </div>
                <div className="t-assignee" style={{ background: t.assigneeColor }}>{t.assigneeInitials}</div>
              </div>
            ))}
            <div className="add-row"><Icon name="plus" /><span>Nova tarefa</span></div>
          </div>

          <div className="panel">
            <div className="panel-head">
              <div className="panel-title">Tarefas por Dia</div>
            </div>
            <div className="panel-divider" />
            <div className="chart-bars">
              {CHART_DATA.map(d => (
                <div key={d.label} className="chart-col">
                  <div className="chart-bar-wrap">
                    <div className="chart-bar" style={{ height: `${d.tasks}%`, background: "var(--blue)", opacity: 0.7 }} />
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
      </div>
    </div>
  );
}

function PageInbox({ messages }: { messages: Message[] }) {
  const [tab, setTab] = useState("Todos");
  const tabs = ["Todos", "Não lidas", "Arquivadas"];
  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">Inbox</span>
        <span className="sec-count">{messages.length} mensagens</span>
      </div>
      <div className="panel">
        <div className="filter-row">
          {tabs.map(t => (
            <div key={t} className={`f-tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>{t}</div>
          ))}
        </div>
        <div className="panel-divider" />
        {messages.map(m => (
          <div key={m.id} className="msg-item">
            {m.unread && <div className="msg-unread-dot" />}
            <div className="msg-av" style={{ background: m.avatarColor }}>{m.initials}</div>
            <div className="msg-body">
              <div className="msg-name">{m.name}</div>
              <div className="msg-preview">{m.preview}</div>
            </div>
            <div className="msg-time">{m.time}</div>
          </div>
        ))}
        <div className="add-row"><Icon name="plus" /><span>Nova mensagem</span></div>
      </div>
    </div>
  );
}

function PageTodo({ tasks }: { tasks: Task[] }) {
  const [items, setItems] = useState(tasks);
  const [tab, setTab] = useState("Todas");
  const tabs = ["Todas", "Hoje", "Esta semana", "Concluídas"];

  const toggle = (id: string) =>
    setItems(p => p.map(t => t.id === id ? { ...t, done: !t.done } : t));

  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">To-Do</span>
        <span className="sec-count">{items.filter(t => !t.done).length} pendentes</span>
      </div>
      <div className="panel">
        <div className="filter-row">
          {tabs.map(t => <div key={t} className={`f-tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>{t}</div>)}
        </div>
        <div className="panel-divider" />
        {items.map(t => (
          <div key={t.id} className="task-row">
            <div className={`t-check${t.done ? " done" : ""}`} onClick={() => toggle(t.id)} />
            <div className="t-info">
              <div className={`t-title${t.done ? " done" : ""}`}>{t.title}</div>
              <div className="t-meta">
                <span className={`t-tag ${t.tagClass}`}>{t.tag}</span>
                <span className="t-date">{t.date}</span>
              </div>
            </div>
            <div className="t-assignee" style={{ background: t.assigneeColor }}>{t.assigneeInitials}</div>
          </div>
        ))}
        <div className="add-row"><Icon name="plus" /><span>Nova tarefa</span></div>
      </div>
    </div>
  );
}

function PageNotifications({ notifications }: { notifications: Notification[] }) {
  const [tab, setTab] = useState("Todas");
  const tabs = ["Todas", "Novas", "Sistema"];
  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">Notificações</span>
        <span className="sec-count">{notifications.filter(n => n.isNew).length} novas</span>
      </div>
      <div className="panel">
        <div className="filter-row">
          {tabs.map(t => <div key={t} className={`f-tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>{t}</div>)}
        </div>
        <div className="panel-divider" />
        {notifications.map(n => (
          <div key={n.id} className={`notif-row${n.isNew ? " is-new" : ""}`}>
            <div className="notif-ico" style={{ background: n.iconBg, color: n.iconColor }}>
              <Icon name={n.icon} size={16} />
            </div>
            <div className="notif-content">
              <div className="notif-title">{n.title}</div>
              <div className="notif-body">{n.body}</div>
              <div className="notif-time">{n.time}</div>
            </div>
            {n.isNew && <div className="notif-new-pill">Nova</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

function PageCalendar() {
  const [date, setDate] = useState(new Date());
  const y = date.getFullYear();
  const m = date.getMonth();
  const today = new Date();
  const firstDay = new Date(y, m, 1).getDay();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const prevDays = new Date(y, m, 0).getDate();
  const eventDays = [5, 10, 14, 18, 22, 25];
  const monthName = date.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

  const cells: { day: number; current: boolean; hasEvent: boolean; isToday: boolean }[] = [];
  for (let i = firstDay - 1; i >= 0; i--) cells.push({ day: prevDays - i, current: false, hasEvent: false, isToday: false });
  for (let d = 1; d <= daysInMonth; d++) {
    const isToday = d === today.getDate() && m === today.getMonth() && y === today.getFullYear();
    cells.push({ day: d, current: true, hasEvent: eventDays.includes(d), isToday });
  }
  while (cells.length < 42) cells.push({ day: cells.length - daysInMonth - firstDay + 2, current: false, hasEvent: false, isToday: false });

  return (
    <div>
      <div className="sec-head"><span className="sec-title">Calendário</span></div>
      <div className="panel" style={{ padding: "0" }}>
        <div style={{ padding: "16px 20px 12px", display: "flex", alignItems: "center" }}>
          <div className="panel-title" style={{ flex: 1, textTransform: "capitalize" }}>{monthName}</div>
          <div style={{ display: "flex", gap: 4 }}>
            <div className="tb-btn" onClick={() => setDate(new Date(y, m - 1))}><Icon name="chevron-left" size={14} /></div>
            <div className="tb-btn" onClick={() => setDate(new Date(y, m + 1))}><Icon name="chevron-right" size={14} /></div>
          </div>
        </div>
        <div className="panel-divider" />
        <div style={{ padding: "12px 16px 16px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,30px)", gap: 2, marginBottom: 4 }}>
            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map(d => (
              <div key={d} style={{ textAlign: "center", fontSize: 10, fontWeight: 600, color: "var(--text4)", padding: "3px 0", textTransform: "uppercase", letterSpacing: "0.06em" }}>{d}</div>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7,30px)", gap: 2 }}>
            {cells.map((c, i) => (
              <div key={i} style={{
                textAlign: "center", fontSize: "12.5px", padding: "5px 3px",
                cursor: "pointer", borderRadius: c.isToday ? "50%" : "6px",
                color: c.isToday ? "white" : c.current ? "var(--text2)" : "var(--text4)",
                background: c.isToday ? "var(--blue)" : undefined,
                fontWeight: c.isToday ? 700 : 400,
                boxShadow: c.isToday ? "0 2px 2px var(--blue-glow)" : undefined,
                position: "relative",
              }}>
                {c.day}
                {c.hasEvent && !c.isToday && (
                  <div style={{ position: "absolute", bottom: 2, left: "50%", transform: "translateX(-50%)", width: 4, height: 4, background: "var(--blue)", borderRadius: "50%" }} />
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function PageTeam({ team }: { team: TeamMember[] }) {
  const [tab, setTab] = useState("Todos");
  const tabs = ["Todos", "Online", "Ausente", "Offline"];
  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">Equipe</span>
        <span className="sec-count">{team.length} membros</span>
      </div>
      <div className="panel">
        <div className="filter-row">
          {tabs.map(t => <div key={t} className={`f-tab${tab === t ? " active" : ""}`} onClick={() => setTab(t)}>{t}</div>)}
        </div>
        <div className="panel-divider" />
        {team.map(m => (
          <div key={m.id} className="team-row">
            <div className="team-av" style={{ background: m.avatarGradient }}>
              {m.initials}
              <div className={`online-dot${m.status !== "online" ? " " + m.status : ""}`} />
            </div>
            <div className="team-info">
              <div className="team-name">{m.name}</div>
              <div className="team-dept">{m.dept}</div>
            </div>
            <div className="team-role-badge" style={{ background: m.roleBg, color: m.roleColor }}>{m.role}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PageProjects({ projects }: { projects: Project[] }) {
  const avatarColors = ["#0071e3", "#5856d6", "#af52de", "#28cd41", "#ff9500"];
  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">Projetos</span>
        <span className="sec-count">{projects.length} ativos</span>
      </div>
      <div className="panel">
        <div className="panel-head">
          <div className="panel-title">Todos os Projetos</div>
          <button className="btn btn-primary btn-sm"><Icon name="plus" size={13} />Novo Projeto</button>
        </div>
        <div className="panel-divider" />
        {projects.map(p => (
          <div key={p.id} className="project-row">
            <div className="project-info">
              <div className="project-name">{p.name}</div>
              <div className="project-meta">
                <div className="project-team">
                  {p.team.map((t, i) => (
                    <div key={i} className="project-av" style={{ background: avatarColors[i % avatarColors.length] }}>{t}</div>
                  ))}
                </div>
                <span className="project-deadline">Prazo: {p.deadline}</span>
              </div>
              <div className="progress-wrap" style={{ marginTop: 8 }}>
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

function PageOKR({ okrs }: { okrs: OKR[] }) {
  return (
    <div>
      <div className="sec-head"><span className="sec-title">OKRs & Metas</span></div>
      <div className="panel">
        <div className="panel-head">
          <div className="panel-title">Metas do Trimestre</div>
          <div className="panel-sub" style={{ marginTop: 0 }}>T1 2025</div>
        </div>
        <div className="panel-divider" />
        {okrs.map(o => (
          <div key={o.id} className={`goal-item ${o.colorClass}`}>
            <div className="goal-head">
              <div className="goal-title">{o.title}</div>
              <div className="goal-pct">{o.progress}%</div>
            </div>
            <div className="goal-bar"><div className="goal-bar-fill" style={{ width: `${o.progress}%` }} /></div>
            <div className="goal-desc">{o.description}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PageReports() {
  const kpis = [
    { label: "Receita MRR", val: "R$148k", trend: "↑ 12%", up: true },
    { label: "NPS Score", val: "74", trend: "↑ 6pts", up: true },
    { label: "Churn Rate", val: "2.1%", trend: "↓ 0.4%", up: false },
    { label: "Tickets Abertos", val: "38", trend: "↓ 14%", up: true },
  ];
  return (
    <div>
      <div className="sec-head"><span className="sec-title">Relatórios</span></div>
      <div className="panel">
        <div className="panel-head">
          <div>
            <div className="panel-title">KPIs do Mês</div>
            <div className="panel-sub">Fevereiro 2025</div>
          </div>
          <button className="btn btn-secondary btn-sm"><Icon name="download" size={13} />Exportar</button>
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

function PageAnnouncements({ announcements }: { announcements: Announcement[] }) {
  return (
    <div>
      <div className="sec-head">
        <span className="sec-title">Comunicados</span>
        <span className="sec-count">{announcements.length} publicados</span>
      </div>
      <div className="panel">
        <div className="panel-head">
          <div className="panel-title">Comunicados da Equipe</div>
          <button className="btn btn-primary btn-sm"><Icon name="plus" size={13} />Novo</button>
        </div>
        <div className="panel-divider" />
        {announcements.map(a => (
          <div key={a.id} className="announce-item">
            <div className="ann-head">
              <div className="ann-tag" style={{ background: a.tagBg, color: a.tagColor }}>{a.tag}</div>
              <div className="ann-title">{a.title}</div>
              <div className="ann-date">{a.date}</div>
            </div>
            <div className="ann-body">{a.body}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PageSettings({ user, dark, onToggleDark }: { user: User; dark: boolean; onToggleDark: () => void }) {
  const [notifs, setNotifs] = useState(true);
  const [sound, setSound] = useState(false);
  const [twofa, setTwofa] = useState(true);
  const [compact, setCompact] = useState(false);

  return (
    <div className="settings-wrap">
      <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "0 0 22px", borderBottom: "1px solid var(--divider)", marginBottom: 20 }}>
        <div style={{ width: 56, height: 56, borderRadius: "50%", background: user.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, fontWeight: 700, color: "white" }}>{user.initials}</div>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, color: "var(--text)", letterSpacing: "-0.04em" }}>{user.name}</div>
          <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 2 }}>{user.role === "admin" ? "Administrador" : "Funcionário"} · Inserth</div>
        </div>
        <button className="btn btn-secondary btn-sm" style={{ marginLeft: "auto" }}>Editar perfil</button>
      </div>

      <div className="settings-section">
        <div className="settings-section-title">Conta</div>
        <div className="settings-row">
          <div className="settings-row-icon" style={{ background: "var(--blue-tint)", color: "var(--blue)" }}><Icon name="user" size={15} /></div>
          <div className="settings-row-info"><div className="settings-row-title">Informações pessoais</div><div className="settings-row-sub">Nome, email e cargo</div></div>
          <div className="settings-row-right"><div className="chevron"><Icon name="chevron-right" size={14} /></div></div>
        </div>
        <div className="settings-row">
          <div className="settings-row-icon" style={{ background: "var(--red-tint)", color: "var(--red)" }}><Icon name="lock" size={15} /></div>
          <div className="settings-row-info"><div className="settings-row-title">Segurança</div><div className="settings-row-sub">Senha e autenticação 2FA</div></div>
          <div className="settings-row-right">
            <span className="settings-row-val" style={{ color: "var(--green)", fontSize: 12, fontWeight: 600 }}>2FA ativo</span>
            <div className="chevron"><Icon name="chevron-right" size={14} /></div>
          </div>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-section-title">Notificações</div>
        <div className="settings-row">
          <div className="settings-row-icon" style={{ background: "var(--orange-tint)", color: "var(--orange)" }}><Icon name="bell" size={15} /></div>
          <div className="settings-row-info"><div className="settings-row-title">Push notifications</div><div className="settings-row-sub">Alertas do sistema e atualizações</div></div>
          <div className="settings-row-right"><Toggle on={notifs} onToggle={() => setNotifs(v => !v)} /></div>
        </div>
        <div className="settings-row">
          <div className="settings-row-icon" style={{ background: "var(--purple-tint)", color: "var(--purple)" }}><Icon name="settings" size={15} /></div>
          <div className="settings-row-info"><div className="settings-row-title">Sons</div><div className="settings-row-sub">Alertas sonoros para mensagens</div></div>
          <div className="settings-row-right"><Toggle on={sound} onToggle={() => setSound(v => !v)} /></div>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-section-title">Aparência</div>
        <div className="settings-row">
          <div className="settings-row-icon" style={{ background: "var(--surface-inset)", color: "var(--text3)" }}><Icon name="moon" size={15} /></div>
          <div className="settings-row-info"><div className="settings-row-title">Tema escuro</div><div className="settings-row-sub">Mudar entre claro e escuro</div></div>
          <div className="settings-row-right"><Toggle on={dark} onToggle={onToggleDark} /></div>
        </div>
        <div className="settings-row">
          <div className="settings-row-icon" style={{ background: "var(--blue-tint)", color: "var(--blue)" }}><Icon name="palette" size={15} /></div>
          <div className="settings-row-info"><div className="settings-row-title">Idioma</div><div className="settings-row-sub">Idioma da interface</div></div>
          <div className="settings-row-right">
            <select className="settings-select"><option>Português (BR)</option><option>English</option><option>Español</option></select>
          </div>
        </div>
        <div className="settings-row">
          <div className="settings-row-icon" style={{ background: "var(--green-tint)", color: "var(--green)" }}><Icon name="layout-grid" size={15} /></div>
          <div className="settings-row-info"><div className="settings-row-title">Modo compacto</div><div className="settings-row-sub">Reduzir espaçamento da interface</div></div>
          <div className="settings-row-right"><Toggle on={compact} onToggle={() => setCompact(v => !v)} /></div>
        </div>
      </div>

      <div className="settings-section">
        <div className="settings-section-title">Privacidade</div>
        <div className="settings-row">
          <div className="settings-row-icon" style={{ background: "var(--green-tint)", color: "var(--green)" }}><Icon name="shield" size={15} /></div>
          <div className="settings-row-info"><div className="settings-row-title">Privacidade e dados</div><div className="settings-row-sub">Controle seus dados pessoais</div></div>
          <div className="settings-row-right"><div className="chevron"><Icon name="chevron-right" size={14} /></div></div>
        </div>
        <div className="settings-row">
          <div className="settings-row-icon" style={{ background: "var(--blue-tint)", color: "var(--blue)" }}><Icon name="globe" size={15} /></div>
          <div className="settings-row-info"><div className="settings-row-title">Integrações</div><div className="settings-row-sub">Slack, Google, Jira e mais</div></div>
          <div className="settings-row-right"><div className="chevron"><Icon name="chevron-right" size={14} /></div></div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<Page>("overview");
  const [role, setRole] = useState<Role>("admin");
  const [dark, setDark] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [okrs, setOkrs] = useState<OKR[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", dark ? "dark" : "");
  }, [dark]);

  useEffect(() => {
    fetchCurrentUser(role).then(setUser);
  }, [role]);

  useEffect(() => {
    fetchStats().then(setStats);
    fetchMessages().then(setMessages);
    fetchTasks().then(setTasks);
    fetchNotifications().then(setNotifications);
    fetchTeam().then(setTeam);
    fetchActivity().then(setActivity);
    fetchProjects().then(setProjects);
    fetchOKRs().then(setOkrs);
    fetchAnnouncements().then(setAnnouncements);
  }, []);

  const nav = useCallback((p: Page) => setPage(p), []);

  const notifCount = notifications.filter(n => n.isNew).length;

  if (!user || !stats) return null;

  const navLinks = [
    { page: "overview" as Page, icon: "layout-grid", label: "Visão Geral" },
    { page: "inbox" as Page, icon: "mail", label: "Inbox", count: stats.inbox },
    { page: "todo" as Page, icon: "check-square", label: "To-Do", count: stats.todoPending, countClass: "green-badge" },
    { page: "notifications" as Page, icon: "bell", label: "Notificações", count: notifCount, countClass: "red-badge" },
    { page: "calendar" as Page, icon: "calendar", label: "Calendário" },
  ];

  const adminLinks = [
    { page: "team" as Page, icon: "users", label: "Equipe", count: team.length },
    { page: "projects" as Page, icon: "folder", label: "Projetos" },
    { page: "okr" as Page, icon: "target", label: "OKRs & Metas" },
    { page: "reports" as Page, icon: "bar-chart-2", label: "Relatórios" },
    { page: "announcements" as Page, icon: "megaphone", label: "Comunicados" },
  ];

  return (
    <>
      <div className="bg-canvas">
        {[1, 2, 3, 4, 5].map(i => <div key={i} className="bg-blob" />)}
      </div>

      <div className="app">
        <aside className="sidebar">
          <div className="sidebar-top">
            <div className="logo-area">
              <div className="logo-mark"><Icon name="layout-dashboard" size={15} sw={1.5} /></div>
              <div>
                <div className="logo-name">Monitor Board</div>
                <div className="logo-version">Inserth · v3.0</div>
              </div>
            </div>

            <div className="role-chip" style={role === "admin"
              ? { background: "var(--blue-tint)", color: "var(--blue)", borderColor: "rgba(0,113,227,0.18)" }
              : { background: "var(--green-tint)", color: "var(--green)", borderColor: "rgba(40,205,65,0.18)" }
            }>
              <div className="role-chip-dot" />
              <span>{role === "admin" ? "Administrador" : "Funcionário"}</span>
            </div>

            <div className="nav-group">
              <div className="nav-group-label">Principal</div>
              {navLinks.map(l => (
                <div key={l.page} className={`nav-link${page === l.page ? " active" : ""}`} onClick={() => nav(l.page)}>
                  <div className="nav-icon"><Icon name={l.icon} size={15} sw={1.5} /></div>
                  <span className="nav-link-label">{l.label}</span>
                  {l.count != null && l.count > 0 && (
                    <span className={`nav-count${l.countClass ? " " + l.countClass : ""}`}>{l.count}</span>
                  )}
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
                    {l.count != null && l.count > 0 && (
                      <span className="nav-count">{l.count}</span>
                    )}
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
            <div className="role-switcher">
              <div className={`role-btn${role === "admin" ? " active" : ""}`} onClick={() => { setRole("admin"); nav("overview"); }}>Admin</div>
              <div className={`role-btn${role === "employee" ? " active" : ""}`} onClick={() => { setRole("employee"); nav("overview"); }}>Funcionário</div>
            </div>
            <div className="user-pill">
              <div className="user-av" style={{ background: user.avatarGradient }}>{user.initials}</div>
              <div className="user-info">
                <div className="user-name">{user.name}</div>
                <div className="user-dept">{user.dept}</div>
              </div>
              <Icon name="more-horizontal" size={14} sw={1.5} />
            </div>
          </div>
        </aside>

        <div className="main">
          <div className="topbar">
            <div className="topbar-title">{PAGE_TITLES[page]}</div>
            <div className="topbar-search">
              <span className="search-icon"><Icon name="search" size={13} sw={1.5} /></span>
              <input type="text" placeholder="Buscar..." />
            </div>
            <div className="tb-btn" onClick={() => setDark(v => !v)} title="Tema">
              <Icon name={dark ? "sun" : "moon"} size={15} sw={1.5} />
            </div>
            <div className="tb-btn" onClick={() => nav("notifications")} title="Notificações" style={{ position: "relative" }}>
              <Icon name="bell" size={15} sw={1.5} />
              {notifCount > 0 && <span className="tb-badge" />}
            </div>
            <div className="tb-btn" onClick={() => nav("settings")} title="Perfil">
              <Icon name="user-circle" size={15} sw={1.5} />
            </div>
          </div>

          <div className="content">
            <div className={`page${page === "overview" ? " active" : ""}`}>
              <PageOverview user={user} stats={stats} messages={messages} tasks={tasks} activity={activity} onNav={nav} />
            </div>
            <div className={`page${page === "inbox" ? " active" : ""}`}>
              <PageInbox messages={messages} />
            </div>
            <div className={`page${page === "todo" ? " active" : ""}`}>
              <PageTodo tasks={tasks} />
            </div>
            <div className={`page${page === "notifications" ? " active" : ""}`}>
              <PageNotifications notifications={notifications} />
            </div>
            <div className={`page${page === "calendar" ? " active" : ""}`}>
              <PageCalendar />
            </div>
            <div className={`page${page === "team" ? " active" : ""}`}>
              <PageTeam team={team} />
            </div>
            <div className={`page${page === "projects" ? " active" : ""}`}>
              <PageProjects projects={projects} />
            </div>
            <div className={`page${page === "okr" ? " active" : ""}`}>
              <PageOKR okrs={okrs} />
            </div>
            <div className={`page${page === "reports" ? " active" : ""}`}>
              <PageReports />
            </div>
            <div className={`page${page === "announcements" ? " active" : ""}`}>
              <PageAnnouncements announcements={announcements} />
            </div>
            <div className={`page${page === "settings" ? " active" : ""}`}>
              <PageSettings user={user} dark={dark} onToggleDark={() => setDark(v => !v)} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}