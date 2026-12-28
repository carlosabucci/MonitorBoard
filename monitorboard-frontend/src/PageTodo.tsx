import React, { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { type Task, type TaskAssignee, toggleTask, deleteTask, updateTask } from "./api";

// ─── CONSTANTES ───────────────────────────────────────────────────────────────

const PRIORITY_LABEL: Record<string, string> = {
  low: "Baixa", medium: "Normal", high: "Alta", urgent: "Crítica",
};
const PRIORITY_COLOR: Record<string, string> = {
  low: "var(--text4)", medium: "var(--blue)", high: "var(--orange)", urgent: "var(--red)",
};
const PRIORITY_BG: Record<string, string> = {
  low: "var(--surface-inset)", medium: "var(--blue-tint)",
  high: "var(--orange-tint)", urgent: "var(--red-tint)",
};

const KANBAN_COLS: { key: string; label: string; color: string; bg: string }[] = [
  { key: "todo",        label: "A Fazer",      color: "var(--text3)",  bg: "var(--surface-inset)" },
  { key: "in_progress", label: "Em Andamento", color: "var(--blue)",   bg: "var(--blue-tint)"     },
  { key: "review",      label: "Em Análise",   color: "var(--orange)", bg: "var(--orange-tint)"   },
  { key: "done",        label: "Concluída",    color: "var(--green)",  bg: "var(--green-tint)"    },
];

const STATUS_LABEL: Record<string, string> = {
  todo: "A Fazer", in_progress: "Em Andamento",
  review: "Em Análise", done: "Concluída", cancelled: "Cancelada",
};
const STATUS_COLOR: Record<string, string> = {
  todo: "var(--text3)", in_progress: "var(--blue)",
  review: "var(--orange)", done: "var(--green)", cancelled: "var(--text4)",
};

// ─── STATUS SVG ICONS ────────────────────────────────────────────────────────

function StatusIcon({ status, size = 12 }: { status: string; size?: number }) {
  const c = STATUS_COLOR[status] ?? "var(--text3)";
  if (status === "todo")        return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/></svg>;
  if (status === "in_progress") return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>;
  if (status === "review")      return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>;
  if (status === "done")        return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" fill={c} fillOpacity="0.15"/><path d="m8 12 3 3 5-5"/></svg>;
  if (status === "cancelled")   return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/></svg>;
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={2}><circle cx="12" cy="12" r="9"/></svg>;
}

// ─── ROLES ───────────────────────────────────────────────────────────────────

const ADMIN_ROLES   = ["owner","admin","manager","tech_lead","hr","recruiter","finance","legal"];
const OWNER_ROLES   = ["owner"];
const MANAGER_ROLES = ["owner","admin","manager"];

function isAdminRole(r: string)   { return ADMIN_ROLES.includes(r); }
function isOwnerRole(r: string)   { return OWNER_ROLES.includes(r); }
function isManagerRole(r: string) { return MANAGER_ROLES.includes(r); }

// ─── SORT DROPDOWN ────────────────────────────────────────────────────────────

function SortDropdown({ options, value, onChange }: {
  options: { value: string; label: string }[];
  value: string; onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos]   = useState({ top: 0, right: 0 });
  const btnRef  = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const current = options.find(o => o.value === value);
  const MENU_H  = options.length * 38 + 8;

  const handleToggle = () => {
    if (!open && btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      const openUp = window.innerHeight - r.bottom < MENU_H + 12;
      setPos({ top: openUp ? Math.max(8, r.top - MENU_H - 6) : r.bottom + 6, right: window.innerWidth - r.right });
    }
    setOpen(v => !v);
  };

  useEffect(() => {
    if (!open) return;
    const fn = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!btnRef.current?.contains(t) && !menuRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, [open]);

  return (
    <div style={{ flexShrink: 0 }}>
      <button ref={btnRef} type="button" onClick={handleToggle} style={{
        display: "flex", alignItems: "center", gap: 5, padding: "5px 10px 5px 9px",
        background: open ? "var(--blue-tint)" : "var(--input-bg)",
        border: `1px solid ${open ? "var(--blue)" : "var(--input-border)"}`,
        borderRadius: 8, cursor: "pointer", fontFamily: "var(--font)",
        fontSize: 12, fontWeight: 500, color: open ? "var(--blue)" : "var(--text3)",
        transition: "all 0.15s", whiteSpace: "nowrap",
      }}>
        <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M11 11h4M11 15h7M11 19h10"/><path d="M9 7 6 4 3 7"/><path d="M6 4v16"/>
        </svg>
        <span>{current?.label ?? "Ordenar"}</span>
        <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.18s" }}>
          <path d="m6 9 6 6 6-6"/>
        </svg>
      </button>
      {open && (
        <div ref={menuRef} style={{
          position: "fixed", top: pos.top, right: pos.right, zIndex: 9999,
          background: "var(--glass-bg-heavy)", backdropFilter: "blur(40px) saturate(200%)",
          WebkitBackdropFilter: "blur(40px) saturate(200%)",
          border: "1px solid var(--glass-border)", borderRadius: 12,
          boxShadow: "0 16px 48px rgba(0,0,0,0.18)", minWidth: 172, overflow: "hidden",
          animation: "modalIn 0.18s cubic-bezier(0.2,0.8,0.2,1) both",
        }}>
          {options.map(o => {
            const active = o.value === value;
            return (
              <button key={o.value} type="button" onClick={() => { onChange(o.value); setOpen(false); }} style={{
                width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                gap: 10, padding: "9px 13px", background: active ? "var(--blue-tint)" : "transparent",
                border: "none", cursor: "pointer", fontFamily: "var(--font)", fontSize: 13,
                fontWeight: active ? 700 : 500, color: active ? "var(--blue)" : "var(--text2)",
                transition: "background 0.1s", textAlign: "left",
              }}
                onMouseEnter={e => { if (!active) (e.currentTarget as HTMLElement).style.background = "var(--hover-tint)"; }}
                onMouseLeave={e => { if (!active) (e.currentTarget as HTMLElement).style.background = "transparent"; }}
              >
                {o.label}
                {active && <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>}
              </button>
            );
          })}
        </div>
      )}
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
      {sortOptions && onSort && sort !== undefined && <SortDropdown options={sortOptions} value={sort} onChange={onSort} />}
    </div>
  );
}

// ─── ASSIGNEES STACK ──────────────────────────────────────────────────────────

function AssigneesStack({ assignees, size = 22, max = 4 }: {
  assignees: TaskAssignee[]; size?: number; max?: number;
}) {
  if (!assignees || assignees.length === 0) {
    return (
      <div style={{ width: size, height: size, borderRadius: "50%", background: "var(--surface-inset)", border: "1.5px dashed var(--divider)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width={size * 0.45} height={size * 0.45} viewBox="0 0 24 24" fill="none" stroke="var(--text4)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>
        </svg>
      </div>
    );
  }
  const visible  = assignees.slice(0, max);
  const overflow = assignees.length - visible.length;
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      {visible.map((a, i) => (
        <div key={a.id} title={a.name} style={{
          width: size, height: size, borderRadius: "50%", background: a.avatarGradient,
          display: "flex", alignItems: "center", justifyContent: "center",
          fontSize: size * 0.38, fontWeight: 800, color: "#fff",
          border: "1.5px solid var(--glass-bg-heavy)",
          marginLeft: i > 0 ? -(size * 0.3) : 0,
          zIndex: visible.length - i, position: "relative", flexShrink: 0, transition: "transform 0.15s",
        }}
          onMouseEnter={e => (e.currentTarget as HTMLElement).style.transform = "scale(1.15)"}
          onMouseLeave={e => (e.currentTarget as HTMLElement).style.transform = "scale(1)"}
        >{a.initials}</div>
      ))}
      {overflow > 0 && (
        <div style={{ width: size, height: size, borderRadius: "50%", background: "var(--surface-inset)", border: "1.5px solid var(--divider)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.34, fontWeight: 700, color: "var(--text3)", marginLeft: -(size * 0.3), zIndex: 0, position: "relative", flexShrink: 0 }}>
          +{overflow}
        </div>
      )}
    </div>
  );
}

// ─── STATUS BADGE ────────────────────────────────────────────────────────────

function StatusBadge({ status }: { status: string }) {
  return (
    <span style={{ fontSize: 11, fontWeight: 600, padding: "2px 7px 2px 5px", borderRadius: 20, background: "var(--surface-inset)", color: STATUS_COLOR[status] ?? "var(--text3)", display: "inline-flex", alignItems: "center", gap: 4 }}>
      <StatusIcon status={status} size={10} />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

// ─── STATUS CHANGER (somente no modal) ───────────────────────────────────────

function StatusChanger({ current, onChange }: { current: string; onChange: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const col = KANBAN_COLS.find(c => c.key === current);

  useEffect(() => {
    if (!open) return;
    const fn = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, [open]);

  return (
    <div ref={ref} style={{ position: "relative", display: "inline-block" }}>
      <button type="button" onClick={() => setOpen(v => !v)} style={{
        display: "flex", alignItems: "center", gap: 6, padding: "6px 10px",
        background: col?.bg ?? "var(--surface-inset)",
        border: `1px solid ${col?.color ?? "var(--divider)"}`,
        borderRadius: 8, cursor: "pointer", fontFamily: "var(--font)",
        fontSize: 12.5, fontWeight: 600, color: col?.color ?? "var(--text3)", transition: "all 0.15s",
      }}>
        <StatusIcon status={current} size={12} />
        {STATUS_LABEL[current] ?? current}
        <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"
          style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }}>
          <path d="m6 9 6 6 6-6"/>
        </svg>
      </button>
      {open && (
        <div style={{
          position: "absolute", top: "calc(100% + 6px)", left: 0, zIndex: 9999,
          background: "var(--glass-bg-heavy)", backdropFilter: "blur(40px) saturate(200%)",
          WebkitBackdropFilter: "blur(40px) saturate(200%)",
          border: "1px solid var(--glass-border)", borderRadius: 10,
          boxShadow: "0 12px 36px rgba(0,0,0,0.16)", minWidth: 170, overflow: "hidden",
          animation: "modalIn 0.15s ease both",
        }}>
          {KANBAN_COLS.map(c => (
            <button key={c.key} type="button" onClick={() => { onChange(c.key); setOpen(false); }} style={{
              width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "8px 12px",
              background: c.key === current ? c.bg : "transparent", border: "none", cursor: "pointer",
              fontFamily: "var(--font)", fontSize: 12.5, fontWeight: c.key === current ? 700 : 500,
              color: c.key === current ? c.color : "var(--text2)", transition: "background 0.1s",
            }}
              onMouseEnter={e => { if (c.key !== current) (e.currentTarget as HTMLElement).style.background = "var(--hover-tint)"; }}
              onMouseLeave={e => { if (c.key !== current) (e.currentTarget as HTMLElement).style.background = "transparent"; }}
            >
              <StatusIcon status={c.key} size={12} />
              {c.label}
              {c.key === current && <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke={c.color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" style={{ marginLeft: "auto" }}><path d="M20 6 9 17l-5-5"/></svg>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── MULTI-ASSIGNEE PICKER ───────────────────────────────────────────────────

function MultiAssigneePicker({ assignees, allMembers, onChange }: {
  assignees: TaskAssignee[];
  allMembers: TaskAssignee[];
  onChange: (next: TaskAssignee[]) => void;
}) {
  const [search, setSearch]         = useState("");
  const [open, setOpen]             = useState(false);
  const [dropPos, setDropPos]       = useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const containerRef                = useRef<HTMLDivElement>(null);
  const btnRef                      = useRef<HTMLButtonElement>(null);
  const dropRef                     = useRef<HTMLDivElement>(null);

  // Close on outside click (checks both container and portal dropdown)
  useEffect(() => {
    if (!open) return;
    const fn = (e: MouseEvent) => {
      const t = e.target as Node;
      if (!containerRef.current?.contains(t) && !dropRef.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, [open]);

  // Recalculate position on window resize / scroll
  useEffect(() => {
    if (!open) return;
    const update = () => {
      if (!btnRef.current) return;
      const r = btnRef.current.getBoundingClientRect();
      setDropPos({ top: r.bottom + 6, left: r.left });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => { window.removeEventListener("resize", update); window.removeEventListener("scroll", update, true); };
  }, [open]);

  const handleOpen = () => {
    if (btnRef.current) {
      const r = btnRef.current.getBoundingClientRect();
      setDropPos({ top: r.bottom + 6, left: r.left });
    }
    setOpen(v => !v);
  };

  const selectedIds = new Set(assignees.map(a => a.id));
  const filteredMembers = allMembers.filter(m =>
    m.name.toLowerCase().includes(search.toLowerCase()) ||
    (m.initials ?? "").toLowerCase().includes(search.toLowerCase())
  );

  const toggle = (member: TaskAssignee) => {
    if (selectedIds.has(member.id)) onChange(assignees.filter(a => a.id !== member.id));
    else onChange([...assignees, member]);
  };

  return (
    <div ref={containerRef} style={{ position: "relative" }}>
      {/* Selected chips */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: assignees.length > 0 ? 8 : 0 }}>
        {assignees.map(a => (
          <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 8px 4px 5px", borderRadius: 20, background: "var(--surface-inset)", border: "1px solid var(--divider-subtle)" }}>
            <div style={{ width: 22, height: 22, borderRadius: "50%", background: a.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8.5, fontWeight: 800, color: "#fff", flexShrink: 0 }}>{a.initials}</div>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text)" }}>{a.name}</span>
            <button type="button" onClick={() => toggle(a)} style={{ width: 16, height: 16, borderRadius: "50%", border: "none", background: "var(--divider)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, flexShrink: 0 }}>
              <svg width={8} height={8} viewBox="0 0 24 24" fill="none" stroke="var(--text3)" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
        ))}
        <button ref={btnRef} type="button" onClick={handleOpen} style={{
          display: "flex", alignItems: "center", gap: 5, padding: "4px 10px 4px 7px", borderRadius: 20,
          background: open ? "var(--blue-tint)" : "var(--surface-inset)",
          border: `1px dashed ${open ? "var(--blue)" : "var(--divider)"}`,
          cursor: "pointer", fontFamily: "var(--font)", fontSize: 12, fontWeight: 600,
          color: open ? "var(--blue)" : "var(--text3)", transition: "all 0.15s",
        }}>
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14"/></svg>
          {assignees.length > 0 ? `${assignees.length} selecionado${assignees.length > 1 ? "s" : ""}` : "Adicionar"}
        </button>
      </div>

      {/* Portal dropdown — renders at root, never clipped by overflow */}
      {open && createPortal(
        <div ref={dropRef} style={{
          position: "fixed", top: dropPos.top, left: dropPos.left, zIndex: 99999,
          background: "var(--glass-bg-heavy)", backdropFilter: "blur(40px) saturate(200%)",
          WebkitBackdropFilter: "blur(40px) saturate(200%)",
          border: "1px solid var(--glass-border)", borderRadius: 12,
          boxShadow: "0 16px 40px rgba(0,0,0,0.22)", width: 268,
          animation: "modalIn 0.15s ease both",
        }}>
          <div style={{ padding: "8px 10px", borderBottom: "1px solid var(--divider-subtle)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 7, padding: "5px 9px", background: "var(--surface-inset)", borderRadius: 8 }}>
              <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="var(--text4)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
              <input autoFocus value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar membro..."
                style={{ border: "none", background: "transparent", outline: "none", fontFamily: "var(--font)", fontSize: 12.5, color: "var(--text)", flex: 1, width: 0 }}
              />
            </div>
            {assignees.length > 0 && (
              <div style={{ marginTop: 6, display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--blue)" }}>
                <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                {assignees.length} responsável{assignees.length > 1 ? "is" : ""} selecionado{assignees.length > 1 ? "s" : ""}
              </div>
            )}
          </div>
          <div style={{ maxHeight: 240, overflowY: "auto", padding: "4px 0" }}>
            {filteredMembers.length === 0
              ? <div style={{ padding: "12px 14px", fontSize: 12, color: "var(--text4)", textAlign: "center" }}>Nenhum membro encontrado</div>
              : filteredMembers.map(m => {
                const sel = selectedIds.has(m.id);
                return (
                  <button key={m.id} type="button" onClick={() => toggle(m)} style={{
                    width: "100%", display: "flex", alignItems: "center", gap: 9, padding: "7px 12px",
                    background: sel ? "var(--blue-tint)" : "transparent", border: "none", cursor: "pointer",
                    fontFamily: "var(--font)", transition: "background 0.1s",
                  }}
                    onMouseEnter={e => { if (!sel) (e.currentTarget as HTMLElement).style.background = "var(--hover-tint)"; }}
                    onMouseLeave={e => { if (!sel) (e.currentTarget as HTMLElement).style.background = "transparent"; }}
                  >
                    <div style={{ width: 28, height: 28, borderRadius: "50%", background: m.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 800, color: "#fff", flexShrink: 0 }}>{m.initials}</div>
                    <span style={{ fontSize: 13, fontWeight: 500, color: sel ? "var(--blue)" : "var(--text)", flex: 1, textAlign: "left" }}>{m.name}</span>
                    {sel && <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>}
                  </button>
                );
              })}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// ─── TASK DETAIL MODAL ────────────────────────────────────────────────────────

function TaskDetailModal({ task, open, onClose, onToggle, onDelete, onStatusChange, onAssigneesChange, allMembers, canDelete, isAdmin, isManager }: {
  task: Task | null; open: boolean; onClose: () => void;
  onToggle: (id: string) => void; onDelete: (id: string) => void;
  onStatusChange: (id: string, status: string) => void;
  onAssigneesChange: (id: string, assignees: TaskAssignee[]) => void;
  allMembers: TaskAssignee[];
  canDelete: boolean; isAdmin: boolean; isManager: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [open, onClose]);

  if (!open || !task) return null;

  const priority = task.priority ?? "medium";
  const status   = task.status ?? (task.done ? "done" : "todo");
  const formattedDue = task.dueDate
    ? new Date(task.dueDate).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })
    : (task.date && task.date !== "Sem prazo") ? task.date : null;
  const formattedCompleted = task.completedAt
    ? new Date(task.completedAt).toLocaleDateString("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;

  const assignees = task.assignees ?? (task.assigneeId
    ? [{ id: task.assigneeId, name: task.assigneeName ?? "?", initials: task.assigneeInitials, avatarGradient: task.assigneeColor }]
    : []);
  const isOverdue = !task.done && task.dueDate && new Date(task.dueDate) < new Date();

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth: 600 }}>
        <div className="modal-head" style={{ alignItems: "flex-start", gap: 10 }}>
          <button type="button" onClick={() => onToggle(task.id)} style={{
            flexShrink: 0, marginTop: 3, width: 20, height: 20, borderRadius: 6, border: "none", cursor: "pointer",
            background: task.done ? "var(--blue)" : "transparent",
            boxShadow: task.done ? "none" : "inset 0 0 0 2px var(--input-border)",
            display: "flex", alignItems: "center", justifyContent: "center", transition: "all 0.18s",
          }}>
            {task.done && <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>}
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="modal-title" style={{ textDecoration: task.done ? "line-through" : "none", opacity: task.done ? 0.5 : 1, transition: "all 0.2s", lineHeight: 1.3, wordBreak: "break-word" }}>{task.title}</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 5, marginTop: 8 }}>
              <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 20, background: PRIORITY_BG[priority], color: PRIORITY_COLOR[priority], display: "flex", alignItems: "center", gap: 4 }}>
                {priority === "urgent" && <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>}
                {PRIORITY_LABEL[priority]}
              </span>
              <StatusBadge status={status} />
              <span className={`t-tag ${task.tagClass}`} style={{ fontSize: 11, padding: "2px 8px", borderRadius: 20 }}>{task.tag}</span>
              {isOverdue && (
                <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 20, background: "var(--red-tint)", color: "var(--red)", display: "flex", alignItems: "center", gap: 4 }}>
                  <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                  Atrasada
                </span>
              )}
            </div>
          </div>
          <div className="modal-close" onClick={onClose}><svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg></div>
        </div>

        <div className="modal-body">
          {/* Status + Responsáveis */}
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: "14px 28px", marginBottom: 18, alignItems: "start" }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 7 }}>Status</div>
              {(isManager || isAdmin)
                ? <StatusChanger current={status} onChange={s => onStatusChange(task.id, s)} />
                : <StatusBadge status={status} />}
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 7 }}>
                Responsáve{assignees.length !== 1 ? "is" : "l"}
                {assignees.length > 0 && <span style={{ marginLeft: 6, fontSize: 10, fontWeight: 600, padding: "1px 5px", borderRadius: 6, background: "var(--blue-tint)", color: "var(--blue)" }}>{assignees.length}</span>}
              </div>
              {(isManager || isAdmin)
                ? <MultiAssigneePicker assignees={assignees} allMembers={allMembers} onChange={next => onAssigneesChange(task.id, next)} />
                : (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {assignees.length > 0 ? assignees.map(a => (
                      <div key={a.id} style={{ display: "flex", alignItems: "center", gap: 6, padding: "4px 9px 4px 5px", borderRadius: 20, background: "var(--surface-inset)", border: "1px solid var(--divider-subtle)" }}>
                        <div style={{ width: 22, height: 22, borderRadius: "50%", background: a.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8.5, fontWeight: 800, color: "#fff" }}>{a.initials}</div>
                        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text)" }}>{a.name}</span>
                      </div>
                    )) : <span style={{ fontSize: 13, color: "var(--text4)", fontStyle: "italic" }}>Não atribuído</span>}
                  </div>
                )}
            </div>
          </div>

          {/* Descrição */}
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 7 }}>Descrição</div>
            {task.description
              ? <p style={{ fontSize: 13.5, color: "var(--text2)", lineHeight: 1.65, margin: 0, whiteSpace: "pre-wrap" }}>{task.description}</p>
              : <p style={{ fontSize: 13, color: "var(--text4)", fontStyle: "italic", margin: 0 }}>Sem descrição.</p>}
          </div>

          <div style={{ height: 1, background: "var(--divider)", marginBottom: 18 }} />

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 28px" }}>
            {task.creatorName && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 7 }}>Criado por</div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <div style={{ width: 22, height: 22, borderRadius: "50%", background: "var(--blue)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8.5, fontWeight: 800, color: "#fff" }}>
                    {(task.creatorName ?? "?").split(" ").map((n: string) => n[0]).join("").slice(0, 2).toUpperCase()}
                  </div>
                  <span style={{ fontSize: 13, color: "var(--text2)", fontWeight: 500 }}>{task.creatorName}</span>
                </div>
              </div>
            )}
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 7 }}>Prazo</div>
              {formattedDue
                ? <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: isOverdue ? "var(--red)" : "var(--text2)", fontWeight: 500 }}>
                    <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
                    {formattedDue}{isOverdue && <span style={{ fontSize: 10, fontWeight: 700 }}> · ATRASADA</span>}
                  </div>
                : <span style={{ fontSize: 13, color: "var(--text4)", fontStyle: "italic" }}>Sem prazo</span>}
            </div>
            {task.projectName && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 7 }}>Projeto</div>
                <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: "var(--text2)" }}>
                  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                  {task.projectName}
                </div>
              </div>
            )}
            {isAdmin && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 7 }}>ID</div>
                <code style={{ fontSize: 10.5, color: "var(--text4)", background: "var(--surface-inset)", padding: "2px 6px", borderRadius: 4, fontFamily: "monospace" }}>{task.id.slice(0, 8)}…</code>
              </div>
            )}
            {formattedCompleted && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 7 }}>Concluída em</div>
                <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, color: "var(--green)" }}>
                  <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>
                  {formattedCompleted}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="modal-foot">
          {canDelete && (
            <button type="button" onClick={() => { onDelete(task.id); onClose(); }} style={{
              display: "flex", alignItems: "center", gap: 5, padding: "0 12px", height: 32, borderRadius: 8,
              border: "1px solid transparent", background: "transparent", cursor: "pointer",
              fontSize: 12.5, fontWeight: 600, color: "var(--red)", fontFamily: "var(--font)",
              transition: "all 0.15s", marginRight: "auto",
            }}
              onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "var(--red-tint)"; (e.currentTarget as HTMLElement).style.borderColor = "var(--red-tint)"; }}
              onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "transparent"; (e.currentTarget as HTMLElement).style.borderColor = "transparent"; }}
            >
              <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
              Excluir
            </button>
          )}
          <button className="btn btn-secondary btn-sm" onClick={onClose}>Fechar</button>
          <button type="button" onClick={() => onToggle(task.id)} style={{
            display: "flex", alignItems: "center", gap: 5, padding: "0 14px", height: 32, borderRadius: 8, border: "none",
            cursor: "pointer", fontSize: 12.5, fontWeight: 700, fontFamily: "var(--font)",
            background: task.done ? "var(--surface-inset)" : "var(--blue)",
            color: task.done ? "var(--text3)" : "#fff", transition: "all 0.18s",
          }}>
            {task.done
              ? <><svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>Reabrir</>
              : <><svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>Concluir</>}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── TODO STATS ──────────────────────────────────────────────────────────────

