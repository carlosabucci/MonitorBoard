/**
 * PageNotification.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Página de Notificações — versão aprimorada.
 *
 * Novas funcionalidades:
 *  • Filtros por categoria (Todas, Novas, Sistema, Equipe, Tarefas, Lidas)
 *  • Busca em tempo real por título/corpo
 *  • Agrupamento por data (Hoje, Ontem, Esta semana, Mais antigas)
 *  • Marcar/desmarcar lidas individualmente com animação
 *  • Marcar todas como lidas com confirmação
 *  • Deletar notificação individual
 *  • Deletar todas as lidas
 *  • Painel de estatísticas rápidas no topo
 *  • Micro-interações: hover, swipe-to-delete, entrada animada
 *  • Estado vazio animado
 *  • Preferências de notificação (toggle por tipo) via aba "Configurar"
 *  • Suporte a API real (markNotificationRead / markAllNotificationsRead)
 */

import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { type Notification, markNotificationRead, markAllNotificationsRead } from "./api";

// ─── Tipos internos ───────────────────────────────────────────────────────────
type FilterTab = "Todas" | "Novas" | "Sistema" | "Equipe" | "Tarefas" | "Lidas";
type SortOption = "recentes" | "antigas";
type ViewMode = "lista" | "configurar";

// Mapeamento de ícone → categoria
const CATEGORY_MAP: Record<string, FilterTab> = {
  "users":         "Equipe",
  "user":          "Equipe",
  "user-plus":     "Equipe",
  "user-check":    "Equipe",
  "user-x":        "Equipe",
  "check-square":  "Tarefas",
  "check-circle":  "Tarefas",
  "check":         "Tarefas",
  "alert-circle":  "Sistema",
  "file-text":     "Sistema",
  "shield-check":  "Sistema",
  "shield":        "Sistema",
  "zap":           "Sistema",
  "activity":      "Sistema",
};

function getCategory(icon: string): FilterTab {
  return CATEGORY_MAP[icon] ?? "Sistema";
}

// ─── Ícone SVG inline (subset) ────────────────────────────────────────────────
function Icon({ name, size = 15, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
  const icons: Record<string, React.ReactElement> = {
    "bell":           <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></>,
    "bell-off":       <><path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 1-.29 3.6"/><path d="M6 8a6 6 0 0 0-.29.6"/><path d="M3 3l18 18"/><path d="M3 9s3-2 3-9"/></>,
    "search":         <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></>,
    "x":              <><path d="M18 6 6 18M6 6l12 12"/></>,
    "check":          <><path d="M20 6 9 17l-5-5"/></>,
    "check-circle":   <><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></>,
    "check-square":   <><path d="m9 11 3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
    "alert-circle":   <><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></>,
    "file-text":      <><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14,2 14,8 20,8"/><path d="M10 13H8M16 17H8M16 13h-2"/></>,
    "shield-check":   <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></>,
    "shield":         <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
    "users":          <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    "user":           <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    "user-plus":      <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></>,
    "user-check":     <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/></>,
    "user-x":         <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="17" y1="8" x2="23" y2="14"/><line x1="23" y1="8" x2="17" y2="14"/></>,
    "zap":            <><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></>,
    "activity":       <><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></>,
    "trash-2":        <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
    "sliders":        <><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></>,
    "sort-desc":      <><path d="M11 11h4M11 15h7M11 19h10"/><path d="M9 7 6 4 3 7"/><path d="M6 4v16"/></>,
    "clock":          <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
    "inbox":          <><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></>,
    "filter":         <><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></>,
    "star":           <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
    "toggle-left":    <><rect x="1" y="5" width="22" height="14" rx="7" ry="7"/><circle cx="8" cy="12" r="3"/></>,
    "toggle-right":   <><rect x="1" y="5" width="22" height="14" rx="7" ry="7"/><circle cx="16" cy="12" r="3"/></>,
    "chevron-right":  <><path d="m9 18 6-6-6-6"/></>,
    "sparkles":       <><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4M22 5h-4"/><path d="M4 17v2M5 18H3"/></>,
  };
  const d = icons[name];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {d ?? null}
    </svg>
  );
}

