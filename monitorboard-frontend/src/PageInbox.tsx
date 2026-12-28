import React, { useState, useEffect, useRef, useCallback } from "react";
import type { TeamMember } from "./api";
import { messagesApi, type InboxMessage, type SentMessage } from "./api";

// ─── ICON ──────────────────────────────────────────────────────────────────────
function Icon({ name, size = 15, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
  const icons: Record<string, React.ReactElement> = {
    "search":          <><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></>,
    "plus":            <><path d="M5 12h14M12 5v14"/></>,
    "x":               <><path d="M18 6 6 18M6 6l12 12"/></>,
    "mail":            <><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></>,
    "mail-open":       <><path d="M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z"/><path d="m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10"/></>,
    "reply":           <><polyline points="9 17 4 12 9 7"/><path d="M20 18v-2a4 4 0 0 0-4-4H4"/></>,
    "forward":         <><polyline points="15 17 20 12 15 7"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/></>,
    "star":            <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
    "star-fill":       <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="currentColor"/></>,
    "archive":         <><rect x="2" y="4" width="20" height="5" rx="2"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/></>,
    "trash-2":         <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
    "chevron-down":    <><path d="m6 9 6 6 6-6"/></>,
    "chevron-left":    <><path d="m15 18-6-6 6-6"/></>,
    "chevron-up":      <><path d="m18 15-6-6-6 6"/></>,
    "inbox":           <><polyline points="22 12 16 12 14 15 10 15 8 12 2 12"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></>,
    "send":            <><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></>,
    "paperclip":       <><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/></>,
    "link":            <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></>,
    "tag":             <><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></>,
    "check":           <><path d="M20 6 9 17l-5-5"/></>,
    "check-circle":    <><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/></>,
    "clock":           <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
    "eye":             <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></>,
    "filter":          <><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></>,
    "zap":             <><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></>,
    "more-horizontal": <><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></>,
    "edit":            <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
    "users":           <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    "minimize-2":      <><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="10" y1="14" x2="3" y2="21"/><line x1="21" y1="3" x2="14" y2="10"/></>,
    "bold":            <><path d="M6 4h8a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/><path d="M6 12h9a4 4 0 0 1 4 4 4 4 0 0 1-4 4H6z"/></>,
    "italic":          <><line x1="19" y1="4" x2="10" y2="4"/><line x1="14" y1="20" x2="5" y2="20"/><line x1="15" y1="4" x2="9" y2="20"/></>,
    "underline":       <><path d="M6 4v6a6 6 0 0 0 12 0V4"/><line x1="4" y1="20" x2="20" y2="20"/></>,
    "strikethrough":   <><path d="M16 4H9a3 3 0 0 0-2.83 4"/><path d="M14 12a4 4 0 0 1 0 8H6"/><line x1="4" y1="12" x2="20" y2="12"/></>,
    "code-2":          <><path d="m18 16 4-4-4-4"/><path d="m6 8-4 4 4 4"/><path d="m14.5 4-5 16"/></>,
    "quote":           <><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z"/><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z"/></>,
    "link-2":          <><path d="M15 7h3a5 5 0 0 1 5 5 5 5 0 0 1-5 5h-3m-6 0H6a5 5 0 0 1-5-5 5 5 0 0 1 5-5h3"/><line x1="8" y1="12" x2="16" y2="12"/></>,
    "list-ordered":    <><line x1="10" y1="6" x2="21" y2="6"/><line x1="10" y1="12" x2="21" y2="12"/><line x1="10" y1="18" x2="21" y2="18"/><path d="M4 6h1v4"/><path d="M4 10h2"/><path d="M6 18H4c0-1 2-2 2-3s-1-1.5-2-1"/></>,
    "list":            <><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></>,
    "smile":           <><circle cx="12" cy="12" r="10"/><path d="M8 13s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></>,
    "at-sign":         <><circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-3.92 7.94"/></>,
    "sort-desc":       <><path d="M11 11h4M11 15h7M11 19h10"/><path d="M9 7 6 4 3 7"/><path d="M6 4v16"/></>,
    "refresh-cw":      <><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></>,
    "flag":            <><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></>,
    "alert-circle":    <><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>,
    "user":            <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    "hash":            <><line x1="4" y1="9" x2="20" y2="9"/><line x1="4" y1="15" x2="20" y2="15"/><line x1="10" y1="3" x2="8" y2="21"/><line x1="16" y1="3" x2="14" y2="21"/></>,
    "keyboard":        <><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h.01M12 14h.01M16 14h.01M6 14h.01M18 14h.01"/></>,
    "radio":           <><circle cx="12" cy="12" r="2"/><path d="M4.93 4.93a10 10 0 0 0 0 14.14M19.07 4.93a10 10 0 0 1 0 14.14M7.76 7.76a6 6 0 0 0 0 8.49M16.24 7.76a6 6 0 0 1 0 8.49"/></>,
    "globe":           <><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></>,
    "loader":          <><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {icons[name] ?? null}
    </svg>
  );
}

// ─── MARKDOWN UTILS ──────────────────────────────────────────────────────────
/** Wraps the currently selected text in a textarea with open+close markers. */
function wrapSelection(
  ta: HTMLTextAreaElement,
  open: string,
  close: string,
  setter: (v: string) => void,
) {
  const { selectionStart: s, selectionEnd: e, value } = ta;
  const selected = value.slice(s, e) || "texto";
  const newVal = value.slice(0, s) + open + selected + close + value.slice(e);
  setter(newVal);
  requestAnimationFrame(() => {
    ta.focus();
    if (s === e) ta.setSelectionRange(s + open.length, s + open.length + 5);
    else ta.setSelectionRange(s + open.length, e + open.length);
  });
}

/** Toggles a line-prefix on every selected line (e.g. "> " for quote). */
function prefixLines(
  ta: HTMLTextAreaElement,
  prefix: string,
  setter: (v: string) => void,
) {
  const { selectionStart: s, selectionEnd: e, value } = ta;
  const slice = value.slice(s, e) || value.slice(s);
  const toggled = slice.split("\n")
    .map(l => l.startsWith(prefix) ? l.slice(prefix.length) : prefix + l)
    .join("\n");
  const newVal = value.slice(0, s) + toggled + value.slice(e || value.length);
  setter(newVal);
  requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(s, s + toggled.length); });
}