function TodoStats({ tasks }: { tasks: Task[] }) {
  const total   = tasks.length;
  const pending = tasks.filter(t => !t.done).length;
  const done    = tasks.filter(t => t.done).length;
  const urgent  = tasks.filter(t => t.priority === "urgent" && !t.done).length;
  const pct     = total > 0 ? Math.round((done / total) * 100) : 0;

  const cards = [
    { label: "Total",      val: total,   color: "var(--blue)",   icon: <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg> },
    { label: "Pendentes",  val: pending, color: "var(--orange)", icon: <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg> },
    { label: "Concluídas", val: done,    color: "var(--green)",  icon: <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg> },
    { label: "Urgentes",   val: urgent,  color: "var(--red)",    icon: <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg> },
  ];

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 14 }}>
      {cards.map(c => (
        <div key={c.label} style={{ background: "var(--glass-bg)", border: "1px solid var(--glass-border)", borderRadius: 12, padding: "13px 16px", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)", borderTop: `3px solid ${c.color}` }}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: c.color, letterSpacing: "-0.04em", lineHeight: 1 }}>{c.val}</div>
            <div style={{ color: c.color, opacity: 0.45 }}>{c.icon}</div>
          </div>
          <div style={{ fontSize: 11.5, color: "var(--text3)", marginTop: 5, fontWeight: 500 }}>{c.label}</div>
          {c.label === "Concluídas" && (
            <div style={{ marginTop: 8 }}>
              <div style={{ height: 3, background: "var(--surface-inset)", borderRadius: 2, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${pct}%`, background: c.color, borderRadius: 2, transition: "width 0.6s cubic-bezier(0.2,0.8,0.2,1)" }} />
              </div>
              <div style={{ fontSize: 10.5, color: c.color, fontWeight: 700, marginTop: 3 }}>{pct}% concluído</div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── MINI BAR ────────────────────────────────────────────────────────────────

function MiniBar({ label, val, total, color, note }: { label: string; val: number; total: number; color: string; note?: string }) {
  const pct = total > 0 ? (val / total) * 100 : 0;
  return (
    <div style={{ marginBottom: 11 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text2)" }}>{label}</span>
        <span style={{ fontSize: 11, fontWeight: 700, color }}>
          {val}{note && <span style={{ fontWeight: 500, color: "var(--text4)", marginLeft: 3 }}>{note}</span>}
        </span>
      </div>
      <div style={{ height: 5, background: "var(--surface-inset)", borderRadius: 3, overflow: "hidden" }}>
        <div style={{ height: "100%", width: `${pct}%`, background: color, borderRadius: 3, transition: "width 0.7s cubic-bezier(0.2,0.8,0.2,1)" }} />
      </div>
      <div style={{ fontSize: 10, color: "var(--text4)", marginTop: 2 }}>{Math.round(pct)}% do total</div>
    </div>
  );
}

// ─── REPORTS ─────────────────────────────────────────────────────────────────

function ReportsSection({ tasks, roleName }: { tasks: Task[]; roleName: string }) {
  const [expanded, setExpanded] = useState(false);

  const isOwner   = isOwnerRole(roleName);
  const isManager = isManagerRole(roleName);
  if (!isAdminRole(roleName)) return null;

  const now   = new Date();
  const total = tasks.length;

  // Agregações
  const byStatus: Record<string, number>   = {};
  const byPriority: Record<string, number> = {};
  const byAssignee: Record<string, { name: string; initials: string; gradient: string; total: number; done: number; inProgress: number; overdue: number }> = {};
  const byProject:  Record<string, { name: string; total: number; done: number }> = {};
  const overdueTasks: Task[] = [];
  const recentDone: Task[]   = [];
  const doneByDay:  Record<string, number> = {};
  const tagCount:   Record<string, number> = {};

  tasks.forEach(t => {
    const s = t.status ?? (t.done ? "done" : "todo");
    byStatus[s] = (byStatus[s] ?? 0) + 1;

    const p = t.priority ?? "medium";
    byPriority[p] = (byPriority[p] ?? 0) + 1;

    const assignees = t.assignees ?? (t.assigneeId ? [{ id: t.assigneeId, name: t.assigneeName ?? "?", initials: t.assigneeInitials, avatarGradient: t.assigneeColor }] : []);
    assignees.forEach(a => {
      if (!byAssignee[a.id]) byAssignee[a.id] = { name: a.name, initials: a.initials, gradient: a.avatarGradient, total: 0, done: 0, inProgress: 0, overdue: 0 };
      byAssignee[a.id].total++;
      if (t.done) byAssignee[a.id].done++;
      if (s === "in_progress") byAssignee[a.id].inProgress++;
      if (!t.done && t.dueDate && new Date(t.dueDate) < now) byAssignee[a.id].overdue++;
    });

    if (t.projectId && t.projectName) {
      if (!byProject[t.projectId]) byProject[t.projectId] = { name: t.projectName, total: 0, done: 0 };
      byProject[t.projectId].total++;
      if (t.done) byProject[t.projectId].done++;
    }

    if (!t.done && t.dueDate && new Date(t.dueDate) < now) overdueTasks.push(t);

    if (t.completedAt) {
      const d = new Date(t.completedAt);
      if ((now.getTime() - d.getTime()) < 7 * 86_400_000) {
        recentDone.push(t);
        const dayLabel = d.toLocaleDateString("pt-BR", { weekday: "short" });
        doneByDay[dayLabel] = (doneByDay[dayLabel] ?? 0) + 1;
      }
    }

    if (t.tag) tagCount[t.tag] = (tagCount[t.tag] ?? 0) + 1;
  });

  const assigneeList = Object.values(byAssignee).sort((a, b) => b.total - a.total).slice(0, isOwner ? 10 : 5);
  const projectList  = Object.values(byProject).sort((a, b) => b.total - a.total);
  const topTags      = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const maxDoneDay   = Math.max(...Object.values(doneByDay), 1);

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now); d.setDate(now.getDate() - 6 + i);
    return { label: d.toLocaleDateString("pt-BR", { weekday: "short" }), d };
  });

  const completionRate = total > 0 ? Math.round(((byStatus["done"] ?? 0) / total) * 100) : 0;
  const roleLabel = isOwner ? "Owner" : isManager ? "Manager" : "Admin";
  const roleColor = isOwner ? "var(--blue)" : "var(--orange)";
  const roleBg    = isOwner ? "var(--blue-tint)" : "var(--orange-tint)";

  const panelStyle: React.CSSProperties = {
    background: "var(--surface)", border: "1px solid var(--divider-subtle)", borderRadius: 12, padding: "14px 16px",
  };
  const sectionTitle = (icon: React.ReactNode, label: string) => (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 14 }}>
      <div style={{ color: "var(--text4)" }}>{icon}</div>
      <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</span>
    </div>
  );

  return (
    <div style={{ marginTop: 18, background: "var(--glass-bg)", border: "1px solid var(--glass-border)", borderRadius: 14, overflow: "hidden", backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)" }}>

      {/* Header */}
      <button type="button" onClick={() => setExpanded(v => !v)} style={{
        width: "100%", display: "flex", alignItems: "center", gap: 8, padding: "14px 18px",
        background: "transparent", border: "none", cursor: "pointer", fontFamily: "var(--font)", textAlign: "left",
        borderBottom: expanded ? "1px solid var(--divider-subtle)" : "none",
      }}>
        <svg width={15} height={15} viewBox="0 0 24 24" fill="none" stroke="var(--blue)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>
        <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)" }}>Relatórios & Análises</span>
        <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: roleBg, color: roleColor }}>{roleLabel}</span>
        {overdueTasks.length > 0 && (
          <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: "var(--red-tint)", color: "var(--red)" }}>
            <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
            {overdueTasks.length} atrasada{overdueTasks.length > 1 ? "s" : ""}
          </span>
        )}
        {recentDone.length > 0 && (
          <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: "var(--green-tint)", color: "var(--green)" }}>
            <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="m9 11 3 3L22 4"/></svg>
            {recentDone.length} esta semana
          </span>
        )}
        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="var(--text3)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
          style={{ marginLeft: "auto", transform: expanded ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>
          <path d="m6 9 6 6 6-6"/>
        </svg>
      </button>

      {expanded && (
        <div style={{ padding: "18px 18px 20px" }}>

          {/* ── Row 1: status + prioridade (owner) + responsáveis ── */}
          <div style={{ display: "grid", gridTemplateColumns: isOwner ? "1fr 1fr 1.4fr" : "1fr 1.4fr", gap: 16, marginBottom: 16 }}>

            <div style={panelStyle}>
              {sectionTitle(<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/></svg>, "Por Status")}
              {KANBAN_COLS.map(col => <MiniBar key={col.key} label={col.label} val={byStatus[col.key] ?? 0} total={total} color={col.color} />)}
            </div>

            {isOwner && (
              <div style={panelStyle}>
                {sectionTitle(<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>, "Por Prioridade")}
                {(["urgent","high","medium","low"] as const).map(p => <MiniBar key={p} label={PRIORITY_LABEL[p]} val={byPriority[p] ?? 0} total={total} color={PRIORITY_COLOR[p]} />)}
              </div>
            )}

            <div style={panelStyle}>
              {sectionTitle(<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>, "Responsáveis")}
              {assigneeList.length === 0
                ? <span style={{ fontSize: 12, color: "var(--text4)", fontStyle: "italic" }}>Nenhum responsável</span>
                : assigneeList.map(a => {
                  const pct = a.total > 0 ? Math.round((a.done / a.total) * 100) : 0;
                  return (
                    <div key={a.name} style={{ marginBottom: 10 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 4 }}>
                        <div style={{ width: 22, height: 22, borderRadius: "50%", background: a.gradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8.5, fontWeight: 800, color: "#fff", flexShrink: 0 }}>{a.initials}</div>
                        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text2)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name.split(" ")[0]}</span>
                        <span style={{ fontSize: 10.5, color: "var(--text4)", flexShrink: 0 }}>{a.done}/{a.total}</span>
                        {isOwner && a.overdue > 0 && (
                          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--red)", background: "var(--red-tint)", padding: "1px 5px", borderRadius: 6, flexShrink: 0 }}>{a.overdue} atr.</span>
                        )}
                        {isOwner && a.inProgress > 0 && (
                          <span style={{ fontSize: 10, fontWeight: 700, color: "var(--blue)", background: "var(--blue-tint)", padding: "1px 5px", borderRadius: 6, flexShrink: 0 }}>{a.inProgress} atv.</span>
                        )}
                      </div>
                      <div style={{ height: 4, background: "var(--surface-inset)", borderRadius: 2, overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${pct}%`, background: "var(--green)", borderRadius: 2, transition: "width 0.7s ease" }} />
                      </div>
                      <div style={{ fontSize: 10, color: "var(--text4)", marginTop: 2 }}>{pct}% concluído</div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* ── Row 2: owner — ritmo semanal + projetos + tags ── */}
          {isOwner && (
            <div style={{ display: "grid", gridTemplateColumns: "1.2fr 1fr 1fr", gap: 16, marginBottom: 16 }}>

              {/* Ritmo semanal */}
              <div style={panelStyle}>
                {sectionTitle(<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></svg>, "Conclusões — últimos 7 dias")}
                <div style={{ display: "flex", alignItems: "flex-end", gap: 5, height: 70, marginBottom: 8 }}>
                  {weekDays.map(({ label }) => {
                    const count = doneByDay[label] ?? 0;
                    const h = maxDoneDay > 0 ? Math.max(4, (count / maxDoneDay) * 58) : 4;
                    return (
                      <div key={label} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
                        <div style={{ width: "100%", maxWidth: 28, height: h, background: count > 0 ? "var(--green)" : "var(--surface-inset)", borderRadius: "4px 4px 2px 2px", transition: "height 0.5s ease", position: "relative" }} title={`${count} concluídas`} />
                        <span style={{ fontSize: 9.5, color: "var(--text4)", fontWeight: 500, textTransform: "capitalize" }}>{label.replace(".", "")}</span>
                      </div>
                    );
                  })}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                  <div style={{ width: 8, height: 8, borderRadius: 2, background: "var(--green)" }} />
                  <span style={{ fontSize: 11, color: "var(--text3)", fontWeight: 500 }}>{recentDone.length} tarefas concluídas nesta semana</span>
                </div>
              </div>

              {/* Por Projeto */}
              <div style={panelStyle}>
                {sectionTitle(<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>, "Por Projeto")}
                {projectList.length === 0
                  ? <span style={{ fontSize: 12, color: "var(--text4)", fontStyle: "italic" }}>Sem projetos vinculados</span>
                  : projectList.map(p => {
                    const pct = p.total > 0 ? Math.round((p.done / p.total) * 100) : 0;
                    return <MiniBar key={p.name} label={p.name} val={p.total} total={total} color="var(--blue)" note={`· ${pct}% done`} />;
                  })}
              </div>

              {/* Por Tag */}
              <div style={panelStyle}>
                {sectionTitle(<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>, "Por Tag")}
                {topTags.length === 0
                  ? <span style={{ fontSize: 12, color: "var(--text4)", fontStyle: "italic" }}>Sem tags</span>
                  : topTags.map(([tag, count]) => <MiniBar key={tag} label={tag} val={count} total={total} color="var(--text3)" />)}
              </div>
            </div>
          )}

          {/* ── Row 3 (manager): tags ── */}
          {isManager && !isOwner && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 16, marginBottom: 16 }}>
              <div style={panelStyle}>
                {sectionTitle(<svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg>, "Por Tag")}
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 8 }}>
                  {topTags.map(([tag, count]) => (
                    <div key={tag} style={{ padding: "8px 10px", borderRadius: 8, background: "var(--surface-inset)", border: "1px solid var(--divider-subtle)" }}>
                      <div style={{ fontSize: 16, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.03em" }}>{count}</div>
                      <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 2 }}>{tag}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ── Tarefas atrasadas ── */}
          {overdueTasks.length > 0 && (
            <div style={{ ...panelStyle, border: "1px solid var(--red-tint)", marginBottom: 16 }}>
              {sectionTitle(
                <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="var(--red)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
                `Tarefas Atrasadas (${overdueTasks.length})`
              )}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))", gap: 7 }}>
                {overdueTasks.slice(0, isOwner ? 12 : 6).map(t => {
                  const daysDiff = t.dueDate ? Math.floor((now.getTime() - new Date(t.dueDate).getTime()) / 86_400_000) : 0;
                  const assignees = t.assignees ?? (t.assigneeId ? [{ id: t.assigneeId, name: t.assigneeName ?? "?", initials: t.assigneeInitials, avatarGradient: t.assigneeColor }] : []);
                  return (
                    <div key={t.id} style={{ display: "flex", alignItems: "center", gap: 9, padding: "8px 10px", borderRadius: 8, background: "var(--red-tint)", border: "1px solid var(--divider-subtle)" }}>
                      <AssigneesStack assignees={assignees} size={24} max={2} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 600, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{t.title}</div>
                        <div style={{ fontSize: 10.5, color: "var(--red)", fontWeight: 600, marginTop: 1 }}>
                          {daysDiff === 0 ? "Venceu hoje" : daysDiff === 1 ? "1 dia atraso" : `${daysDiff} dias atraso`}
                        </div>
                      </div>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 6, background: PRIORITY_BG[t.priority ?? "medium"], color: PRIORITY_COLOR[t.priority ?? "medium"], flexShrink: 0 }}>
                        {PRIORITY_LABEL[t.priority ?? "medium"]}
                      </span>
                    </div>
                  );
                })}
              </div>
              {overdueTasks.length > (isOwner ? 12 : 6) && (
                <div style={{ marginTop: 8, fontSize: 11.5, color: "var(--text4)", textAlign: "center" }}>+ {overdueTasks.length - (isOwner ? 12 : 6)} mais</div>
              )}
            </div>
          )}

          {/* ── KPIs owner ── */}
          {isOwner && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12 }}>
              {[
                {
                  title: "Taxa de conclusão", val: `${completionRate}%`,
                  sub: `${byStatus["done"] ?? 0} de ${total}`, color: completionRate >= 50 ? "var(--green)" : "var(--orange)",
                  icon: <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></svg>,
                },
                {
                  title: "Críticas em aberto", val: String(byPriority["urgent"] ?? 0),
                  sub: "prioridade urgente", color: (byPriority["urgent"] ?? 0) > 0 ? "var(--red)" : "var(--green)",
                  icon: <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>,
                },
                {
                  title: "Backlog", val: String(byStatus["todo"] ?? 0),
                  sub: "tarefas a fazer", color: (byStatus["todo"] ?? 0) > 10 ? "var(--orange)" : "var(--text2)",
                  icon: <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>,
                },
                {
                  title: "Em andamento", val: String(byStatus["in_progress"] ?? 0),
                  sub: "ativas agora", color: "var(--blue)",
                  icon: <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>,
                },
              ].map(kpi => (
                <div key={kpi.title} style={{ ...panelStyle }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div>
                      <div style={{ fontSize: 26, fontWeight: 800, color: kpi.color, letterSpacing: "-0.04em", lineHeight: 1 }}>{kpi.val}</div>
                      <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text2)", marginTop: 5 }}>{kpi.title}</div>
                      <div style={{ fontSize: 11, color: "var(--text4)", marginTop: 2 }}>{kpi.sub}</div>
                    </div>
                    <div style={{ color: kpi.color, opacity: 0.35 }}>{kpi.icon}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── KANBAN — pointer events DnD ─────────────────────────────────────────────

function KanbanView({ tasks, onTaskClick, onStatusChange }: {
  tasks: Task[];
  onTaskClick: (t: Task) => void;
  onStatusChange: (id: string, status: string) => void;
}) {
  const [draggingId, setDraggingId]   = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);

  const ghostRef    = useRef<HTMLDivElement | null>(null);
  const offsetRef   = useRef({ x: 0, y: 0 });
  const colsRef     = useRef<Record<string, DOMRect>>({});
  const colDivRefs  = useRef<Record<string, HTMLDivElement | null>>({});
  const draggingRef = useRef<string | null>(null); // sync ref para pointer events

  const handlePointerDown = useCallback((e: React.PointerEvent, taskId: string) => {
    e.preventDefault();
    const cardEl = e.currentTarget as HTMLDivElement;
    const rect   = cardEl.getBoundingClientRect();
    offsetRef.current = { x: e.clientX - rect.left, y: e.clientY - rect.top };

    // snapshot das colunas
    KANBAN_COLS.forEach(c => {
      const el = colDivRefs.current[c.key];
      if (el) colsRef.current[c.key] = el.getBoundingClientRect();
    });

    // ghost
    const ghost = document.createElement("div");
    ghost.style.cssText = [
      "position:fixed", "z-index:99999", "pointer-events:none",
      `width:${rect.width}px`, "padding:10px 12px",
      "background:var(--glass-bg-heavy,#fff)", "border:1px solid var(--glass-border,#ddd)",
      "border-radius:10px", "box-shadow:0 12px 36px rgba(0,0,0,0.22)",
      "opacity:0.93", "font-size:12.5px", "font-weight:600",
      "transform:rotate(2deg) scale(1.02)",
      `left:${e.clientX - offsetRef.current.x}px`,
      `top:${e.clientY - offsetRef.current.y}px`,
    ].join(";");
    ghost.textContent = tasks.find(t => t.id === taskId)?.title ?? "";
    document.body.appendChild(ghost);
    ghostRef.current = ghost;

    draggingRef.current = taskId;
    setDraggingId(taskId);
    cardEl.setPointerCapture(e.pointerId);
  }, [tasks]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (!draggingRef.current || !ghostRef.current) return;
    ghostRef.current.style.left = `${e.clientX - offsetRef.current.x}px`;
    ghostRef.current.style.top  = `${e.clientY - offsetRef.current.y}px`;

    let found: string | null = null;
    for (const c of KANBAN_COLS) {
      const r = colsRef.current[c.key];
      if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
        found = c.key; break;
      }
    }
    setDragOverCol(found);
  }, []);

  const handlePointerUp = useCallback((_e: React.PointerEvent) => {
    const id = draggingRef.current;
    if (!id) return;

    const task = tasks.find(t => t.id === id);
    const currentStatus = task?.status ?? (task?.done ? "done" : "todo");
    if (dragOverCol && dragOverCol !== currentStatus) {
      onStatusChange(id, dragOverCol);
    }

    ghostRef.current?.remove();
    ghostRef.current = null;
    draggingRef.current = null;
    setDraggingId(null);
    setDragOverCol(null);
  }, [tasks, dragOverCol, onStatusChange]);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 12, minHeight: 300, touchAction: "none" }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {KANBAN_COLS.map(col => {
        const colTasks = tasks.filter(t => (t.status ?? (t.done ? "done" : "todo")) === col.key);
        const isTarget = dragOverCol === col.key;

        return (
          <div key={col.key}
            ref={el => { colDivRefs.current[col.key] = el; }}
            style={{
              background: isTarget ? col.bg : "var(--glass-bg)",
              border: `1px solid ${isTarget ? col.color : "var(--glass-border)"}`,
              borderRadius: 14, overflow: "hidden",
              backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)",
              transition: "all 0.15s",
              boxShadow: isTarget ? `0 0 0 2px ${col.color}44` : "none",
              outline: isTarget ? `2px dashed ${col.color}` : "none",
              outlineOffset: -2,
            }}>
            {/* Col header */}
            <div style={{ padding: "11px 14px", display: "flex", alignItems: "center", gap: 7, borderBottom: "1px solid var(--divider-subtle)" }}>
              <StatusIcon status={col.key} size={10} />
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text2)", flex: 1 }}>{col.label}</span>
              <span style={{ fontSize: 11, fontWeight: 700, padding: "1px 7px", borderRadius: 10, background: col.bg, color: col.color }}>{colTasks.length}</span>
            </div>

            {/* Drop hint */}
            {isTarget && draggingId && (
              <div style={{ margin: "8px 8px 0", padding: "7px", borderRadius: 8, border: `2px dashed ${col.color}`, background: col.bg, textAlign: "center", fontSize: 11, color: col.color, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
                <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12h14"/></svg>
                Mover para {col.label}
              </div>
            )}

            {/* Cards */}
            <div style={{ padding: "8px", display: "flex", flexDirection: "column", gap: 7, minHeight: 80 }}>
              {colTasks.length === 0 && !isTarget && (
                <div style={{ padding: "24px 10px", textAlign: "center", color: "var(--text4)", fontSize: 12, display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                  <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" style={{ opacity: 0.3 }}>
                    <rect x="3" y="3" width="18" height="18" rx="3"/>
                  </svg>
                  Vazio
                </div>
              )}
              {colTasks.map(t => {
                const priority  = t.priority ?? "medium";
                const assignees = t.assignees ?? (t.assigneeId ? [{ id: t.assigneeId, name: t.assigneeName ?? "?", initials: t.assigneeInitials, avatarGradient: t.assigneeColor }] : []);
                const isThis    = draggingId === t.id;
                const isOverdue = !t.done && t.dueDate && new Date(t.dueDate) < new Date();

                return (
                  <div key={t.id}
                    onPointerDown={e => handlePointerDown(e, t.id)}
                    onClick={() => { if (!draggingId) onTaskClick(t); }}
                    style={{
                      background: "var(--surface)", border: "1px solid var(--divider-subtle)",
                      borderRadius: 10, padding: "10px 12px",
                      cursor: draggingId ? "grabbing" : "grab",
                      transition: "opacity 0.15s", borderLeft: `3px solid ${PRIORITY_COLOR[priority]}`,
                      opacity: isThis ? 0.3 : 1, userSelect: "none",
                    }}
                    onMouseEnter={e => { if (!draggingId) (e.currentTarget as HTMLElement).style.boxShadow = "0 4px 16px rgba(0,0,0,0.1)"; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.boxShadow = ""; }}
                  >
                    <div style={{ display: "flex", alignItems: "flex-start", gap: 6, marginBottom: 7 }}>
                      <div style={{ paddingTop: 2, opacity: 0.22, flexShrink: 0 }}>
                        <svg width={10} height={14} viewBox="0 0 10 14" fill="var(--text3)">
                          <circle cx="3" cy="2.5" r="1.2"/><circle cx="7" cy="2.5" r="1.2"/>
                          <circle cx="3" cy="7" r="1.2"/><circle cx="7" cy="7" r="1.2"/>
                          <circle cx="3" cy="11.5" r="1.2"/><circle cx="7" cy="11.5" r="1.2"/>
                        </svg>
                      </div>
                      <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text)", lineHeight: 1.4, textDecoration: t.done ? "line-through" : "none", opacity: t.done ? 0.5 : 1, flex: 1 }}>{t.title}</div>
                    </div>
                    {t.description && (
                      <div style={{ fontSize: 11, color: "var(--text4)", lineHeight: 1.4, marginBottom: 8, overflow: "hidden", maxHeight: 30 }}>{t.description}</div>
                    )}
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 }}>
                      <span className={`t-tag ${t.tagClass}`} style={{ fontSize: 10.5 }}>{t.tag}</span>
                      <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                        {t.dueDate && (
                          <span style={{ fontSize: 10.5, color: isOverdue ? "var(--red)" : "var(--text4)", fontWeight: isOverdue ? 700 : 500, display: "flex", alignItems: "center", gap: 3 }}>
                            {isOverdue && <svg width={9} height={9} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>}
                            {new Date(t.dueDate).toLocaleDateString("pt-BR", { day: "numeric", month: "short" })}
                          </span>
                        )}
                        <AssigneesStack assignees={assignees} size={20} max={3} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── MEMBROS A PARTIR DAS TAREFAS (fallback) ─────────────────────────────────

function extractMembersFromTasks(tasks: Task[]): TaskAssignee[] {
  const map = new Map<string, TaskAssignee>();
  tasks.forEach(t => {
    const list = t.assignees ?? (t.assigneeId ? [{ id: t.assigneeId, name: t.assigneeName ?? "?", initials: t.assigneeInitials, avatarGradient: t.assigneeColor }] : []);
    list.forEach(a => { if (!map.has(a.id)) map.set(a.id, a); });
    if (t.creatorId && t.creatorName && !map.has(t.creatorId)) {
      map.set(t.creatorId, { id: t.creatorId, name: t.creatorName, initials: (t.creatorName).split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase(), avatarGradient: "var(--blue)" });
    }
  });
  return Array.from(map.values());
}

// ─── PAGE TODO ────────────────────────────────────────────────────────────────

export function PageTodo({ tasks: initialTasks, onNewTask, currentUserId, roleName, allMembers: propMembers }: {
  tasks: Task[];
  onNewTask: () => void;
  currentUserId: string;
  roleName: string;
  allMembers?: TaskAssignee[];
}) {
  const [items, setItems]               = useState<Task[]>(initialTasks);
  const [tab, setTab]                   = useState("Todas");
  const [sort, setSort]                 = useState("data");
  const [viewMode, setViewMode]         = useState<"list" | "kanban">("list");
  const [togglingId, setTogglingId]     = useState<string | null>(null);
  const [deletingId, setDeletingId]     = useState<string | null>(null);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [detailOpen, setDetailOpen]     = useState(false);

  const isAdmin   = isAdminRole(roleName);
  const isOwner   = isOwnerRole(roleName);
  const isManager = isManagerRole(roleName);
  const allMembers = propMembers ?? extractMembersFromTasks(items);

  // Sincroniza as tarefas vindas do App (prop) com o estado local.
  // Sem otimistas: a prop já contém apenas tarefas reais confirmadas pelo servidor.
  useEffect(() => {
    const visible = isAdmin
      ? initialTasks
      : initialTasks.filter(t =>
          t.assigneeId === currentUserId ||
          t.creatorId  === currentUserId ||
          t.assignees?.some(a => a.id === currentUserId)
        );
    setItems(visible);
  }, [initialTasks, currentUserId, isAdmin]);

  const toggle = async (id: string) => {
    const task = items.find(t => t.id === id); if (!task) return;
    const newDone = !task.done;
    const nextStatus = (newDone ? "done" : "todo") as Task["status"];
    setItems(p => p.map(t => t.id === id ? { ...t, done: newDone, status: nextStatus } : t));
    setSelectedTask(prev => prev?.id === id ? { ...prev, done: newDone, status: nextStatus } : prev);
    setTogglingId(id);
    try { await toggleTask(id, newDone); }
    catch { setItems(p => p.map(t => t.id === id ? { ...task } : t)); setSelectedTask(prev => prev?.id === id ? { ...task } : prev); }
    finally { setTogglingId(null); }
  };

  const handleStatusChange = useCallback(async (id: string, status: string) => {
    const task = items.find(t => t.id === id);
    if (!task || task.status === status) return;
    const done = status === "done";
    setItems(p => p.map(t => t.id === id ? { ...t, status: status as Task["status"], done } : t));
    setSelectedTask(prev => prev?.id === id ? { ...prev, status: status as Task["status"], done } : prev);
    try { await updateTask(id, { status }); }
    catch { setItems(p => p.map(t => t.id === id ? { ...task } : t)); setSelectedTask(prev => prev?.id === id ? { ...task } : prev); }
  }, [items]);

  const handleAssigneesChange = useCallback(async (id: string, assignees: TaskAssignee[]) => {
    const task = items.find(t => t.id === id); if (!task) return;
    const updated = { ...task, assignees, assigneeId: assignees[0]?.id, assigneeName: assignees[0]?.name, assigneeInitials: assignees[0]?.initials ?? "??", assigneeColor: assignees[0]?.avatarGradient ?? "#0071e3" };
    setItems(p => p.map(t => t.id === id ? updated : t));
    setSelectedTask(prev => prev?.id === id ? updated : prev);
    try {
      // Backend accepts single assigneeId (UUID) — send first if any
      const patch: Record<string, any> = {};
      if (assignees.length > 0) patch.assigneeId = assignees[0].id;
      await updateTask(id, patch);
    }
    catch { setItems(p => p.map(t => t.id === id ? { ...task } : t)); setSelectedTask(prev => prev?.id === id ? { ...task } : prev); }
  }, [items]);

  const handleDelete = async (id: string) => {
    const original = items.find(t => t.id === id);
    setItems(p => p.filter(t => t.id !== id));
    setDeletingId(id);
    try { await deleteTask(id); }
    catch { if (original) setItems(p => [original, ...p]); }
    finally { setDeletingId(null); }
  };

  const filtered = items.filter(t => {
    if (tab === "Para mim")   return !!(t.assignees?.some(a => a.id === currentUserId) || t.assigneeId === currentUserId || t.creatorId === currentUserId);
    if (tab === "Pendentes")  return !t.done;
    if (tab === "Concluídas") return t.done;
    if (tab === "Urgentes")   return t.priority === "urgent" && !t.done;
    if (tab === "Em Análise") return t.status === "review";
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sort === "az")         return a.title.localeCompare(b.title);
    if (sort === "status")     return (a.done ? 1 : 0) - (b.done ? 1 : 0);
    if (sort === "prioridade") { const order: Record<string,number> = { urgent:0,high:1,medium:2,low:3 }; return (order[a.priority ?? "medium"] ?? 2) - (order[b.priority ?? "medium"] ?? 2); }
    if (sort === "data")       { const toMs = (t: Task) => t.dueDate ? new Date(t.dueDate).getTime() : Infinity; return toMs(a) - toMs(b); }
    if (sort === "responsavel") { const nA = a.assignees?.[0]?.name ?? a.assigneeName ?? ""; const nB = b.assignees?.[0]?.name ?? b.assigneeName ?? ""; return nA.localeCompare(nB); }
    return 0;
  });

  const pendingCount = items.filter(t => !t.done).length;
  const urgentCount  = items.filter(t => t.priority === "urgent" && !t.done).length;

  return (
    <>
      <TaskDetailModal
        task={selectedTask}
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        onToggle={id => toggle(id)}
        onDelete={id => { handleDelete(id); setDetailOpen(false); }}
        onStatusChange={handleStatusChange}
        onAssigneesChange={handleAssigneesChange}
        allMembers={allMembers}
        canDelete={!!(selectedTask && (isAdmin || selectedTask.creatorId === currentUserId))}
        isAdmin={isAdmin}
        isManager={isManager}
      />

      <div>
        {/* ── Cabeçalho ── */}
        <div className="sec-head">
          <span className="sec-title">To-Do</span>
          <span className="sec-count">{`${pendingCount} pendentes`}</span>
          {urgentCount > 0 && (
            <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 9px", borderRadius: 20, background: "var(--red-tint)", color: "var(--red)", display: "flex", alignItems: "center", gap: 4 }}>
              <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
              {urgentCount} urgente{urgentCount > 1 ? "s" : ""}
            </span>
          )}
          {isOwner && <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: "var(--blue-tint)", color: "var(--blue)" }}>Owner</span>}
          {isManager && !isOwner && <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 8, background: "var(--surface-inset)", color: "var(--text3)" }}>Manager</span>}

          <div style={{ display: "flex", gap: 4, marginLeft: "auto", marginRight: 8 }}>
            {[
              { mode: "list" as const,   icon: <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg> },
              { mode: "kanban" as const, icon: <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg> },
            ].map(({ mode, icon }) => (
              <button key={mode} type="button" onClick={() => setViewMode(mode)} style={{ width: 30, height: 30, borderRadius: 7, border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", background: viewMode === mode ? "var(--blue)" : "var(--input-bg)", color: viewMode === mode ? "#fff" : "var(--text3)", transition: "all 0.15s" }}>{icon}</button>
            ))}
          </div>

          <button className="btn btn-primary btn-sm" onClick={onNewTask}>
            <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5v14"/></svg>
            Nova tarefa
          </button>
        </div>

        {<TodoStats tasks={items} />}

        {viewMode === "kanban" && (
          <KanbanView tasks={filtered} onTaskClick={t => { setSelectedTask(t); setDetailOpen(true); }} onStatusChange={handleStatusChange} />
        )}

        {viewMode === "list" && (
          <div className="panel">
            <FilterBar
              tabs={["Todas","Para mim","Pendentes","Concluídas","Urgentes","Em Análise"]}
              active={tab} onTab={setTab}
              sortOptions={[
                { value: "data",        label: "Por data"        },
                { value: "prioridade",  label: "Por prioridade"  },
                { value: "az",          label: "A → Z"           },
                { value: "status",      label: "Por status"      },
                { value: "responsavel", label: "Por responsável" },
              ]}
              sort={sort} onSort={setSort}
            />
            <div className="panel-divider" />

            {sorted.length === 0 && (
              <div className="empty-state">
                {tab === "Para mim"   ? "Nenhuma tarefa atribuída a você."
                : tab === "Urgentes" ? "Nenhuma tarefa urgente."
                : "Nenhuma tarefa neste filtro."}
              </div>
            )}

            {sorted.map(t => {
              const isMyTask   = t.assigneeId === currentUserId || t.creatorId === currentUserId || t.assignees?.some(a => a.id === currentUserId);
              const canDelete  = isAdmin || t.creatorId === currentUserId;
              const isDeleting = deletingId === t.id;
              const isToggling = togglingId === t.id;
              const assignees  = t.assignees ?? (t.assigneeId ? [{ id: t.assigneeId, name: t.assigneeName ?? "?", initials: t.assigneeInitials, avatarGradient: t.assigneeColor }] : []);
              const isOverdue  = !t.done && t.dueDate && new Date(t.dueDate) < new Date();
              const status     = t.status ?? (t.done ? "done" : "todo");

              return (
                <div key={t.id} className="task-row"
                  style={{ opacity: isDeleting ? 0.35 : 1, transition: "opacity 0.2s", cursor: "pointer" }}
                  onClick={() => { setSelectedTask(t); setDetailOpen(true); }}
                >
                  <div className={`t-check${t.done ? " done" : ""}`} onClick={e => { e.stopPropagation(); toggle(t.id); }} style={{ cursor: isToggling ? "wait" : "pointer", opacity: isToggling ? 0.5 : 1, flexShrink: 0 }} />

                  <div className="t-info" style={{ flex: 1, minWidth: 0 }}>
                    <div className={`t-title${t.done ? " done" : ""}`} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                      {t.title}
                      {!isAdmin && isMyTask && <span style={{ fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 10, background: "var(--blue-tint)", color: "var(--blue)", flexShrink: 0 }}>Minha</span>}
                      {t.description && (
                        <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="var(--text4)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, opacity: 0.45 }}>
                          <title>Tem descrição</title>
                          <path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/>
                          <polyline points="14,2 14,8 20,8"/><line x1="10" y1="13" x2="16" y2="13"/><line x1="10" y1="17" x2="16" y2="17"/>
                        </svg>
                      )}
                      {isOverdue && (
                        <span style={{ fontSize: 9.5, fontWeight: 700, padding: "1px 5px", borderRadius: 6, background: "var(--red-tint)", color: "var(--red)", flexShrink: 0, display: "flex", alignItems: "center", gap: 3 }}>
                          <svg width={8} height={8} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                          ATRASADA
                        </span>
                      )}
                    </div>
                    <div className="t-meta" style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <span className={`t-tag ${t.tagClass}`}>{t.tag}</span>
                      {status !== "todo" && status !== "done" && <StatusBadge status={status} />}
                      {t.priority && t.priority !== "medium" && <span style={{ fontSize: 10.5, fontWeight: 700, color: PRIORITY_COLOR[t.priority] }}>{PRIORITY_LABEL[t.priority]}</span>}
                      <span className="t-date" style={{ color: isOverdue ? "var(--red)" : undefined }}>{t.date}</span>
                      {t.projectName && (
                        <span style={{ fontSize: 10.5, color: "var(--text4)", fontWeight: 500, display: "flex", alignItems: "center", gap: 3 }}>
                          <svg width={10} height={10} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
                          {t.projectName}
                        </span>
                      )}
                      {isAdmin && assignees.length > 0 && <span style={{ fontSize: 11, color: "var(--text4)", fontWeight: 500 }}>· {assignees.map(a => a.name.split(" ")[0]).join(", ")}</span>}
                    </div>
                  </div>

                  {/* Direita — sem StatusChanger inline */}
                  <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
                    <AssigneesStack assignees={assignees} size={24} max={4} />
                    {canDelete && (
                      <button type="button" onClick={() => handleDelete(t.id)} disabled={!!deletingId}
                        style={{ width: 26, height: 26, borderRadius: 6, border: "none", background: "transparent", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text4)", transition: "all 0.15s", opacity: isDeleting ? 0.3 : 1 }}
                        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "var(--red-tint)"; (e.currentTarget as HTMLElement).style.color = "var(--red)"; }}
                        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "transparent"; (e.currentTarget as HTMLElement).style.color = "var(--text4)"; }}
                      >
                        <svg width={13} height={13} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            <div className="add-row" onClick={onNewTask}>
              <svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5v14"/></svg>
              <span>Nova tarefa</span>
            </div>
          </div>
        )}

        {/* ── Relatórios por cargo ── */}
        {<ReportsSection tasks={items} roleName={roleName} />}
      </div>
    </>
  );
}

export default PageTodo;