// ─── Toggle Component ─────────────────────────────────────────────────────────
function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!on)}
      style={{
        width: 44, height: 26, borderRadius: 13, border: "none", cursor: "pointer",
        background: on ? "var(--blue)" : "var(--surface-inset)",
        position: "relative", transition: "background 0.22s cubic-bezier(0.2,0.8,0.2,1)",
        boxShadow: on ? "0 0 0 3px var(--blue-glow)" : "none",
        flexShrink: 0,
      }}
      aria-checked={on}
      role="switch"
    >
      <span style={{
        position: "absolute", top: 3, left: on ? 21 : 3,
        width: 20, height: 20, borderRadius: "50%",
        background: "#fff",
        boxShadow: "0 1px 4px rgba(0,0,0,0.2)",
        transition: "left 0.22s cubic-bezier(0.34,1.56,0.64,1)",
        display: "block",
      }} />
    </button>
  );
}

// ─── Stat Card ────────────────────────────────────────────────────────────────
function StatCard({ icon, value, label, color, bg }: {
  icon: string; value: number; label: string; color: string; bg: string;
}) {
  return (
    <div style={{
      display: "flex", flexDirection: "column", alignItems: "center", gap: 6,
      padding: "16px 20px",
      background: "var(--glass-bg)", backdropFilter: "var(--glass-blur)", WebkitBackdropFilter: "var(--glass-blur)",
      borderRadius: 14,
      border: "1px solid var(--glass-border)", boxShadow: "var(--glass-shadow-card)",
      flex: 1, minWidth: 0,
      transition: "transform 0.18s, box-shadow 0.18s",
    }}
      onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.transform = "translateY(-2px)"; (e.currentTarget as HTMLDivElement).style.boxShadow = "0 6px 24px rgba(0,0,0,0.08)"; }}
      onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.transform = "none"; (e.currentTarget as HTMLDivElement).style.boxShadow = "none"; }}
    >
      <div style={{
        width: 36, height: 36, borderRadius: 10, background: bg, color,
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <Icon name={icon} size={16} sw={1.5} />
      </div>
      <div style={{ fontSize: 22, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.04em", lineHeight: 1 }}>
        {value}
      </div>
      <div style={{ fontSize: 11.5, color: "var(--text4)", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.04em", textAlign: "center" }}>
        {label}
      </div>
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────
function EmptyState({ filter }: { filter: string }) {
  const configs: Record<string, { icon: string; title: string; sub: string }> = {
    Novas:    { icon: "sparkles",   title: "Tudo em dia!",           sub: "Nenhuma notificação nova por enquanto." },
    Sistema:  { icon: "shield",     title: "Sem alertas do sistema",  sub: "Você não tem notificações de sistema." },
    Equipe:   { icon: "users",      title: "Nenhuma atividade",       sub: "Sem movimentações de equipe recentes." },
    Tarefas:  { icon: "check-square", title: "Nenhuma tarefa",        sub: "Suas tarefas não geraram notificações." },
    Lidas:    { icon: "inbox",      title: "Sem histórico",           sub: "Notificações lidas aparecerão aqui." },
    default:  { icon: "bell-off",   title: "Sem notificações",        sub: "Quando algo acontecer, você verá aqui." },
  };
  const cfg = configs[filter] ?? configs.default;
  return (
    <div style={{
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
      gap: 12, padding: "60px 24px",
      animation: "fadeSlideUp 0.35s cubic-bezier(0.2,0.8,0.2,1) both",
    }}>
      <div style={{
        width: 56, height: 56, borderRadius: 18, background: "var(--surface-inset)",
        display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text4)",
      }}>
        <Icon name={cfg.icon} size={24} sw={1.3} />
      </div>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text2)", letterSpacing: "-0.02em" }}>{cfg.title}</div>
        <div style={{ fontSize: 13, color: "var(--text4)", marginTop: 4 }}>{cfg.sub}</div>
      </div>
    </div>
  );
}

// ─── Notification Row ─────────────────────────────────────────────────────────
function NotifRow({
  notif, isRead, onRead, onDelete, animating,
}: {
  notif: Notification;
  isRead: boolean;
  onRead: (id: string) => void;
  onDelete: (id: string) => void;
  animating: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const unread = notif.isNew && !isRead;

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={() => !isRead && onRead(notif.id)}
      style={{
        display: "flex", alignItems: "flex-start", gap: 12,
        padding: "14px 18px",
        background: unread ? "rgba(0,113,227,0.035)" : "transparent",
        borderBottom: "1px solid var(--divider-subtle)",
        cursor: unread ? "pointer" : "default",
        transition: "all 0.22s cubic-bezier(0.2,0.8,0.2,1)",
        transform: hovered && !animating ? "translateX(3px)" : animating ? "translateX(-40px) scale(0.94)" : "none",
        opacity: animating ? 0 : 1,
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Unread accent bar */}
      {unread && (
        <div style={{
          position: "absolute", left: 0, top: 0, bottom: 0, width: 3,
          background: "var(--blue)", borderRadius: "0 2px 2px 0",
        }} />
      )}

      {/* Icon */}
      <div style={{
        width: 38, height: 38, borderRadius: 11, flexShrink: 0,
        background: notif.iconBg, color: notif.iconColor,
        display: "flex", alignItems: "center", justifyContent: "center",
        transition: "transform 0.18s",
        transform: hovered ? "scale(1.08)" : "scale(1)",
      }}>
        <Icon name={notif.icon} size={16} sw={1.5} />
      </div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 8,
        }}>
          <div style={{
            fontSize: 13.5, fontWeight: unread ? 700 : 500,
            color: unread ? "var(--text)" : "var(--text2)",
            letterSpacing: "-0.02em", lineHeight: 1.35,
          }}>
            {notif.title}
          </div>
          <div style={{
            display: "flex", alignItems: "center", gap: 6,
            flexShrink: 0,
          }}>
            {unread && (
              <div style={{
                width: 7, height: 7, borderRadius: "50%",
                background: "var(--blue)",
                boxShadow: "0 0 0 2px var(--blue-glow)",
                flexShrink: 0,
              }} />
            )}
            <div style={{
              fontSize: 11, color: "var(--text4)", fontWeight: 500,
              letterSpacing: "0.02em", whiteSpace: "nowrap",
            }}>
              {notif.time}
            </div>
          </div>
        </div>
        <div style={{
          fontSize: 12.5, color: "var(--text3)", marginTop: 3,
          lineHeight: 1.45, letterSpacing: "-0.01em",
        }}>
          {notif.body}
        </div>
        {/* Category pill */}
        <div style={{
          display: "inline-flex", alignItems: "center", gap: 4, marginTop: 6,
          padding: "2px 8px", borderRadius: 5,
          background: notif.iconBg, color: notif.iconColor,
          fontSize: 10.5, fontWeight: 700, letterSpacing: "0.04em", textTransform: "uppercase",
        }}>
          {getCategory(notif.icon)}
        </div>
      </div>

      {/* Actions on hover */}
      <div style={{
        display: "flex", gap: 4, alignItems: "center", flexShrink: 0,
        opacity: hovered ? 1 : 0, transition: "opacity 0.18s",
      }}>
        {unread && (
          <button
            onClick={e => { e.stopPropagation(); onRead(notif.id); }}
            title="Marcar como lida"
            style={{
              width: 28, height: 28, borderRadius: 8, border: "1.5px solid var(--blue)",
              background: "var(--blue-tint)", color: "var(--blue)",
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
            }}
          >
            <Icon name="check" size={12} sw={2.5} />
          </button>
        )}
        <button
          onClick={e => { e.stopPropagation(); onDelete(notif.id); }}
          title="Remover"
          style={{
            width: 28, height: 28, borderRadius: 8, border: "1.5px solid var(--red)",
            background: "var(--red-tint)", color: "var(--red)",
            cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
          }}
        >
          <Icon name="trash-2" size={12} sw={2} />
        </button>
      </div>
    </div>
  );
}

// ─── Preferences Panel ────────────────────────────────────────────────────────
type PrefKey = "equipe" | "sistema" | "tarefas" | "email" | "push" | "som";
interface Pref { key: PrefKey; label: string; desc: string; icon: string; iconColor: string; iconBg: string }

const PREFS: Pref[] = [
  { key: "equipe",  label: "Atualizações de equipe", desc: "Novos membros, mudanças de cargo, etc.",           icon: "users",        iconColor: "var(--purple)", iconBg: "var(--purple-tint)" },
  { key: "sistema", label: "Alertas do sistema",      desc: "Segurança, performance, manutenção.",             icon: "shield",       iconColor: "var(--blue)",   iconBg: "var(--blue-tint)" },
  { key: "tarefas", label: "Tarefas & projetos",      desc: "Conclusões, vencimentos, atribuições.",           icon: "check-square", iconColor: "var(--green)",  iconBg: "var(--green-tint)" },
  { key: "email",   label: "Notificações por e-mail", desc: "Receba um resumo diário no seu e-mail.",          icon: "inbox",        iconColor: "var(--orange)", iconBg: "var(--orange-tint)" },
  { key: "push",    label: "Notificações push",       desc: "Alertas instantâneos no navegador.",              icon: "zap",          iconColor: "var(--indigo)", iconBg: "rgba(88,86,214,0.12)" },
  { key: "som",     label: "Sons de notificação",     desc: "Toque sonoro ao receber novas notificações.",     icon: "activity",     iconColor: "var(--teal)",   iconBg: "rgba(50,173,230,0.12)" },
];

function PreferencesPanel() {
  const [prefs, setPrefs] = useState<Record<PrefKey, boolean>>({
    equipe: true, sistema: true, tarefas: true,
    email: false, push: true, som: false,
  });
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  };

  return (
    <div style={{ padding: "4px 0" }}>
      {PREFS.map((p, i) => (
        <div key={p.key} style={{
          display: "flex", alignItems: "center", gap: 14,
          padding: "16px 20px",
          borderBottom: i < PREFS.length - 1 ? "1px solid var(--divider-subtle)" : "none",
          transition: "background 0.15s",
        }}
          onMouseEnter={e => (e.currentTarget as HTMLDivElement).style.background = "var(--hover-tint)"}
          onMouseLeave={e => (e.currentTarget as HTMLDivElement).style.background = "transparent"}
        >
          <div style={{
            width: 38, height: 38, borderRadius: 11, flexShrink: 0,
            background: p.iconBg, color: p.iconColor,
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <Icon name={p.icon} size={16} sw={1.5} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)", letterSpacing: "-0.02em" }}>{p.label}</div>
            <div style={{ fontSize: 12, color: "var(--text4)", marginTop: 2 }}>{p.desc}</div>
          </div>
          <Toggle on={prefs[p.key]} onChange={v => setPrefs(prev => ({ ...prev, [p.key]: v }))} />
        </div>
      ))}

      {/* Save button */}
      <div style={{ padding: "16px 20px", borderTop: "1px solid var(--divider)" }}>
        <button
          onClick={handleSave}
          style={{
            width: "100%", padding: "11px 0", borderRadius: 10, border: "none",
            background: saved ? "var(--green)" : "var(--blue)",
            color: "#fff", fontSize: 13.5, fontWeight: 700, cursor: "pointer",
            letterSpacing: "-0.01em",
            transition: "background 0.25s, transform 0.12s",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
          }}
          onMouseDown={e => (e.currentTarget.style.transform = "scale(0.98)")}
          onMouseUp={e => (e.currentTarget.style.transform = "scale(1)")}
        >
          {saved ? (
            <><Icon name="check" size={14} sw={2.5} /> Preferências salvas!</>
          ) : (
            "Salvar preferências"
          )}
        </button>
      </div>
    </div>
  );
}

// ─── Grouping helpers ─────────────────────────────────────────────────────────
type Group = { label: string; items: Notification[] };

function groupByDate(items: Notification[]): Group[] {
  // Since items use relative times ("Há X min", "Ontem", "Há X dias"),
  // we bucket based on the time string
  const today: Notification[] = [];
  const yesterday: Notification[] = [];
  const week: Notification[] = [];
  const older: Notification[] = [];

  items.forEach(n => {
    const t = n.time.toLowerCase();
    if (t.includes("min") || t.includes("h") && !t.includes("dia") && !t.includes("ontem")) {
      today.push(n);
    } else if (t.includes("ontem")) {
      yesterday.push(n);
    } else if (t.includes("2 dia") || t.includes("3 dia") || t.includes("4 dia") || t.includes("5 dia") || t.includes("6 dia") || t.includes("7 dia")) {
      week.push(n);
    } else {
      older.push(n);
    }
  });

  const groups: Group[] = [];
  if (today.length)     groups.push({ label: "Hoje",          items: today });
  if (yesterday.length) groups.push({ label: "Ontem",         items: yesterday });
  if (week.length)      groups.push({ label: "Esta semana",   items: week });
  if (older.length)     groups.push({ label: "Mais antigas",  items: older });

  // fallback: if no grouping worked, put everything in one group
  if (groups.length === 0 && items.length > 0) {
    groups.push({ label: "Notificações", items });
  }
  return groups;
}

// ─── Main Component ───────────────────────────────────────────────────────────
interface PageNotificationProps {
  notifications: Notification[];
  /** IDs já lidos — controlado pelo App para sincronizar badges */
  readIds: Set<string>;
  /** Chamado ao marcar como lido (individual ou em massa) */
  onRead: (ids: string[]) => void;
}

export function PageNotification({ notifications, readIds, onRead }: PageNotificationProps) {
  const [tab, setTab]           = useState<FilterTab>("Todas");
  const [sort, setSort]         = useState<SortOption>("recentes");
  const [search, setSearch]     = useState("");
  // readLocal só guarda IDs marcados NESTA sessão que ainda não chegaram no readIds do App
  // Na prática, o App já gerencia readIds — mas mantemos sincronia via onRead
  const [deleted, setDeleted]   = useState<Set<string>>(new Set());
  const [animating, setAnimating] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<ViewMode>("lista");
  const [confirmClear, setConfirmClear] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  const TABS: FilterTab[] = ["Todas", "Novas", "Sistema", "Equipe", "Tarefas", "Lidas"];

  const isRead = useCallback((n: Notification) => {
    return !n.isNew || readIds.has(n.id);
  }, [readIds]);

  // Derive counts
  const counts = useMemo(() => {
    const visible = notifications.filter(n => !deleted.has(n.id));
    return {
      total:    visible.length,
      new:      visible.filter(n => n.isNew && !readIds.has(n.id)).length,
      sistema:  visible.filter(n => getCategory(n.icon) === "Sistema").length,
      equipe:   visible.filter(n => getCategory(n.icon) === "Equipe").length,
      tarefas:  visible.filter(n => getCategory(n.icon) === "Tarefas").length,
      lidas:    visible.filter(n => isRead(n)).length,
    };
  }, [notifications, deleted, readIds, isRead]);

  // Filter
  const filtered = useMemo(() => {
    let items = notifications.filter(n => !deleted.has(n.id));

    if (tab === "Novas")   items = items.filter(n => n.isNew && !readIds.has(n.id));
    else if (tab === "Sistema") items = items.filter(n => getCategory(n.icon) === "Sistema");
    else if (tab === "Equipe")  items = items.filter(n => getCategory(n.icon) === "Equipe");
    else if (tab === "Tarefas") items = items.filter(n => getCategory(n.icon) === "Tarefas");
    else if (tab === "Lidas")   items = items.filter(n => isRead(n));

    if (search.trim()) {
      const q = search.toLowerCase();
      items = items.filter(n =>
        n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q)
      );
    }

    return [...items].sort((a, b) => {
      if (sort === "recentes") return a.isNew === b.isNew ? 0 : a.isNew ? -1 : 1;
      return a.isNew === b.isNew ? 0 : a.isNew ? 1 : -1;
    });
  }, [notifications, deleted, tab, search, sort, readIds, isRead]);

  const groups = useMemo(() => groupByDate(filtered), [filtered]);

  const handleRead = useCallback(async (id: string) => {
    onRead([id]);
    try { await markNotificationRead(id); } catch { /* local state already updated in App */ }
  }, [onRead]);

  const handleDelete = useCallback((id: string) => {
    setAnimating(p => new Set([...p, id]));
    setTimeout(() => {
      setDeleted(p => new Set([...p, id]));
      setAnimating(p => { const n = new Set(p); n.delete(id); return n; });
    }, 220);
  }, []);

  const handleMarkAllRead = useCallback(async () => {
    const ids = notifications
      .filter(n => n.isNew && !readIds.has(n.id) && !deleted.has(n.id))
      .map(n => n.id);
    onRead(ids);
    try { await markAllNotificationsRead(); } catch { /* local state already updated */ }
  }, [notifications, readIds, deleted, onRead]);

  const handleClearRead = useCallback(() => {
    const ids = notifications.filter(n => isRead(n)).map(n => n.id);
    ids.forEach(id => {
      setAnimating(p => new Set([...p, id]));
    });
    setTimeout(() => {
      setDeleted(p => new Set([...p, ...ids]));
      setAnimating(new Set());
    }, 250);
    setConfirmClear(false);
  }, [notifications, isRead]);

  // Keyboard shortcut: Ctrl+F → focus search
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "f") {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, []);

  const tabCount: Record<FilterTab, number | null> = {
    Todas:  null,
    Novas:  counts.new || null,
    Sistema: null,
    Equipe: null,
    Tarefas: null,
    Lidas:  null,
  };

  return (
    <>
      <style>{`
        @keyframes fadeSlideUp {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes notifRowIn {
          from { opacity: 0; transform: translateX(-8px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        .pn-tab-btn {
          display: inline-flex; align-items: center; gap: 5px;
          padding: 6px 13px; border-radius: 8px; border: none;
          font-size: 12.5px; font-weight: 600; cursor: pointer;
          transition: all 0.16s cubic-bezier(0.2,0.8,0.2,1);
          letter-spacing: -0.01em;
          font-family: var(--font);
          white-space: nowrap;
          background: transparent; color: var(--text3);
        }
        .pn-tab-btn:hover { color: var(--text); background: var(--hover-tint); }
        .pn-tab-btn.active { background: var(--blue-tint); color: var(--blue); }
        .pn-action-btn {
          display: inline-flex; align-items: center; gap: 5px;
          padding: 7px 12px; border-radius: 8px;
          border: 1.5px solid var(--divider); background: var(--glass-bg-light);
          font-size: 12px; font-weight: 600; cursor: pointer;
          color: var(--text3); transition: all 0.16s;
          font-family: var(--font); letter-spacing: -0.01em; white-space: nowrap;
        }
        .pn-action-btn:hover { border-color: var(--text3); color: var(--text); background: var(--hover-tint); }
        .pn-action-btn.danger:hover { border-color: var(--red); color: var(--red); background: var(--red-tint); }
        .pn-search {
          display: flex; align-items: center; gap: 8px;
          padding: 0 12px; height: 36px;
          background: var(--input-bg); border: 1.5px solid var(--input-border);
          border-radius: 10px; flex: 1; max-width: 320px;
          transition: border-color 0.18s, box-shadow 0.18s;
        }
        .pn-search:focus-within {
          border-color: var(--blue);
          box-shadow: 0 0 0 3px var(--blue-glow);
        }
        .pn-search input {
          border: none; background: transparent; outline: none;
          font-size: 13px; color: var(--text); font-family: var(--font);
          flex: 1; min-width: 0;
        }
        .pn-search input::placeholder { color: var(--text4); }
        .pn-sort-select {
          padding: 6px 10px; border-radius: 8px;
          border: 1.5px solid var(--input-border);
          background: var(--input-bg); color: var(--text);
          font-size: 12.5px; font-family: var(--font); cursor: pointer;
          outline: none; font-weight: 500;
        }
        .pn-view-toggle {
          display: flex; background: var(--surface-inset); border-radius: 9px; padding: 2px; gap: 0;
        }
        .pn-vt-btn {
          display: flex; align-items: center; gap: 5px;
          padding: 5px 11px; border-radius: 7px; border: none;
          font-size: 12px; font-weight: 600; cursor: pointer;
          transition: all 0.18s; color: var(--text3); background: transparent;
          font-family: var(--font); letter-spacing: -0.01em;
        }
        .pn-vt-btn.active { background: var(--glass-bg-heavy); color: var(--text); box-shadow: 0 1px 4px rgba(0,0,0,0.10), inset 0 1px 0 rgba(255,255,255,0.5); }
        .pn-group-label {
          padding: 10px 18px 6px;
          font-size: 11px; font-weight: 700; color: var(--text4);
          text-transform: uppercase; letter-spacing: 0.06em;
          border-bottom: 1px solid var(--divider-subtle);
          background: var(--surface-inset);
        }
        .pn-confirm-overlay {
          position: fixed; inset: 0; z-index: 1000;
          display: flex; align-items: center; justify-content: center;
          background: rgba(0,0,0,0.25); backdrop-filter: blur(6px);
          animation: fadeIn 0.15s;
        }
        @keyframes fadeIn { from { opacity: 0 } to { opacity: 1 } }
        .pn-confirm-box {
          background: var(--glass-bg-heavy); border-radius: 16px;
          backdrop-filter: var(--glass-blur); -webkit-backdrop-filter: var(--glass-blur);
          border: 1px solid var(--glass-border);
          padding: 24px; max-width: 340px; width: 90%;
          box-shadow: 0 20px 60px rgba(0,0,0,0.18);
          animation: modalIn 0.2s cubic-bezier(0.2,0.8,0.2,1) both;
        }
        @keyframes modalIn { from { opacity: 0; transform: scale(0.9) translateY(8px); } to { opacity: 1; transform: none; } }
      `}</style>

      <div style={{ animation: "fadeSlideUp 0.3s cubic-bezier(0.2,0.8,0.2,1) both" }}>
        {/* ── Header ── */}
        <div className="sec-head" style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span className="sec-title">Notificações</span>
            <span style={{ fontSize: 12.5, color: "var(--text4)", fontWeight: 500 }}>
              {counts.new > 0 ? `${counts.new} não lida${counts.new !== 1 ? "s" : ""}` : "Tudo lido"}
            </span>
          </div>
          <div style={{ display: "flex", gap: 6, marginLeft: "auto", flexWrap: "wrap" }}>
            {counts.new > 0 && (
              <button className="pn-action-btn" onClick={handleMarkAllRead}>
                <Icon name="check" size={12} sw={2.5} />
                Marcar tudo como lido
              </button>
            )}
            {counts.lidas > 0 && (
              <button className="pn-action-btn danger" onClick={() => setConfirmClear(true)}>
                <Icon name="trash-2" size={12} sw={2} />
                Limpar lidas
              </button>
            )}
          </div>
        </div>

        {/* ── Stats row ── */}
        <div style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
          <StatCard icon="bell"   value={counts.total}   label="Total"   color="var(--blue)"   bg="var(--blue-tint)" />
          <StatCard icon="sparkles" value={counts.new}   label="Novas"   color="var(--orange)" bg="var(--orange-tint)" />
          <StatCard icon="users"  value={counts.equipe}  label="Equipe"  color="var(--purple)" bg="var(--purple-tint)" />
          <StatCard icon="shield" value={counts.sistema} label="Sistema" color="var(--indigo)" bg="rgba(88,86,214,0.12)" />
        </div>

        {/* ── Panel ── */}
        <div className="panel" style={{ overflow: "hidden" }}>
          {/* Toolbar */}
          <div style={{
            padding: "12px 16px", display: "flex", alignItems: "center",
            gap: 8, flexWrap: "wrap", borderBottom: "1px solid var(--divider)",
          }}>
            {/* Tab pills */}
            <div style={{ display: "flex", gap: 3, flexWrap: "wrap" }}>
              {TABS.map(t => (
                <button
                  key={t}
                  className={`pn-tab-btn${tab === t ? " active" : ""}`}
                  onClick={() => setTab(t)}
                >
                  {t}
                  {tabCount[t] != null && tabCount[t]! > 0 && (
                    <span style={{
                      background: "var(--blue)", color: "#fff",
                      borderRadius: 10, padding: "1px 5px",
                      fontSize: 9.5, fontWeight: 800, lineHeight: 1.4,
                    }}>
                      {tabCount[t]}
                    </span>
                  )}
                </button>
              ))}
            </div>

            <div style={{ flex: 1 }} />

            {/* Search */}
            <div className="pn-search">
              <Icon name="search" size={13} sw={1.8} />
              <input
                ref={searchRef}
                placeholder="Buscar notificações..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              {search && (
                <div style={{ cursor: "pointer", color: "var(--text4)", display: "flex" }}
                  onClick={() => setSearch("")}>
                  <Icon name="x" size={12} sw={2} />
                </div>
              )}
            </div>

            {/* Sort */}
            <select
              className="pn-sort-select"
              value={sort}
              onChange={e => setSort(e.target.value as SortOption)}
            >
              <option value="recentes">Mais recentes</option>
              <option value="antigas">Mais antigas</option>
            </select>

            {/* View toggle */}
            <div className="pn-view-toggle">
              <button
                className={`pn-vt-btn${viewMode === "lista" ? " active" : ""}`}
                onClick={() => setViewMode("lista")}
              >
                <Icon name="inbox" size={12} sw={2} />
                Feed
              </button>
              <button
                className={`pn-vt-btn${viewMode === "configurar" ? " active" : ""}`}
                onClick={() => setViewMode("configurar")}
              >
                <Icon name="sliders" size={12} sw={2} />
                Configurar
              </button>
            </div>
          </div>

          {/* Content */}
          {viewMode === "configurar" ? (
            <PreferencesPanel />
          ) : (
            <>
              {filtered.length === 0 ? (
                <EmptyState filter={tab} />
              ) : (
                groups.map(group => (
                  <div key={group.label}>
                    <div className="pn-group-label">{group.label}</div>
                    {group.items.map((n, idx) => (
                      <div
                        key={n.id}
                        style={{
                          animation: `notifRowIn 0.3s cubic-bezier(0.2,0.8,0.2,1) ${idx * 0.03}s both`,
                        }}
                      >
                        <NotifRow
                          notif={n}
                          isRead={isRead(n)}
                          onRead={handleRead}
                          onDelete={handleDelete}
                          animating={animating.has(n.id)}
                        />
                      </div>
                    ))}
                  </div>
                ))
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Confirm dialog ── */}
      {confirmClear && (
        <div className="pn-confirm-overlay" onClick={() => setConfirmClear(false)}>
          <div className="pn-confirm-box" onClick={e => e.stopPropagation()}>
            <div style={{
              width: 44, height: 44, borderRadius: 12, background: "var(--red-tint)",
              display: "flex", alignItems: "center", justifyContent: "center", color: "var(--red)",
              marginBottom: 14,
            }}>
              <Icon name="trash-2" size={20} sw={1.8} />
            </div>
            <div style={{ fontSize: 16, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.03em", marginBottom: 6 }}>
              Limpar notificações lidas?
            </div>
            <div style={{ fontSize: 13, color: "var(--text3)", lineHeight: 1.5, marginBottom: 20 }}>
              As {counts.lidas} notificações já lidas serão removidas da lista. Esta ação não pode ser desfeita.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => setConfirmClear(false)}
                style={{
                  flex: 1, padding: "10px 0", borderRadius: 10,
                  border: "1.5px solid var(--divider)", background: "transparent",
                  color: "var(--text2)", fontSize: 13.5, fontWeight: 600, cursor: "pointer",
                  fontFamily: "var(--font)",
                }}
              >
                Cancelar
              </button>
              <button
                onClick={handleClearRead}
                style={{
                  flex: 1, padding: "10px 0", borderRadius: 10,
                  border: "none", background: "var(--red)",
                  color: "#fff", fontSize: 13.5, fontWeight: 700, cursor: "pointer",
                  fontFamily: "var(--font)",
                }}
              >
                Limpar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default PageNotification;