/** Converts a subset of Markdown to safe HTML for display. */
function parseMarkdown(raw: string): string {
  // 1. HTML-escape to prevent XSS
  let t = raw.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  // 2. Bold + Italic combined
  t = t.replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>");
  // 3. Bold **text**
  t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  // 4. Italic *text*
  t = t.replace(/\*([^\s*].*?[^\s*]|\S)\*/g, "<em>$1</em>");
  // 5. Underline __text__
  t = t.replace(/__(.+?)__/g, "<u>$1</u>");
  // 6. Strikethrough ~~text~~
  t = t.replace(/~~(.+?)~~/g, "<s>$1</s>");
  // 7. Inline code `text`
  t = t.replace(/`([^`\n]+?)`/g,
    '<code style="background:var(--surface-inset);padding:1px 5px;border-radius:4px;font-family:ui-monospace,monospace;font-size:.875em;color:var(--text2)">$1</code>');
  // 8. Links [label](url)
  t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:var(--blue);text-decoration:underline">$1</a>');
  // 9. Blockquote &gt; text  (already HTML-escaped)
  t = t.replace(/^&gt; (.+)$/gm,
    '<blockquote style="border-left:3px solid var(--blue);margin:6px 0;padding:6px 14px;background:var(--blue-tint);border-radius:0 8px 8px 0;font-style:italic;color:var(--text2)">$1</blockquote>');
  // 10. Bullet list - item
  t = t.replace(/^[-•] (.+)$/gm,
    '<div style="display:flex;gap:8px;align-items:baseline;margin:2px 0"><span style="color:var(--blue);flex-shrink:0">•</span><span>$1</span></div>');
  // 11. Numbered list 1. item
  t = t.replace(/^\d+\. (.+)$/gm,
    '<div style="display:flex;gap:8px;align-items:baseline;margin:2px 0"><span style="color:var(--blue);flex-shrink:0;font-variant-numeric:tabular-nums;min-width:1.5em">1.</span><span>$1</span></div>');
  // 12. Newlines
  t = t.replace(/\n/g, "<br>");
  return t;
}

// ─── TYPES ────────────────────────────────────────────────────────────────────
type FolderType = "inbox" | "starred" | "sent" | "archived" | "trash";

interface DisplayMessage {
  id: string;
  name: string;        // sender or recipient name
  initials: string;
  avatarColor: string;
  subject: string;
  body: string;
  preview: string;
  time: string;
  createdAt: string;
  unread: boolean;
  starred: boolean;
  archived: boolean;
  deleted: boolean;
  isBroadcast: boolean;
  folder: "inbox" | "sent";
  // raw references
  senderId?: string;
  recipientId?: string;
}

function toDisplayMessage(m: InboxMessage): DisplayMessage {
  return {
    id:          m.id,
    name:        m.sender.name,
    initials:    m.sender.initials,
    avatarColor: m.sender.avatarGradient,
    subject:     m.subject,
    body:        m.body,
    preview:     m.body.slice(0, 100).replace(/\n/g, " "),
    time:        m.time,
    createdAt:   m.createdAt,
    unread:      m.unread,
    starred:     m.starred,
    archived:    m.archived,
    deleted:     m.deleted,
    isBroadcast: m.isBroadcast,
    folder:      "inbox",
    senderId:    m.sender.id,
  };
}

function toDisplaySent(m: SentMessage): DisplayMessage {
  return {
    id:          m.id,
    name:        m.isBroadcast ? "📢 Broadcast — Todos" : (m.recipient?.name ?? "Desconhecido"),
    initials:    m.isBroadcast ? "BC" : (m.recipient?.initials ?? "??"),
    avatarColor: m.isBroadcast ? "linear-gradient(135deg,#ff9500,#ff3b30)" : (m.recipient?.avatarGradient ?? "#666"),
    subject:     m.subject,
    body:        m.body,
    preview:     m.body.slice(0, 100).replace(/\n/g, " "),
    time:        m.time,
    createdAt:   m.createdAt,
    unread:      false,
    starred:     false,
    archived:    false,
    deleted:     false,
    isBroadcast: m.isBroadcast,
    folder:      "sent",
  };
}

// ─── LABEL COLORS ──────────────────────────────────────────────────────────────
export const LABEL_STYLES: Record<string, { bg: string; color: string }> = {
  "importante": { bg: "var(--red-tint)",    color: "var(--red)" },
  "projeto":    { bg: "var(--blue-tint)",   color: "var(--blue)" },
  "financeiro": { bg: "var(--green-tint)",  color: "var(--green)" },
  "urgente":    { bg: "rgba(255,149,0,.14)", color: "var(--orange)" },
};

const btnBase: React.CSSProperties = {
  width: 28, height: 28, borderRadius: 7, border: "none",
  background: "transparent", color: "var(--text3)",
  cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
  transition: "background .12s",
};

// ─── SPINNER ──────────────────────────────────────────────────────────────────
function Spinner({ size = 16 }: { size?: number }) {
  return (
    <span style={{
      width: size, height: size, borderRadius: "50%",
      border: "2px solid rgba(0,113,227,.2)", borderTopColor: "var(--blue)",
      display: "inline-block", animation: "spin .6s linear infinite", flexShrink: 0,
    }} />
  );
}

// ─── USER SEARCH DROPDOWN ─────────────────────────────────────────────────────
function UserSearchDropdown({
  query,
  onSelect,
  onClose,
}: {
  query: string;
  onSelect: (user: { id: string; name: string; initials: string; avatarGradient: string; roleName: string; dept: string }) => void;
  onClose: () => void;
}) {
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const ref = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!query.trim() || query.length < 2) { setResults([]); return; }
    setLoading(true);
    if (ref.current) clearTimeout(ref.current);
    ref.current = setTimeout(async () => {
      const res = await messagesApi.searchUsers(query);
      setResults(Array.isArray(res) ? res : []);
      setLoading(false);
    }, 300);
    return () => { if (ref.current) clearTimeout(ref.current); };
  }, [query]);

  if (!query.trim() || query.length < 2) return null;

  return (
    <div style={{
      position: "absolute", top: "100%", left: 0, right: 0, zIndex: 100,
      background: "var(--glass-bg-heavy)", backdropFilter: "var(--glass-blur)",
      WebkitBackdropFilter: "var(--glass-blur)",
      border: "1px solid var(--glass-border)", borderRadius: 10,
      boxShadow: "0 12px 40px rgba(0,0,0,.18)",
      marginTop: 4, overflow: "hidden",
      maxHeight: 220, overflowY: "auto",
    }}>
      {loading ? (
        <div style={{ padding: "12px 14px", display: "flex", alignItems: "center", gap: 8, color: "var(--text4)", fontSize: 13 }}>
          <Spinner size={14} /> Buscando...
        </div>
      ) : results.length === 0 ? (
        <div style={{ padding: "12px 14px", fontSize: 13, color: "var(--text4)" }}>
          Nenhum usuário encontrado
        </div>
      ) : (
        results.map(u => (
          <div key={u.id} onClick={() => { onSelect(u); onClose(); }} style={{
            display: "flex", alignItems: "center", gap: 10, padding: "9px 14px",
            cursor: "pointer", transition: "background .12s",
          }}
            onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
            onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
          >
            <div style={{
              width: 32, height: 32, borderRadius: "50%", background: u.avatarGradient,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 11, fontWeight: 800, color: "#fff", flexShrink: 0,
            }}>{u.initials}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>{u.name}</div>
              <div style={{ fontSize: 11.5, color: "var(--text4)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {u.dept} · {u.roleName}
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
}

// ─── COMPOSE MODAL ────────────────────────────────────────────────────────────
function ComposeModal({
  open, onClose, replyTo, onSent, canBroadcast,
}: {
  open: boolean;
  onClose: () => void;
  replyTo?: DisplayMessage | null;
  onSent: (msg: DisplayMessage) => void;
  canBroadcast: boolean;
}) {
  type Mode = "direct" | "broadcast";
  const [mode, setMode]         = useState<Mode>("direct");
  const [toQuery, setToQuery]   = useState("");
  const [recipient, setRecipient] = useState<{ id: string; name: string; initials: string; avatarGradient: string } | null>(null);
  const [subject, setSubject]   = useState("");
  const [body, setBody]         = useState("");
  const [minimized, setMinimized] = useState(false);
  const [sending, setSending]   = useState(false);
  const [sent, setSent]         = useState(false);
  const [error, setError]       = useState("");
  const [showDropdown, setShowDropdown] = useState(false);
  const toRef  = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) {
      setMode("direct");
      setError("");
      setSent(false);
      if (replyTo) {
        setRecipient({ id: replyTo.senderId ?? "", name: replyTo.name, initials: replyTo.initials, avatarGradient: replyTo.avatarColor });
        setToQuery(replyTo.name);
        setSubject(`Re: ${replyTo.subject}`);
      } else {
        setRecipient(null);
        setToQuery("");
        setSubject("");
      }
      setBody("");
    }
  }, [open, replyTo]);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [open, onClose]);

  if (!open) return null;

  const isBroadcast = mode === "broadcast";
  const canSend     = isBroadcast
    ? subject.trim() && body.trim()
    : !!(recipient && subject.trim() && body.trim());

  const handleSend = async () => {
    if (!canSend || sending) return;
    setSending(true);
    setError("");
    try {
      if (isBroadcast) {
        const raw = await messagesApi.broadcast({ subject: subject.trim(), body });
        const display: DisplayMessage = {
          id:          raw.id,
          name:        "📢 Broadcast — Todos",
          initials:    "BC",
          avatarColor: "linear-gradient(135deg,#ff9500,#ff3b30)",
          subject:     raw.subject,
          body:        raw.body,
          preview:     raw.body.slice(0, 100),
          time:        "Agora",
          createdAt:   new Date().toISOString(),
          unread:      false, starred: false, archived: false, deleted: false,
          isBroadcast: true,
          folder:      "sent",
        };
        onSent(display);
      } else {
        const raw = await messagesApi.send({ recipientId: recipient!.id, subject: subject.trim(), body });
        const display: DisplayMessage = {
          id:          raw.id,
          name:        recipient!.name,
          initials:    recipient!.initials,
          avatarColor: recipient!.avatarGradient,
          subject:     raw.subject,
          body:        raw.body,
          preview:     raw.body.slice(0, 100),
          time:        "Agora",
          createdAt:   new Date().toISOString(),
          unread:      false, starred: false, archived: false, deleted: false,
          isBroadcast: false,
          folder:      "sent",
        };
        onSent(display);
      }
      setSent(true);
      setTimeout(() => { setSent(false); onClose(); }, 1200);
    } catch (e: any) {
      setError(e?.message ?? "Erro ao enviar mensagem");
    } finally {
      setSending(false);
    }
  };

  if (minimized) {
    return (
      <div onClick={() => setMinimized(false)} style={{
        position: "fixed", bottom: 20, right: 24, zIndex: 500,
        background: "var(--glass-bg-heavy)", backdropFilter: "var(--glass-blur)",
        WebkitBackdropFilter: "var(--glass-blur)",
        border: "1px solid var(--glass-border)", borderRadius: 12,
        padding: "10px 18px", cursor: "pointer", boxShadow: "0 8px 32px rgba(0,0,0,.18)",
        display: "flex", alignItems: "center", gap: 10,
        animation: "fadeUp .2s var(--ease-spring)",
      }}>
        <Icon name="edit" size={14} sw={1.5} />
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text)" }}>
          {subject || "Nova mensagem"}
        </span>
        <span style={{ fontSize: 11, color: "var(--text4)" }}>— Minimizado</span>
      </div>
    );
  }

  return (
    <div style={{
      position: "fixed", bottom: 20, right: 24, zIndex: 500,
      width: 580, maxWidth: "calc(100vw - 48px)",
      background: "var(--glass-bg-heavy)", backdropFilter: "var(--glass-blur)",
      WebkitBackdropFilter: "var(--glass-blur)",
      border: "1px solid var(--glass-border)", borderRadius: 16,
      boxShadow: "0 24px 80px rgba(0,0,0,.2), inset 0 1px 0 rgba(255,255,255,.5)",
      display: "flex", flexDirection: "column",
      animation: "composeIn .25s var(--ease-spring) both",
    }}>
      {/* Header */}
      <div style={{
        display: "flex", alignItems: "center", gap: 10, padding: "12px 16px",
        borderBottom: "1px solid var(--divider-subtle)",
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, flex: 1 }}>
          <Icon name={isBroadcast ? "radio" : replyTo?.subject.startsWith("Fwd:") ? "forward" : replyTo ? "reply" : "edit"} size={13} sw={1.5} />
          <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text)", letterSpacing: "-0.02em" }}>
            {replyTo
              ? replyTo.subject.startsWith("Fwd:") ? "Encaminhar mensagem" : "Responder mensagem"
              : isBroadcast ? "Broadcast — Todos" : "Nova mensagem"}
          </span>
        </div>

        {/* Mode toggle — only for non-reply and canBroadcast */}
        {!replyTo && canBroadcast && (
          <div style={{
            display: "flex", borderRadius: 8, overflow: "hidden",
            border: "1px solid var(--glass-border)", background: "var(--surface-inset)",
          }}>
            {(["direct", "broadcast"] as Mode[]).map(m => (
              <button key={m} onClick={() => setMode(m)} style={{
                padding: "4px 10px", border: "none", cursor: "pointer",
                fontSize: 11.5, fontWeight: 700, fontFamily: "var(--font)",
                background: mode === m ? (m === "broadcast" ? "var(--orange)" : "var(--blue)") : "transparent",
                color: mode === m ? "#fff" : "var(--text4)",
                transition: "all .15s",
              }}>
                {m === "direct" ? "Direto" : "📢 Broadcast"}
              </button>
            ))}
          </div>
        )}

        <button onClick={() => setMinimized(true)} style={btnBase}><Icon name="minimize-2" size={12} sw={2} /></button>
        <button onClick={onClose} style={btnBase}><Icon name="x" size={12} sw={2} /></button>
      </div>

      {/* Broadcast banner */}
      {isBroadcast && (
        <div style={{
          display: "flex", alignItems: "center", gap: 8, padding: "8px 16px",
          background: "var(--orange-tint)", borderBottom: "1px solid rgba(255,149,0,.2)",
        }}>
          <Icon name="globe" size={12} sw={2} />
          <span style={{ fontSize: 12, color: "var(--orange)", fontWeight: 600 }}>
            Esta mensagem será enviada para todos os usuários ativos
          </span>
        </div>
      )}

      {/* Fields */}
      <div style={{ display: "flex", flexDirection: "column", gap: 0 }}>
        {/* To field — only for direct messages */}
        {!isBroadcast && (
          <div style={{
            display: "flex", alignItems: "center", gap: 8, padding: "8px 16px",
            borderBottom: "1px solid var(--divider-subtle)", position: "relative",
          }}>
            <span style={{ fontSize: 12, color: "var(--text4)", fontWeight: 600, width: 44, flexShrink: 0 }}>Para</span>

            {recipient ? (
              <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 7 }}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 6, padding: "3px 8px 3px 5px",
                  background: "var(--blue-tint)", borderRadius: 20, border: "1px solid var(--blue-glow)",
                }}>
                  <div style={{
                    width: 20, height: 20, borderRadius: "50%", background: recipient.avatarGradient,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    fontSize: 9, fontWeight: 800, color: "#fff",
                  }}>{recipient.initials}</div>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--blue)" }}>{recipient.name}</span>
                  <button onClick={() => { setRecipient(null); setToQuery(""); toRef.current?.focus(); }}
                    style={{ ...btnBase, width: 16, height: 16, borderRadius: 4, color: "var(--blue)" }}>
                    <Icon name="x" size={10} sw={2.5} />
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ flex: 1, position: "relative" }}>
                <input
                  ref={toRef}
                  type="text" value={toQuery}
                  onChange={e => { setToQuery(e.target.value); setShowDropdown(true); }}
                  onFocus={() => setShowDropdown(true)}
                  onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
                  placeholder="Buscar por nome..."
                  style={{
                    width: "100%", border: "none", background: "transparent", outline: "none",
                    fontSize: 13.5, color: "var(--text)", fontFamily: "var(--font)",
                  }}
                />
                {showDropdown && (
                  <UserSearchDropdown
                    query={toQuery}
                    onSelect={u => { setRecipient(u); setToQuery(u.name); setShowDropdown(false); }}
                    onClose={() => setShowDropdown(false)}
                  />
                )}
              </div>
            )}
          </div>
        )}

        {/* Subject */}
        <div style={{
          display: "flex", alignItems: "center", gap: 8, padding: "8px 16px",
          borderBottom: "1px solid var(--divider-subtle)",
        }}>
          <span style={{ fontSize: 12, color: "var(--text4)", fontWeight: 600, width: 44, flexShrink: 0 }}>Assunto</span>
          <input
            type="text" value={subject} onChange={e => setSubject(e.target.value)}
            style={{ flex: 1, border: "none", background: "transparent", outline: "none", fontSize: 13.5, color: "var(--text)", fontFamily: "var(--font)" }}
          />
        </div>
      </div>

      {/* Formatting Toolbar */}
      <div style={{ display: "flex", gap: 1, padding: "5px 10px", borderBottom: "1px solid var(--divider-subtle)", alignItems: "center", flexWrap: "wrap" }}>
        {([
          { icon: "bold",          title: "Negrito (Ctrl+B)",     open: "**", close: "**" },
          { icon: "italic",        title: "Itálico (Ctrl+I)",     open: "*",  close: "*"  },
          { icon: "underline",     title: "Sublinhado (Ctrl+U)",  open: "__", close: "__" },
          { icon: "strikethrough", title: "Tachado",              open: "~~", close: "~~" },
          { icon: "code-2",        title: "Código inline",        open: "`",  close: "`"  },
          { sep: true },
          { icon: "quote",         title: "Citação",              prefix: "> " },
          { icon: "list",          title: "Lista com marcadores", prefix: "- " },
          { icon: "list-ordered",  title: "Lista numerada",       prefix: "1. " },
          { sep: true },
          { icon: "link-2",        title: "Link [texto](url)",    open: "[", close: "](url)" },
        ] as any[]).map((t: any, i: number) => {
          if (t.sep) return (
            <div key={i} style={{ width: 1, height: 16, background: "var(--divider-subtle)", margin: "0 3px", flexShrink: 0 }} />
          );
          const run = () => {
            const ta = bodyRef.current;
            if (!ta) return;
            if (t.prefix) prefixLines(ta, t.prefix, setBody);
            else wrapSelection(ta, t.open, t.close, setBody);
          };
          return (
            <button key={i} title={t.title} onClick={run} style={{
              width: 28, height: 26, borderRadius: 6, border: "none",
              background: "transparent", color: "var(--text4)",
              cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
              transition: "background .1s, color .1s", flexShrink: 0,
            }}
              onMouseEnter={e => { e.currentTarget.style.background = "var(--hover-tint)"; e.currentTarget.style.color = "var(--text)"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text4)"; }}
            >
              <Icon name={t.icon} size={13} sw={1.8} />
            </button>
          );
        })}
        <div style={{ flex: 1 }} />
        <span style={{ fontSize: 10, color: "var(--text4)", letterSpacing: "0.04em", userSelect: "none" }}>MARKDOWN</span>
      </div>

      {/* Body */}
      <textarea
        ref={bodyRef}
        value={body} onChange={e => setBody(e.target.value)}
        onKeyDown={e => {
          if (!e.ctrlKey && !e.metaKey) return;
          const ta = e.currentTarget;
          if (e.key === "b") { e.preventDefault(); wrapSelection(ta, "**", "**", setBody); }
          if (e.key === "i") { e.preventDefault(); wrapSelection(ta, "*",  "*",  setBody); }
          if (e.key === "u") { e.preventDefault(); wrapSelection(ta, "__", "__", setBody); }
        }}
        placeholder={
          isBroadcast
            ? "Escreva a mensagem para toda a empresa..."
            : replyTo?.subject.startsWith("Fwd:")
              ? `Adicione uma nota antes de encaminhar (opcional)...`
              : replyTo ? `Respondendo a ${replyTo.name}...` : "Escreva sua mensagem aqui..."
        }
        style={{
          flex: 1, minHeight: 220, maxHeight: 400, resize: "vertical",
          padding: "16px 18px", border: "none", background: "transparent",
          fontSize: 14, color: "var(--text)", fontFamily: "var(--font)", outline: "none",
          lineHeight: 1.7,
        }}
      />

      {/* Error */}
      {error && (
        <div style={{ padding: "6px 16px", display: "flex", alignItems: "center", gap: 6, color: "var(--red)", fontSize: 12.5 }}>
          <Icon name="alert-circle" size={13} sw={2} />{error}
        </div>
      )}

      {/* Footer */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", borderTop: "1px solid var(--divider-subtle)" }}>
        <button
          onClick={handleSend}
          disabled={sending || sent || !canSend}
          style={{
            display: "flex", alignItems: "center", gap: 7,
            padding: "9px 22px", borderRadius: 10, border: "none",
            background: sent ? "var(--green)" : isBroadcast ? "var(--orange)" : "var(--blue)",
            color: "#fff", fontSize: 13.5, fontWeight: 700, cursor: "pointer",
            opacity: !canSend ? 0.5 : 1,
            transition: "all .2s var(--ease-spring)",
            boxShadow: isBroadcast ? "0 2px 12px rgba(255,149,0,.35)" : "0 2px 12px rgba(0,113,227,.35)",
          }}
        >
          {sent     ? <><Icon name="check" size={14} sw={2.5} />Enviado!</> :
           sending  ? <><Spinner size={12} />Enviando…</> :
           isBroadcast ? <><Icon name="radio" size={14} sw={2} />Broadcast</> :
           <><Icon name="send" size={14} sw={2} />Enviar</>}
        </button>
        <div style={{ flex: 1 }} />
        {body.length > 0 && (
          <span style={{
            fontSize: 11.5, color: body.length > 2000 ? "var(--orange)" : "var(--text4)",
            fontVariantNumeric: "tabular-nums",
          }}>{body.length} chars</span>
        )}
        <button style={{ ...btnBase, width: 32, height: 32, borderRadius: 8, color: "var(--red)" }} onClick={onClose} title="Descartar"
          onMouseEnter={e => (e.currentTarget.style.background = "var(--red-tint)")}
          onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
        >
          <Icon name="trash-2" size={14} sw={1.5} />
        </button>
      </div>
    </div>
  );
}

// ─── MESSAGE DETAIL ───────────────────────────────────────────────────────────
function MessageDetail({
  msg, onBack, onReply: _onReply, onForward, onStar, onArchive, onDelete, onMarkUnread, isMobile,
}: {
  msg: DisplayMessage; onBack: () => void; onReply: () => void; onForward: () => void;
  onStar: (id: string) => void; onArchive: (id: string) => void;
  onDelete: (id: string) => void; onMarkUnread: (id: string) => void; isMobile: boolean;
}) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [sentReply, setSentReply] = useState(false);
  const replyBodyRef = useRef<HTMLTextAreaElement>(null);

  const handleInlineReply = async () => {
    if (!replyText.trim() || !msg.senderId) return;
    setSendingReply(true);
    try {
      await messagesApi.send({ recipientId: msg.senderId, subject: `Re: ${msg.subject}`, body: replyText });
      setSentReply(true);
      setTimeout(() => {
        setReplyOpen(false);
        setReplyText("");
        setSentReply(false);
      }, 1400);
    } catch { /* silent */ } finally {
      setSendingReply(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
      {/* Toolbar */}
      <div style={{
        display: "flex", alignItems: "center", gap: 6, padding: "14px 22px",
        borderBottom: "1px solid var(--divider-subtle)", flexShrink: 0,
      }}>
        {isMobile && <button onClick={onBack} style={btnBase}><Icon name="chevron-left" size={16} /></button>}
        <div style={{ flex: 1 }} />
        {[
          { icon: msg.starred ? "star-fill" : "star", action: () => onStar(msg.id), title: "Favoritar", active: msg.starred, activeColor: "#f5a623" },
          { icon: "archive",  action: () => onArchive(msg.id), title: "Arquivar" },
          { icon: "trash-2",  action: () => onDelete(msg.id),  title: "Excluir" },
          ...(msg.folder === "inbox" && !msg.isBroadcast ? [
            { icon: "mail",    action: () => onMarkUnread(msg.id), title: "Marcar como não lida" },
            { icon: "reply",   action: () => setReplyOpen(v => !v), title: "Responder", active: replyOpen, activeColor: "var(--blue)" },
            { icon: "forward", action: onForward,                   title: "Encaminhar" },
          ] : []),
        ].map((btn: any, i) => (
          <button key={i} title={btn.title} onClick={btn.action} style={{
            ...btnBase, width: 34, height: 34, borderRadius: 9,
            color: btn.active ? btn.activeColor : "var(--text3)",
            background: btn.active ? (btn.activeColor === "var(--blue)" ? "var(--blue-tint)" : "rgba(245,166,35,.12)") : "transparent",
          }}
            onMouseEnter={e => (e.currentTarget.style.background = btn.active ? (btn.activeColor === "var(--blue)" ? "var(--blue-tint)" : "rgba(245,166,35,.12)") : "var(--hover-tint)")}
            onMouseLeave={e => (e.currentTarget.style.background = btn.active ? (btn.activeColor === "var(--blue)" ? "var(--blue-tint)" : "rgba(245,166,35,.12)") : "transparent")}
          >
            <Icon name={btn.icon} size={15} sw={1.6} />
          </button>
        ))}
      </div>

      {/* Body */}
      <div style={{ flex: 1, overflowY: "auto", padding: "24px 28px" }}>
        {/* Broadcast badge */}
        {msg.isBroadcast && (
          <div style={{
            display: "flex", alignItems: "center", gap: 8, padding: "10px 16px", borderRadius: 12,
            background: "var(--orange-tint)", border: "1px solid rgba(255,149,0,.25)", marginBottom: 20,
          }}>
            <Icon name="radio" size={14} sw={2} />
            <span style={{ fontSize: 13, fontWeight: 700, color: "var(--orange)" }}>
              Mensagem broadcast — enviada para toda a empresa
            </span>
          </div>
        )}

        {/* Subject */}
        <h2 style={{
          fontSize: 22, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.04em",
          lineHeight: 1.2, marginBottom: 18,
        }}>{msg.subject}</h2>

        {/* Message card */}
        <div style={{
          background: "var(--glass-bg)", backdropFilter: "var(--glass-blur-light)",
          WebkitBackdropFilter: "var(--glass-blur-light)",
          border: "1px solid var(--glass-border)", borderRadius: 16, overflow: "hidden",
          boxShadow: "var(--glass-shadow-card)", marginBottom: 20,
        }}>
          {/* Sender info */}
          <div style={{
            display: "flex", alignItems: "center", gap: 14, padding: "16px 20px",
            borderBottom: "1px solid var(--divider-subtle)",
          }}>
            <div style={{
              width: 46, height: 46, borderRadius: "50%", flexShrink: 0,
              background: msg.avatarColor,
              display: "flex", alignItems: "center", justifyContent: "center",
              fontSize: 15, fontWeight: 800, color: "#fff",
              boxShadow: "inset 0 1px 0 rgba(255,255,255,.25), 0 2px 10px rgba(0,0,0,.12)",
            }}>{msg.initials}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text)", letterSpacing: "-0.02em" }}>
                {msg.folder === "inbox" ? msg.name : `Para: ${msg.name}`}
              </div>
              <div style={{ fontSize: 12.5, color: "var(--text4)", marginTop: 3 }}>{msg.time}</div>
            </div>
            {msg.unread && (
              <span style={{
                fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 5,
                background: "var(--blue-tint)", color: "var(--blue)",
                textTransform: "uppercase", letterSpacing: "0.04em",
              }}>Nova</span>
            )}
          </div>

          {/* Body */}
          <div style={{ padding: "20px 22px" }}>
            <div
              style={{ fontSize: 15, color: "var(--text2)", lineHeight: 1.8, margin: 0 }}
              dangerouslySetInnerHTML={{ __html: parseMarkdown(msg.body) }}
            />
          </div>
        </div>

        {/* Inline reply */}
        {replyOpen && (
          <div style={{
            background: "var(--glass-bg)", backdropFilter: "var(--glass-blur-light)",
            WebkitBackdropFilter: "var(--glass-blur-light)",
            border: "1.5px solid var(--blue)", borderRadius: 16, overflow: "hidden",
            boxShadow: "0 0 0 3px var(--blue-glow)",
            animation: "fadeUp .2s var(--ease-spring) both",
          }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", borderBottom: "1px solid var(--divider-subtle)" }}>
              <Icon name="reply" size={13} sw={2} />
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--blue)" }}>Respondendo a {msg.name}</span>
              <div style={{ flex: 1 }} />
              <button style={btnBase} onClick={() => setReplyOpen(false)}><Icon name="x" size={12} sw={2} /></button>
            </div>
            {/* Inline reply mini toolbar */}
            <div style={{ display: "flex", gap: 1, padding: "4px 10px", borderBottom: "1px solid var(--divider-subtle)", alignItems: "center" }}>
              {([
                { icon: "bold",    title: "Negrito",  open: "**", close: "**" },
                { icon: "italic",  title: "Itálico",  open: "*",  close: "*"  },
                { icon: "code-2",  title: "Código",   open: "`",  close: "`"  },
                { icon: "quote",   title: "Citação",  prefix: "> " },
              ] as any[]).map((t: any, i: number) => (
                <button key={i} title={t.title} onClick={() => {
                  const ta = replyBodyRef.current;
                  if (!ta) return;
                  if (t.prefix) prefixLines(ta, t.prefix, setReplyText);
                  else wrapSelection(ta, t.open, t.close, setReplyText);
                }} style={{
                  width: 26, height: 24, borderRadius: 5, border: "none",
                  background: "transparent", color: "var(--text4)",
                  cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
                }}
                  onMouseEnter={e => { e.currentTarget.style.background = "var(--hover-tint)"; e.currentTarget.style.color = "var(--text)"; }}
                  onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.color = "var(--text4)"; }}
                >
                  <Icon name={t.icon} size={12} sw={1.8} />
                </button>
              ))}
            </div>
            <textarea
              ref={replyBodyRef}
              value={replyText} onChange={e => setReplyText(e.target.value)}
              onKeyDown={e => {
                if (!e.ctrlKey && !e.metaKey) return;
                const ta = e.currentTarget;
                if (e.key === "b") { e.preventDefault(); wrapSelection(ta, "**", "**", setReplyText); }
                if (e.key === "i") { e.preventDefault(); wrapSelection(ta, "*",  "*",  setReplyText); }
              }}
              placeholder={`Escreva sua resposta para ${msg.name}...`} autoFocus
              style={{
                width: "100%", minHeight: 120, padding: "14px 16px", border: "none",
                background: "transparent", resize: "none",
                fontSize: 14, color: "var(--text)", fontFamily: "var(--font)",
                outline: "none", lineHeight: 1.7, boxSizing: "border-box",
              }}
            />
            <div style={{ display: "flex", gap: 8, padding: "10px 16px", borderTop: "1px solid var(--divider-subtle)", alignItems: "center" }}>
              <button disabled={!replyText.trim() || sendingReply || sentReply} onClick={handleInlineReply} style={{
                display: "flex", alignItems: "center", gap: 7, padding: "9px 20px", borderRadius: 9, border: "none",
                background: sentReply ? "var(--green)" : replyText.trim() ? "var(--blue)" : "var(--surface-inset)",
                color: replyText.trim() || sentReply ? "#fff" : "var(--text4)",
                fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: "var(--font)", transition: "all .15s",
              }}>
                {sentReply ? <><Icon name="check" size={13} sw={2.5} />Enviado!</> :
                 sendingReply ? <><Spinner size={13} />Enviando…</> :
                 <><Icon name="send" size={13} sw={2} />Enviar resposta</>}
              </button>
              <span style={{ fontSize: 12, color: "var(--text4)" }}>{replyText.length > 0 && `${replyText.length} chars`}</span>
              <div style={{ flex: 1 }} />
              <button style={{ ...btnBase, fontSize: 12.5, color: "var(--text4)", width: "auto", paddingInline: 10 }} onClick={() => { setReplyOpen(false); setReplyText(""); }}>Cancelar</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── MESSAGE ROW ──────────────────────────────────────────────────────────────
function MessageRow({
  msg, selected, onClick, onStar, onArchive,
}: {
  msg: DisplayMessage; selected: boolean; onClick: () => void;
  onStar: (id: string) => void; onArchive: (id: string) => void;
}) {
  const [hovered, setHovered] = useState(false);

  return (
    <div
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex", alignItems: "flex-start", gap: 14, padding: "18px 18px",
        cursor: "pointer", position: "relative",
        background: selected ? "var(--blue-tint)" : hovered ? "var(--hover-tint)" : "transparent",
        borderLeft: selected ? "3px solid var(--blue)" : "3px solid transparent",
        transition: "background .12s, border-color .12s",
      }}
    >
      {/* Unread dot */}
      <div style={{
        width: 8, height: 8, borderRadius: "50%", flexShrink: 0, marginTop: 8,
        background: msg.unread ? "var(--blue)" : "transparent",
        boxShadow: msg.unread ? "0 0 8px var(--blue-glow)" : "none",
        transition: "all .2s",
      }} />

      {/* Avatar */}
      <div style={{
        width: 44, height: 44, borderRadius: "50%", flexShrink: 0,
        background: msg.avatarColor, display: "flex", alignItems: "center",
        justifyContent: "center", fontSize: 14, fontWeight: 800, color: "#fff",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,.25), 0 2px 8px rgba(0,0,0,.12)",
        opacity: !msg.unread ? 0.82 : 1,
        transition: "opacity .2s, transform .15s",
        transform: hovered ? "scale(1.06)" : "scale(1)",
      }}>{msg.initials}</div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {/* Row 1: name + badges + time */}
        <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 5 }}>
          <span style={{
            fontSize: 14, fontWeight: msg.unread ? 700 : 500,
            color: msg.unread ? "var(--text)" : "var(--text2)", letterSpacing: "-0.02em",
            overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", flex: 1,
          }}>{msg.name}</span>
          {msg.isBroadcast && (
            <span style={{ fontSize: 9.5, fontWeight: 700, padding: "2px 6px", borderRadius: 5,
              background: "var(--orange-tint)", color: "var(--orange)", flexShrink: 0, letterSpacing: "0.03em" }}>BROADCAST</span>
          )}
          {msg.starred && !hovered && (
            <span style={{ color: "#f5a623", flexShrink: 0 }}><Icon name="star-fill" size={11} /></span>
          )}
          <span style={{ fontSize: 11.5, color: "var(--text4)", flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>{msg.time}</span>
        </div>
        {/* Row 2: subject */}
        <div style={{
          fontSize: 13, fontWeight: msg.unread ? 600 : 400,
          color: msg.unread ? "var(--text2)" : "var(--text3)",
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", marginBottom: 5,
          letterSpacing: "-0.01em",
        }}>{msg.subject}</div>
        {/* Row 3: preview (2 lines) */}
        <div style={{
          fontSize: 12.5, color: "var(--text4)", lineHeight: 1.5,
          overflow: "hidden",
          display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical",
        }}>{msg.preview}</div>
      </div>

      {/* Hover actions */}
      {hovered && (
        <div style={{
          display: "flex", gap: 3, position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)",
          background: "var(--glass-bg-heavy)", backdropFilter: "blur(20px)",
          borderRadius: 9, padding: "4px", border: "1px solid var(--glass-border)",
          boxShadow: "0 4px 16px rgba(0,0,0,.12)",
          animation: "fadeIn .1s ease both",
        }}>
          <button onClick={e => { e.stopPropagation(); onStar(msg.id); }} title="Favoritar" style={{
            ...btnBase, width: 28, height: 28, color: msg.starred ? "#f5a623" : "var(--text4)",
          }}
            onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
            onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
          >
            <Icon name={msg.starred ? "star-fill" : "star"} size={13} sw={1.5} />
          </button>
          <button onClick={e => { e.stopPropagation(); onArchive(msg.id); }} title="Arquivar" style={{ ...btnBase, width: 28, height: 28 }}
            onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
            onMouseLeave={e => (e.currentTarget.style.background = "transparent")}
          >
            <Icon name="archive" size={13} sw={1.5} />
          </button>
        </div>
      )}
    </div>
  );
}

// ─── FOLDER ITEM ──────────────────────────────────────────────────────────────
function FolderItem({ icon, label, count, active, onClick }: {
  icon: string; label: string; count?: number; active: boolean; onClick: () => void;
}) {
  return (
    <div onClick={onClick} style={{
      display: "flex", alignItems: "center", gap: 10, padding: "9px 13px",
      borderRadius: 9, cursor: "pointer",
      background: active ? "var(--blue-tint)" : "transparent",
      color: active ? "var(--blue)" : "var(--text3)",
      fontWeight: active ? 700 : 500, fontSize: 13.5, transition: "all .15s",
    }}
      onMouseEnter={e => { if (!active) e.currentTarget.style.background = "var(--hover-tint)"; }}
      onMouseLeave={e => { if (!active) e.currentTarget.style.background = "transparent"; }}
    >
      <Icon name={icon} size={15} sw={active ? 2 : 1.5} />
      <span style={{ flex: 1 }}>{label}</span>
      {count != null && count > 0 && (
        <span style={{
          fontSize: 11.5, fontWeight: 700, padding: "2px 8px", borderRadius: 10,
          background: active ? "var(--blue)" : "var(--surface-inset)",
          color: active ? "#fff" : "var(--text4)",
          minWidth: 22, textAlign: "center",
        }}>{count}</span>
      )}
    </div>
  );
}

// ─── MAIN PAGE ────────────────────────────────────────────────────────────────
export function PageInbox({
  team: _team = [],
  currentUserRoleName = "employee",
  currentUserId: _currentUserId = "",
}: {
  // Legacy props kept for compatibility — no longer used for messages data
  messages?: any[];
  team?: TeamMember[];
  currentUserRoleName?: string;
  currentUserId?: string;
}) {
  const [inboxMessages, setInboxMessages]   = useState<DisplayMessage[]>([]);
  const [sentMessages, setSentMessages]     = useState<DisplayMessage[]>([]);
  const [loading, setLoading]               = useState(true);
  const [folder, setFolder]                 = useState<FolderType>("inbox");
  const [selected, setSelected]             = useState<DisplayMessage | null>(null);
  const [search, setSearch]                 = useState("");
  const [sort, setSort]                     = useState<"recent" | "unread" | "name">("recent");
  const [composeOpen, setComposeOpen]       = useState(false);
  const [replyTarget, setReplyTarget]       = useState<DisplayMessage | null>(null);
  const [isMobile, setIsMobile]             = useState(false);
  const [showShortcuts, setShowShortcuts]   = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);

  // owner/admin can broadcast
  const canBroadcast = ["owner", "admin"].includes(currentUserRoleName);

  // ── Load messages from API ─────────────────────────────────────────────────
  const loadMessages = useCallback(async () => {
    setLoading(true);
    try {
      const [inbox, sent] = await Promise.all([
        messagesApi.getInbox().catch(() => [] as InboxMessage[]),
        messagesApi.getSent().catch(() => [] as SentMessage[]),
      ]);
      setInboxMessages((inbox ?? []).map(toDisplayMessage));
      setSentMessages((sent ?? []).map(toDisplaySent));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  // ── Responsive ────────────────────────────────────────────────────────────
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // ── Keyboard shortcuts ────────────────────────────────────────────────────
  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === "c") { setComposeOpen(true); }
      if (e.key === "/") { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === "?" && e.shiftKey) { setShowShortcuts(v => !v); }
      if (e.key === "Escape") { setSelected(null); setShowShortcuts(false); }
      if (e.key === "r" && selected) { setReplyTarget(selected); setComposeOpen(true); }
      if (e.key === "s" && selected) { handleStar(selected.id); }
      if (e.key === "e" && selected) { handleArchive(selected.id); }
    };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [selected]);

  // ── Actions ──────────────────────────────────────────────────────────────
  const allMessages = folder === "sent" ? sentMessages : inboxMessages;

  const handleStar = async (id: string) => {
    setInboxMessages(p => p.map(m => m.id === id ? { ...m, starred: !m.starred } : m));
    try { await messagesApi.toggleStar(id); } catch { /* rollback if needed */ }
  };

  const handleArchive = async (id: string) => {
    setInboxMessages(p => p.map(m => m.id === id ? { ...m, archived: true } : m));
    if (selected?.id === id) setSelected(null);
    try { await messagesApi.archive(id); } catch { /* rollback */ }
  };

  const handleDelete = async (id: string) => {
    setInboxMessages(p => p.map(m => m.id === id ? { ...m, deleted: true } : m));
    setSentMessages(p => p.map(m => m.id === id ? { ...m, deleted: true } : m));
    if (selected?.id === id) setSelected(null);
    try { await messagesApi.delete(id); } catch { /* rollback */ }
  };

  const handleMarkUnread = async (id: string) => {
    setInboxMessages(p => p.map(m => m.id === id ? { ...m, unread: true } : m));
    setSelected(null);
    try { await messagesApi.markUnread(id); } catch { /* rollback */ }
  };

  const handleForward = (msg: DisplayMessage) => {
    // Pré-preenche o compose como encaminhamento
    setReplyTarget({
      ...msg,
      // Sobrescreve subject com Fwd: e limpa o senderId para não detectar como reply
      subject: `Fwd: ${msg.subject}`,
      senderId: undefined,
    });
    setComposeOpen(true);
  };

  const handleSelect = async (msg: DisplayMessage) => {
    setSelected(msg);
    if (msg.unread) {
      setInboxMessages(p => p.map(m => m.id === msg.id ? { ...m, unread: false } : m));
      try { await messagesApi.markRead(msg.id); } catch { /* silent */ }
    }
  };

  const markAllRead = async () => {
    setInboxMessages(p => p.map(m => ({ ...m, unread: false })));
    try { await messagesApi.markAllRead(); } catch {
      // fallback: mark individually
      const unreadIds = inboxMessages.filter(m => m.unread).map(m => m.id);
      await Promise.allSettled(unreadIds.map(id => messagesApi.markRead(id)));
    }
  };

  const handleSent = (msg: DisplayMessage) => {
    setSentMessages(p => [msg, ...p]);
    setComposeOpen(false);
    setReplyTarget(null);
  };

  // ── Filter ────────────────────────────────────────────────────────────────
  const folderFilter = (m: DisplayMessage): boolean => {
    if (m.deleted)  return folder === "trash";
    if (m.archived) return folder === "archived";
    if (folder === "starred") return !!m.starred;
    if (folder === "sent")    return m.folder === "sent";
    if (folder === "inbox")   return m.folder === "inbox";
    return true;
  };

  const filtered = allMessages
    .filter(folderFilter)
    .filter(m => {
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return m.name.toLowerCase().includes(q) ||
        m.subject.toLowerCase().includes(q) ||
        m.preview.toLowerCase().includes(q);
    })
    .sort((a, b) => {
      if (sort === "unread") return (b.unread ? 1 : 0) - (a.unread ? 1 : 0);
      if (sort === "name")   return a.name.localeCompare(b.name);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

  const unreadCount  = inboxMessages.filter(m => m.unread && !m.archived && !m.deleted).length;
  const starredCount = inboxMessages.filter(m => m.starred && !m.deleted).length;
  const sentCount    = sentMessages.filter(m => !m.deleted).length;
  const showList     = !isMobile || !selected;

  return (
    <>
      {/* Shortcuts modal */}
      {showShortcuts && (
        <div onClick={() => setShowShortcuts(false)} style={{
          position: "fixed", inset: 0, zIndex: 1000,
          background: "rgba(0,0,0,.5)", backdropFilter: "blur(8px)",
          display: "flex", alignItems: "center", justifyContent: "center",
          animation: "fadeIn .15s ease",
        }}>
          <div onClick={e => e.stopPropagation()} style={{
            background: "var(--glass-bg-heavy)", backdropFilter: "var(--glass-blur)",
            WebkitBackdropFilter: "var(--glass-blur)",
            border: "1px solid var(--glass-border)", borderRadius: 18,
            padding: "24px", width: 380, boxShadow: "0 24px 80px rgba(0,0,0,.3)",
          }}>
            <div style={{ fontSize: 16, fontWeight: 800, letterSpacing: "-0.03em", marginBottom: 16, display: "flex", alignItems: "center", gap: 8 }}>
              <Icon name="keyboard" size={16} sw={1.5} />Atalhos do teclado
            </div>
            {[
              ["C", "Compor nova mensagem"],
              ["/", "Focar na busca"],
              ["R", "Responder mensagem selecionada"],
              ["S", "Favoritar/desfavoritar"],
              ["E", "Arquivar mensagem"],
              ["?", "Mostrar atalhos"],
              ["Esc", "Fechar / desselecionar"],
            ].map(([key, desc]) => (
              <div key={key} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "7px 0", borderBottom: "1px solid var(--divider-subtle)" }}>
                <span style={{ fontSize: 13, color: "var(--text2)" }}>{desc}</span>
                <kbd style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 6, background: "var(--surface-inset)", color: "var(--text2)", border: "1px solid var(--glass-border)", fontFamily: "ui-monospace, monospace" }}>{key}</kbd>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Compose */}
      <ComposeModal
        open={composeOpen}
        onClose={() => { setComposeOpen(false); setReplyTarget(null); }}
        replyTo={replyTarget}
        onSent={handleSent}
        canBroadcast={canBroadcast}
      />

      <style>{`
        @keyframes composeIn { from { transform: translateY(20px) scale(.97); opacity: 0; } to { transform: translateY(0) scale(1); opacity: 1; } }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; } to { opacity: 1; } }
      `}</style>

      <div style={{ display: "flex", flexDirection: "column", height: "100%", gap: 0 }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "-0.04em", color: "var(--text)" }}>Inbox</span>
              {unreadCount > 0 && (
                <span style={{
                  fontSize: 12, fontWeight: 700, padding: "2px 9px", borderRadius: 20,
                  background: "var(--blue)", color: "#fff", boxShadow: "0 2px 8px var(--blue-glow)",
                }}>{unreadCount} novas</span>
              )}
            </div>
            <div style={{ fontSize: 12.5, color: "var(--text4)", marginTop: 2 }}>
              {loading ? "Carregando..." : `${inboxMessages.filter(m => !m.archived && !m.deleted).length} mensagens`}
            </div>
          </div>

          <div style={{ flex: 1, display: "flex", justifyContent: "flex-end", gap: 8, flexWrap: "wrap" }}>
            {unreadCount > 0 && (
              <button onClick={markAllRead} style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "7px 14px", borderRadius: 9, border: "1px solid var(--glass-border)",
                background: "var(--glass-bg)", color: "var(--text3)", fontSize: 12.5, fontWeight: 600,
                cursor: "pointer", fontFamily: "var(--font)", backdropFilter: "blur(20px)",
              }}>
                <Icon name="check-circle" size={13} sw={2} />Marcar tudo lido
              </button>
            )}
            <button onClick={() => loadMessages()} style={{
              ...btnBase, width: 34, height: 34, borderRadius: 9,
              border: "1px solid var(--glass-border)", background: "var(--glass-bg)", backdropFilter: "blur(20px)",
            }} title="Recarregar">
              {loading ? <Spinner size={13} /> : <Icon name="refresh-cw" size={14} sw={1.5} />}
            </button>
            <button onClick={() => setShowShortcuts(true)} style={{
              ...btnBase, width: 34, height: 34, borderRadius: 9,
              border: "1px solid var(--glass-border)", background: "var(--glass-bg)", backdropFilter: "blur(20px)",
            }} title="Atalhos">
              <Icon name="keyboard" size={14} sw={1.5} />
            </button>
            <button onClick={() => { setReplyTarget(null); setComposeOpen(true); }} style={{
              display: "flex", alignItems: "center", gap: 7,
              padding: "8px 18px", borderRadius: 10, border: "none",
              background: "var(--blue)", color: "#fff", fontSize: 13, fontWeight: 700,
              cursor: "pointer", fontFamily: "var(--font)",
              boxShadow: "0 4px 16px var(--blue-glow)", transition: "all .15s var(--ease-spring)",
            }}
              onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-1px)"; e.currentTarget.style.boxShadow = "0 8px 24px var(--blue-glow)"; }}
              onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "0 4px 16px var(--blue-glow)"; }}
            >
              <Icon name="plus" size={14} sw={2} />Compor
            </button>
          </div>
        </div>

        {/* Main layout */}
        <div style={{ display: "flex", gap: 12, flex: 1, minHeight: 0, flexDirection: isMobile ? "column" : "row" }}>
          {/* Sidebar */}
          {!isMobile && (
            <div style={{
              width: 200, flexShrink: 0,
              background: "var(--glass-bg)", backdropFilter: "var(--glass-blur)",
              WebkitBackdropFilter: "var(--glass-blur)",
              border: "1px solid var(--glass-border)", borderRadius: 14,
              boxShadow: "var(--glass-shadow-card)",
              padding: "12px 10px", display: "flex", flexDirection: "column", gap: 3,
            }}>
              <FolderItem icon="inbox"   label="Entrada"    count={unreadCount}   active={folder === "inbox"}    onClick={() => { setFolder("inbox");    setSelected(null); }} />
              <FolderItem icon="star"    label="Favoritos"  count={starredCount}  active={folder === "starred"}  onClick={() => { setFolder("starred");  setSelected(null); }} />
              <FolderItem icon="send"    label="Enviados"   count={sentCount}     active={folder === "sent"}     onClick={() => { setFolder("sent");     setSelected(null); }} />
              <FolderItem icon="archive" label="Arquivados"                       active={folder === "archived"} onClick={() => { setFolder("archived"); setSelected(null); }} />
              <FolderItem icon="trash-2" label="Excluídos"                        active={folder === "trash"}    onClick={() => { setFolder("trash");    setSelected(null); }} />

              {canBroadcast && (
                <>
                  <div style={{ height: 1, background: "var(--divider-subtle)", margin: "6px 4px" }} />
                  <button onClick={() => { setComposeOpen(true); }} style={{
                    display: "flex", alignItems: "center", gap: 7, padding: "7px 12px", borderRadius: 8,
                    border: "1px solid rgba(255,149,0,.3)", background: "var(--orange-tint)",
                    color: "var(--orange)", fontWeight: 700, fontSize: 12.5, cursor: "pointer",
                    fontFamily: "var(--font)", transition: "all .15s",
                  }}>
                    <Icon name="radio" size={13} sw={2} />Broadcast
                  </button>
                </>
              )}
            </div>
          )}

          {/* Message list */}
          {showList && (
            <div style={{
              width: isMobile ? "100%" : selected ? 300 : undefined,
              flex: selected && !isMobile ? "0 0 300px" : isMobile ? undefined : 1,
              background: "var(--glass-bg)", backdropFilter: "var(--glass-blur)",
              WebkitBackdropFilter: "var(--glass-blur)",
              border: "1px solid var(--glass-border)", borderRadius: 14,
              boxShadow: "var(--glass-shadow-card)",
              display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden",
            }}>
              {/* Search + sort */}
              <div style={{ padding: "14px 16px 12px", borderBottom: "1px solid var(--divider-subtle)", flexShrink: 0 }}>
                <div style={{ position: "relative", marginBottom: 10 }}>
                  <span style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--text4)", pointerEvents: "none" }}>
                    <Icon name="search" size={14} sw={1.5} />
                  </span>
                  <input
                    ref={searchRef} type="text" placeholder="Buscar mensagens... (/)"
                    value={search} onChange={e => setSearch(e.target.value)}
                    style={{
                      width: "100%", paddingLeft: 34, paddingRight: search ? 32 : 13,
                      paddingTop: 9, paddingBottom: 9,
                      background: "var(--input-bg)", border: "1px solid var(--input-border)",
                      borderRadius: 9, fontSize: 13.5, color: "var(--text)", fontFamily: "var(--font)",
                      outline: "none", boxSizing: "border-box", transition: "border-color .2s, box-shadow .2s",
                    }}
                    onFocus={e => { e.target.style.borderColor = "var(--blue)"; e.target.style.boxShadow = "0 0 0 3px var(--blue-glow)"; }}
                    onBlur={e => { e.target.style.borderColor = "var(--input-border)"; e.target.style.boxShadow = "none"; }}
                  />
                  {search && (
                    <button onClick={() => setSearch("")} style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", ...btnBase, width: 20, height: 20, borderRadius: 5 }}>
                      <Icon name="x" size={11} sw={2} />
                    </button>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 12, color: "var(--text4)" }}>
                    {loading ? <Spinner size={11} /> : `${filtered.length} ${filtered.length === 1 ? "mensagem" : "mensagens"}`}
                  </span>
                  <div style={{ flex: 1 }} />
                  <Icon name="sort-desc" size={12} sw={1.5} />
                  <select value={sort} onChange={e => setSort(e.target.value as any)} style={{
                    border: "none", background: "transparent", fontSize: 12,
                    color: "var(--text3)", fontFamily: "var(--font)", outline: "none", cursor: "pointer",
                  }}>
                    <option value="recent">Recentes</option>
                    <option value="unread">Não lidas</option>
                    <option value="name">Nome</option>
                  </select>
                </div>
              </div>

              {/* List */}
              <div style={{ flex: 1, overflowY: "auto" }}>
                {loading ? (
                  <div style={{ padding: "64px 20px", textAlign: "center", display: "flex", flexDirection: "column", alignItems: "center", gap: 14, color: "var(--text4)" }}>
                    <Spinner size={32} />
                    <div style={{ fontSize: 14 }}>Carregando mensagens...</div>
                  </div>
                ) : filtered.length === 0 ? (
                  <div style={{ padding: "64px 20px", textAlign: "center", color: "var(--text4)" }}>
                    <div style={{ marginBottom: 12, opacity: 0.4 }}><Icon name="inbox" size={44} sw={1} /></div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text3)" }}>
                      {search ? "Nenhuma mensagem encontrada" : "Pasta vazia"}
                    </div>
                    {search && <div style={{ fontSize: 13, marginTop: 6 }}>Tente outra busca</div>}
                  </div>
                ) : (
                  filtered.map((msg, i) => (
                    <div key={msg.id} style={{ borderBottom: "1px solid var(--divider-subtle)", animation: `fadeUp .25s var(--ease-spring) ${i * 20}ms both` }}>
                      <MessageRow
                        msg={msg} selected={selected?.id === msg.id}
                        onClick={() => handleSelect(msg)}
                        onStar={handleStar} onArchive={handleArchive}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Detail pane */}
          {selected && !isMobile && (
            <div style={{
              flex: 1, minWidth: 0,
              background: "var(--glass-bg)", backdropFilter: "var(--glass-blur)",
              WebkitBackdropFilter: "var(--glass-blur)",
              border: "1px solid var(--glass-border)", borderRadius: 14,
              boxShadow: "var(--glass-shadow-card)", overflow: "hidden",
              animation: "fadeUp .2s var(--ease-spring) both",
            }}>
              <MessageDetail
                msg={selected} onBack={() => setSelected(null)}
                onReply={() => { setReplyTarget(selected); setComposeOpen(true); }}
                onForward={() => handleForward(selected)}
                onStar={handleStar} onArchive={handleArchive} onDelete={handleDelete}
                onMarkUnread={handleMarkUnread}
                isMobile={false}
              />
            </div>
          )}

          {/* Empty state */}
          {!selected && !isMobile && (
            <div style={{
              flex: 1,
              background: "var(--glass-bg)", backdropFilter: "var(--glass-blur)",
              WebkitBackdropFilter: "var(--glass-blur)",
              border: "1px solid var(--glass-border)", borderRadius: 14,
              boxShadow: "var(--glass-shadow-card)",
              display: "flex", flexDirection: "column", overflowY: "auto",
            }}>
              {/* Hero */}
              <div style={{
                display: "flex", flexDirection: "column", alignItems: "center",
                justifyContent: "center", gap: 16, padding: "48px 32px 32px",
                borderBottom: "1px solid var(--divider-subtle)",
              }}>
                <div style={{
                  width: 80, height: 80, borderRadius: 24,
                  background: "var(--blue-tint)", border: "1px solid var(--blue-glow)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  color: "var(--blue)", boxShadow: "0 12px 40px var(--blue-glow)",
                  animation: "fadeUp .35s var(--ease-spring) both",
                }}>
                  <Icon name="mail-open" size={34} sw={1.2} />
                </div>
                <div style={{ textAlign: "center", animation: "fadeUp .35s var(--ease-spring) .05s both" }}>
                  <div style={{ fontSize: 18, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.03em" }}>
                    Selecione uma mensagem
                  </div>
                  <div style={{ fontSize: 14, color: "var(--text4)", marginTop: 6, maxWidth: 320, lineHeight: 1.6 }}>
                    Escolha uma conversa à esquerda para ler, responder ou encaminhar
                  </div>
                </div>
                {/* Quick action buttons */}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", animation: "fadeUp .35s var(--ease-spring) .1s both" }}>
                  <button onClick={() => { setReplyTarget(null); setComposeOpen(true); }} style={{
                    display: "flex", alignItems: "center", gap: 8,
                    padding: "10px 20px", borderRadius: 10, border: "none",
                    background: "var(--blue)", color: "#fff", fontSize: 13.5, fontWeight: 700,
                    cursor: "pointer", fontFamily: "var(--font)",
                    boxShadow: "0 4px 16px var(--blue-glow)", transition: "all .15s var(--ease-spring)",
                  }}
                    onMouseEnter={e => { e.currentTarget.style.transform = "translateY(-2px)"; e.currentTarget.style.boxShadow = "0 8px 24px var(--blue-glow)"; }}
                    onMouseLeave={e => { e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = "0 4px 16px var(--blue-glow)"; }}
                  >
                    <Icon name="plus" size={15} sw={2.5} />Nova mensagem
                  </button>
                  <button onClick={() => loadMessages()} style={{
                    display: "flex", alignItems: "center", gap: 8,
                    padding: "10px 20px", borderRadius: 10,
                    border: "1px solid var(--glass-border)",
                    background: "var(--glass-bg)", color: "var(--text2)", fontSize: 13.5, fontWeight: 600,
                    cursor: "pointer", fontFamily: "var(--font)", backdropFilter: "blur(20px)",
                    transition: "all .15s",
                  }}
                    onMouseEnter={e => e.currentTarget.style.background = "var(--hover-tint)"}
                    onMouseLeave={e => e.currentTarget.style.background = "var(--glass-bg)"}
                  >
                    <Icon name="refresh-cw" size={14} sw={1.8} />{loading ? "Atualizando…" : "Atualizar"}
                  </button>
                </div>
              </div>

              {/* Stats strip */}
              <div style={{
                display: "grid", gridTemplateColumns: "repeat(3, 1fr)",
                borderBottom: "1px solid var(--divider-subtle)",
                animation: "fadeUp .35s var(--ease-spring) .12s both",
              }}>
                {[
                  { label: "Não lidas",  value: unreadCount,  icon: "mail",    color: "var(--blue)" },
                  { label: "Favoritas",  value: starredCount, icon: "star",    color: "#f5a623" },
                  { label: "Enviadas",   value: sentCount,    icon: "send",    color: "var(--green)" },
                ].map((s, i) => (
                  <div key={i} style={{
                    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                    padding: "20px 16px", gap: 6,
                    borderRight: i < 2 ? "1px solid var(--divider-subtle)" : "none",
                  }}>
                    <div style={{ color: s.color, opacity: 0.85 }}>
                      <Icon name={s.icon} size={18} sw={1.5} />
                    </div>
                    <div style={{ fontSize: 26, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.04em", lineHeight: 1 }}>
                      {loading ? "—" : s.value}
                    </div>
                    <div style={{ fontSize: 12, color: "var(--text4)", fontWeight: 500 }}>{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Keyboard shortcuts list */}
              <div style={{ padding: "24px 28px", animation: "fadeUp .35s var(--ease-spring) .18s both" }}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 8, marginBottom: 16,
                }}>
                  <Icon name="keyboard" size={15} sw={1.5} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text2)", letterSpacing: "-0.01em" }}>Atalhos do teclado</span>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "2px 16px" }}>
                  {[
                    ["C",   "Compor nova mensagem"],
                    ["/",   "Focar na busca"],
                    ["R",   "Responder selecionada"],
                    ["S",   "Favoritar / desfavoritar"],
                    ["E",   "Arquivar mensagem"],
                    ["Esc", "Fechar / desselecionar"],
                  ].map(([key, desc]) => (
                    <div key={key} style={{
                      display: "flex", alignItems: "center", justifyContent: "space-between",
                      padding: "9px 0", borderBottom: "1px solid var(--divider-subtle)",
                    }}>
                      <span style={{ fontSize: 13, color: "var(--text3)" }}>{desc}</span>
                      <kbd style={{
                        fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 7,
                        background: "var(--surface-inset)", color: "var(--text2)",
                        border: "1px solid var(--glass-border)", fontFamily: "ui-monospace, monospace",
                        flexShrink: 0, marginLeft: 12,
                      }}>{key}</kbd>
                    </div>
                  ))}
                </div>
              </div>

              {/* Tips section */}
              <div style={{ padding: "0 28px 28px", animation: "fadeUp .35s var(--ease-spring) .22s both" }}>
                <div style={{
                  display: "flex", alignItems: "center", gap: 8, marginBottom: 14,
                }}>
                  <Icon name="zap" size={15} sw={1.5} />
                  <span style={{ fontSize: 13, fontWeight: 700, color: "var(--text2)", letterSpacing: "-0.01em" }}>Dicas rápidas</span>
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {[
                    { icon: "star",    color: "#f5a623", tip: "Passe o mouse sobre uma mensagem para favoritá-la ou arquivá-la rapidamente." },
                    { icon: "reply",   color: "var(--blue)", tip: "Abra uma mensagem e use o botão Responder para uma resposta inline rápida." },
                    { icon: "archive", color: "var(--green)", tip: "Arquive mensagens para mantê-las fora da caixa de entrada sem excluí-las." },
                    ...(canBroadcast ? [{ icon: "radio", color: "var(--orange)", tip: "Use o Broadcast para enviar uma mensagem para todos os usuários ativos de uma vez." }] : []),
                  ].map((t, i) => (
                    <div key={i} style={{
                      display: "flex", alignItems: "flex-start", gap: 12, padding: "12px 14px",
                      borderRadius: 12, background: "var(--surface-inset)",
                      border: "1px solid var(--glass-border)",
                    }}>
                      <div style={{ color: t.color, flexShrink: 0, marginTop: 1 }}>
                        <Icon name={t.icon} size={14} sw={1.8} />
                      </div>
                      <span style={{ fontSize: 13, color: "var(--text3)", lineHeight: 1.6 }}>{t.tip}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}