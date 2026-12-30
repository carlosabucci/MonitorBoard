/**
 * PagePulse.tsx — Pulse da Empresa + RH
 * Classes CSS do App.css: panel, mf-input, mf-label, mf, btn, modal-*, etc.
 * Zero emojis — apenas SVG inline. Kudos persistidos em localStorage.
 * Animações: fadeUp, pageEnter, spin do App.css.
 */

import { formatarComFormato } from "./lib/format";
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  type TeamMember, type Activity, type Task, type CalendarEvent, type ApiUser, type ApiKudos,
  usersApi, fetchCalendarEvents, hrApi,
} from "./api";

// ─── SVG Icon ─────────────────────────────────────────────────────────────────
function Icon({ n, s = 15, w = 1.5 }: { n: string; s?: number; w?: number }) {
  const d: Record<string, React.ReactElement> = {
    users:          <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    user:           <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    zap:            <><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></>,
    activity:       <><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></>,
    calendar:       <><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></>,
    heart:          <><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></>,
    star:           <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
    plus:           <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
    x:              <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    check:          <><polyline points="20 6 9 17 5 12"/></>,
    "check-circle": <><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></>,
    "check-square": <><polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></>,
    loader:         <><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></>,
    "alert-circle": <><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>,
    "bar-chart-2":  <><path d="M18 20V10M12 20V4M6 20v-6"/></>,
    "trending-up":  <><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></>,
    shield:         <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
    search:         <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
    award:          <><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></>,
    ban:            <><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></>,
    send:           <><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></>,
    "trash-2":      <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
    "thumbs-up":    <><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/></>,
    info:           <><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></>,
    "refresh-cw":   <><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></>,
    clock:          <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
  };
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"
      style={{ flexShrink: 0, display: "block" }}>
      {d[n] ?? null}
    </svg>
  );
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface Kudos {
  id: string;
  fromId: string; fromName: string; fromInitials: string; fromGradient: string;
  toId: string;   toName: string;   toInitials: string;   toGradient: string;
  message: string; category: string; createdAt: string;
  reactions: { icon: string; userId: string }[];
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const KUDOS_CATEGORIES = [
  { value: "inovacao",    label: "Inovação",     icon: "zap"          },
  { value: "colaboracao", label: "Colaboração",  icon: "users"        },
  { value: "lideranca",   label: "Liderança",    icon: "shield"       },
  { value: "resultado",   label: "Resultado",    icon: "trending-up"  },
  { value: "apoio",       label: "Apoio",        icon: "heart"        },
  { value: "qualidade",   label: "Qualidade",    icon: "check-square" },
];
const REACTIONS = [
  { icon: "thumbs-up", label: "Ótimo!" },
  { icon: "heart",     label: "Amei"   },
  { icon: "star",      label: "Top"    },
  { icon: "zap",       label: "Incrível"},
];

/** Converte ApiKudos (backend) → Kudos (frontend), derivando initials/gradient dos users. */
function mapApiKudos(ak: ApiKudos, users: ApiUser[]): Kudos {
  const giver    = users.find(u => u.id === ak.giver.id);
  const receiver = users.find(u => u.id === ak.receiver.id);
  const fallbackGradient = (name: string) => {
    const h = name.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0);
    const hues = [210, 260, 160, 30, 0, 300, 180];
    const hue  = hues[h % hues.length];
    return `linear-gradient(135deg, hsl(${hue},70%,50%), hsl(${(hue + 40) % 360},80%,60%))`;
  };
  const initials = (name: string) => name.split(" ").filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  return {
    id:            ak.id,
    fromId:        ak.giver.id,
    fromName:      ak.giver.name,
    fromInitials:  giver?.initials   ?? initials(ak.giver.name),
    fromGradient:  giver?.avatarGradient ?? fallbackGradient(ak.giver.name),
    toId:          ak.receiver.id,
    toName:        ak.receiver.name,
    toInitials:    receiver?.initials   ?? initials(ak.receiver.name),
    toGradient:    receiver?.avatarGradient ?? fallbackGradient(ak.receiver.name),
    message:       ak.message,
    category:      "colaboracao",
    createdAt:     ak.createdAt,
    reactions:     [],
  };
}

function fmtRel(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "agora"; if (m < 60) return `${m}m`; 
  const h = Math.floor(m / 60); if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}
function fmtDate(iso: string) { try { return formatarComFormato(new Date(iso), { day: "numeric", month: "short" }); } catch { return "—"; } }

function deptCol(dept: string) {
  const k = dept.toLowerCase();
  if (k.includes("engenhar") || k.includes("engineer")) return "var(--teal)";
  if (k.includes("produto") || k.includes("product"))   return "var(--orange)";
  if (k.includes("design"))  return "var(--purple)";
  if (k.includes("rh") || k.includes("people"))         return "var(--purple)";
  if (k.includes("infra") || k.includes("devops"))      return "var(--indigo)";
  if (k.includes("dado") || k.includes("data"))         return "var(--blue)";
  if (k.includes("financ"))  return "var(--green)";
  if (k.includes("juríd") || k.includes("legal"))       return "var(--red)";
  return "var(--text3)";
}

// ─── Toast ────────────────────────────────────────────────────────────────────
function Toast({ msg, onDone }: { msg: { text: string; ok: boolean } | null; onDone: () => void }) {
  useEffect(() => { if (!msg) return; const t = setTimeout(onDone, 3000); return () => clearTimeout(t); }, [msg, onDone]);
  if (!msg) return null;
  return (
    <div style={{ position: "fixed", top: 20, right: 22, zIndex: 9999, display: "flex", alignItems: "center", gap: 8, background: msg.ok ? "var(--green)" : "var(--red)", color: "#fff", padding: "11px 18px", borderRadius: 12, fontSize: 13.5, fontWeight: 600, boxShadow: `0 8px 32px ${msg.ok ? "rgba(40,205,65,0.35)" : "rgba(255,59,48,0.35)"}`, animation: "fadeUp 0.25s var(--ease-spring)" }}>
      <Icon n={msg.ok ? "check" : "x"} s={13} w={2.5} /> {msg.text}
    </div>
  );
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────
function KpiCard({ icon, label, val, sub, color }: { icon: string; label: string; val: number | string; sub?: string; color: string }) {
  return (
    <div className="panel" style={{ padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
        <span style={{ fontSize: 10, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</span>
        <div style={{ width: 30, height: 30, borderRadius: 8, background: color + "18", color, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Icon n={icon} s={13} />
        </div>
      </div>
      <div style={{ fontSize: 30, fontWeight: 800, color, letterSpacing: "-0.05em", lineHeight: 1 }}>{val}</div>
      {sub && <div style={{ fontSize: 11, color: "var(--text4)", marginTop: 5 }}>{sub}</div>}
    </div>
  );
}

// ─── Kudos Form Modal ─────────────────────────────────────────────────────────
function KudosModal({ open, onClose, onSave, members, meId }: {
  open: boolean; onClose: () => void;
  onSave: (k: Omit<Kudos, "id" | "createdAt" | "reactions">) => void;
  members: ApiUser[]; meId: string;
}) {
  const me = members.find(m => m.id === meId);
  const [toId,     setToId]     = useState("");
  const [message,  setMessage]  = useState("");
  const [category, setCategory] = useState("inovacao");
  const [error,    setError]    = useState("");
  /** Qual campo falhou: a mensagem é uma só, e marcar os dois como inválidos
   *  quando só um falhou é mentira para quem usa leitor de tela. */
  const [erroCampo, setErroCampo] = useState<"destinatario" | "mensagem" | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) { setToId(""); setMessage(""); setCategory("inovacao"); setError(""); setErroCampo(null); setTimeout(() => taRef.current?.focus(), 80); }
  }, [open]);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    if (open) document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [open, onClose]);

  if (!open) return null;
  const recipient = members.find(m => m.id === toId);

  const submit = () => {
    setErroCampo(null);
    if (!toId)         { setError("Selecione um destinatário."); setErroCampo("destinatario"); return; }
    if (!message.trim()){ setError("Escreva uma mensagem."); setErroCampo("mensagem"); return; }
    if (!me)           { setError("Usuário não identificado."); return; }
    onSave({ fromId: me.id, fromName: me.name, fromInitials: me.initials, fromGradient: me.avatarGradient, toId, toName: recipient!.name, toInitials: recipient!.initials, toGradient: recipient!.avatarGradient, message: message.trim(), category });
    onClose();
  };

  return (
    <div className="modal-overlay" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-box" style={{ maxWidth: 500 }}>
        <div className="modal-head">
          <div className="modal-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div style={{ width: 28, height: 28, borderRadius: 8, background: "var(--orange-tint)", color: "var(--orange)", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <Icon n="award" s={14} />
            </div>
            Dar Kudos
          </div>
          <div className="modal-close" onClick={onClose}><Icon n="x" s={13} w={2} /></div>
        </div>

        <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {error && (
            <div role="alert" id="kudos-erro" style={{ display: "flex", alignItems: "center", gap: 7, background: "var(--red-tint)", color: "var(--red)", borderRadius: 8, padding: "10px 12px", fontSize: 12.5 }}>
              <Icon n="alert-circle" s={13} /> {error}
            </div>
          )}

          {/* Recipient */}
          <div className="mf">
            <label className="mf-label" htmlFor="kudos-para">Para quem?</label>
            <select
              id="kudos-para"
              className="mf-input"
              aria-required="true"
              aria-invalid={erroCampo === "destinatario" ? true : undefined}
              aria-describedby={erroCampo === "destinatario" ? "kudos-erro" : undefined}
              value={toId} onChange={e => setToId(e.target.value)}
            >
              <option value="">Selecione um membro…</option>
              {members.filter(m => m.id !== meId).sort((a, b) => a.name.localeCompare(b.name)).map(m => (
                <option key={m.id} value={m.id}>{m.name}{m.dept ? ` — ${m.dept}` : ""}</option>
              ))}
            </select>
          </div>

          {/* Recipient preview */}
          {recipient && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, background: "var(--blue-tint)", borderRadius: 10, padding: "10px 14px", animation: "fadeUp 0.2s var(--ease-spring)" }}>
              <div style={{ width: 36, height: 36, borderRadius: "50%", background: recipient.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 13, fontWeight: 700, color: "#fff" }}>{recipient.initials}</div>
              <div>
                <div style={{ fontSize: 14, fontWeight: 700, color: "var(--blue)" }}>{recipient.name}</div>
                <div style={{ fontSize: 11.5, color: "var(--blue)", opacity: 0.75 }}>{recipient.dept || "—"} · {recipient.roleName}</div>
              </div>
            </div>
          )}

          {/* Category */}
          <div className="mf">
            <span className="mf-label" id="kudos-categoria">Categoria</span>
            <div
              role="radiogroup"
              aria-labelledby="kudos-categoria"
              /* Escolha única com setas: no padrão de grupo de opções, seta anda
                 e já escolhe; Tab entra e sai do grupo, não percorre as quatro. */
              onKeyDown={(evento) => {
                const passo = evento.key === "ArrowRight" || evento.key === "ArrowDown" ? 1
                  : evento.key === "ArrowLeft" || evento.key === "ArrowUp" ? -1 : 0;
                if (!passo) return;
                evento.preventDefault();
                const atual = KUDOS_CATEGORIES.findIndex((c) => c.value === category);
                const proximo = (atual + passo + KUDOS_CATEGORIES.length) % KUDOS_CATEGORIES.length;
                setCategory(KUDOS_CATEGORIES[proximo].value);
                const opcoes = evento.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]');
                opcoes[proximo]?.focus();
              }}
              style={{ display: "flex", gap: 6, flexWrap: "wrap" }}
            >
              {KUDOS_CATEGORIES.map(cat => (
                <button
                  key={cat.value}
                  type="button"
                  role="radio"
                  aria-checked={category === cat.value}
                  tabIndex={category === cat.value ? 0 : -1}
                  onClick={() => setCategory(cat.value)}
                  style={{
                  display: "inline-flex", alignItems: "center", gap: 6, padding: "6px 12px",
                  borderRadius: 8, border: `1.5px solid ${category === cat.value ? "var(--blue)" : "var(--input-border)"}`,
                  background: category === cat.value ? "var(--blue-tint)" : "var(--input-bg)",
                  color: category === cat.value ? "var(--blue)" : "var(--text3)",
                  fontWeight: category === cat.value ? 700 : 500, fontSize: 12.5,
                  cursor: "pointer", fontFamily: "var(--font)", transition: "all 0.15s var(--ease-spring)",
                }}>
                  <Icon n={cat.icon} s={12} /> {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Message */}
          <div className="mf">
            <label className="mf-label" htmlFor="kudos-mensagem">Mensagem</label>
            <textarea
              id="kudos-mensagem"
              ref={taRef}
              className="mf-input"
              aria-required="true"
              aria-invalid={erroCampo === "mensagem" ? true : undefined}
              aria-describedby={erroCampo === "mensagem" ? "kudos-erro kudos-contador" : "kudos-contador"}
              value={message} onChange={e => setMessage(e.target.value)}
              placeholder="Reconheça o trabalho incrível desta pessoa…" rows={3} maxLength={280}
            />
            <div id="kudos-contador" style={{ fontSize: 10.5, color: "var(--text4)", textAlign: "right", marginTop: 3 }}>{message.length}/280</div>
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn btn-secondary btn-sm" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary btn-sm" onClick={submit}>
            <Icon n="send" s={13} /> Enviar Kudos
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Kudos Card ───────────────────────────────────────────────────────────────
function KudosCard({ k, canDelete, meId, onDelete, onReact }: {
  k: Kudos; canDelete: boolean; meId: string;
  onDelete: (id: string) => void; onReact: (id: string, icon: string) => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const cat     = KUDOS_CATEGORIES.find(c => c.value === k.category);
  const rcounts = REACTIONS.map(r => ({ ...r, count: k.reactions.filter(rx => rx.icon === r.icon).length, mine: k.reactions.some(rx => rx.icon === r.icon && rx.userId === meId) }));

  return (
    <div className="panel" style={{ padding: 0, overflow: "hidden", animation: "fadeUp 0.35s var(--ease-spring)" }}>
      {/* Category stripe */}
      {cat && (
        <div style={{ height: 3, background: "var(--blue)" }} />
      )}
      <div style={{ padding: "14px 16px" }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <div style={{ width: 26, height: 26, borderRadius: "50%", background: k.fromGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 700, color: "#fff", flexShrink: 0 }}>{k.fromInitials}</div>
          <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--text2)" }}>{k.fromName.split(" ")[0]}</span>
          <div style={{ color: "var(--text4)", display: "flex" }}><Icon n="trending-up" s={12} /></div>
          <div style={{ width: 26, height: 26, borderRadius: "50%", background: k.toGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 700, color: "#fff", flexShrink: 0 }}>{k.toInitials}</div>
          <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--blue)" }}>{k.toName.split(" ")[0]}</span>
          {cat && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 20, background: "var(--blue-tint)", color: "var(--blue)", marginLeft: 2 }}>
              <Icon n={cat.icon} s={10} /> {cat.label}
            </span>
          )}
          <span style={{ marginLeft: "auto", fontSize: 10.5, color: "var(--text4)", flexShrink: 0 }}>{fmtRel(k.createdAt)}</span>
          {canDelete && !confirm && (
            <button onClick={() => setConfirm(true)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text4)", padding: 4, borderRadius: 6, display: "flex", alignItems: "center", transition: "color 0.15s" }} onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = "var(--red)")} onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = "var(--text4)")}>
              <Icon n="trash-2" s={12} />
            </button>
          )}
          {confirm && (
            <div style={{ display: "flex", gap: 4, alignItems: "center", animation: "fadeUp 0.15s var(--ease-spring)" }}>
              <button onClick={() => onDelete(k.id)} style={{ background: "var(--red-tint)", border: "1px solid var(--red)30", color: "var(--red)", padding: "3px 8px", borderRadius: 6, fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Remover</button>
              <button onClick={() => setConfirm(false)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--text4)", padding: 4, borderRadius: 6, display: "flex" }}><Icon n="x" s={11} /></button>
            </div>
          )}
        </div>

        {/* Message */}
        <div style={{ fontSize: 13.5, color: "var(--text)", lineHeight: 1.55, background: "var(--surface-inset)", borderRadius: 8, padding: "10px 12px", marginBottom: 10, letterSpacing: "-0.01em" }}>
          {k.message}
        </div>

        {/* Reactions */}
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          {rcounts.map(r => (
            <button key={r.icon} onClick={() => onReact(k.id, r.icon)} style={{
              display: "inline-flex", alignItems: "center", gap: 4, padding: "3px 9px", borderRadius: 20,
              border: `1.5px solid ${r.mine ? "var(--blue)" : "var(--glass-border)"}`,
              background: r.mine ? "var(--blue-tint)" : "var(--glass-bg-light)",
              color: r.mine ? "var(--blue)" : "var(--text3)",
              cursor: "pointer", fontSize: 12, fontWeight: r.mine ? 700 : 500,
              transition: "all 0.15s var(--ease-spring)",
            }}>
              <Icon n={r.icon} s={11} w={r.mine ? 2 : 1.5} />
              {r.count > 0 && <span style={{ fontSize: 11, fontWeight: 700 }}>{r.count}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
type PTab = "overview" | "kudos" | "equipe" | "eventos" | "saude";

export interface PagePulseProps {
  team: TeamMember[];
  activity: Activity[];
  tasks: Task[];
  currentUser?: { id: string; name: string; initials: string; avatarGradient: string; roleName: string } | null;
  isHR?: boolean;
}

export function PagePulse({ team, activity, tasks, currentUser, isHR = false }: PagePulseProps) {
  const [tab,        setTab]        = useState<PTab>("overview");
  const [kudos,      setKudos]      = useState<Kudos[]>([]);
  const [allUsers,   setAllUsers]   = useState<ApiUser[]>([]);
  const [events,     setEvents]     = useState<CalendarEvent[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [kudosModal, setKudosModal] = useState(false);
  const [toast,      setToast]      = useState<{ text: string; ok: boolean } | null>(null);
  const [ksearch,    setKsearch]    = useState("");

  const showToast = (text: string, ok = true) => setToast({ text, ok });

  useEffect(() => {
    Promise.allSettled([usersApi.list(200), fetchCalendarEvents(), hrApi.getPulse()]).then(([uRes, eRes, pRes]) => {
      const users: ApiUser[] = uRes.status === "fulfilled" ? (Array.isArray(uRes.value) ? uRes.value : (uRes.value as any)?.data ?? []) : [];
      if (uRes.status === "fulfilled") setAllUsers(users);
      if (eRes.status === "fulfilled") {
        const today = new Date(new Date().toDateString());
        setEvents((eRes.value as CalendarEvent[]).filter(e => new Date(e.date) >= today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 10));
      }
      if (pRes.status === "fulfilled" && pRes.value?.kudos) {
        setKudos(pRes.value.kudos.map(ak => mapApiKudos(ak, users)));
      }
    }).finally(() => setLoading(false));
  }, []);

  // ── Kudos CRUD ────────────────────────────────────────────────────────────
  const createKudos = useCallback(async (k: Omit<Kudos, "id" | "createdAt" | "reactions">) => {
    // Optimistic update
    const optimistic: Kudos = { ...k, id: `k${Date.now()}`, createdAt: new Date().toISOString(), reactions: [] };
    setKudos(prev => [optimistic, ...prev]);
    showToast(`Kudos enviado para ${k.toName}!`);
    try {
      const created = await hrApi.createKudos(k.toId, k.message);
      // Replace optimistic entry with real ID from API
      setKudos(prev => prev.map(entry =>
        entry.id === optimistic.id ? { ...entry, id: created.id, createdAt: created.createdAt } : entry
      ));
    } catch {
      // Keep optimistic entry on error — kudos is already shown
    }
  }, []);

  const deleteKudos = useCallback((id: string) => {
    setKudos(prev => prev.filter(k => k.id !== id));
    showToast("Kudos removido.");
  }, []);

  const reactKudos = useCallback((id: string, icon: string) => {
    if (!currentUser) return;
    setKudos(prev => prev.map(k => {
      if (k.id !== id) return k;
      const idx = k.reactions.findIndex(r => r.icon === icon && r.userId === currentUser.id);
      const reactions = idx >= 0 ? k.reactions.filter((_, i) => i !== idx) : [...k.reactions, { icon, userId: currentUser.id }];
      return { ...k, reactions };
    }));
  }, [currentUser]);

  // ── Derived ───────────────────────────────────────────────────────────────
  const online     = team.filter(m => m.status === "online").length;
  const away       = team.filter(m => m.status === "away").length;
  const offline    = team.filter(m => m.status === "offline").length;
  const onlinePct  = team.length > 0 ? Math.round((online / team.length) * 100) : 0;

  const taskDone   = tasks.filter(t => t.done || t.status === "done").length;
  const taskInProg = tasks.filter(t => t.status === "in_progress").length;
  const taskUrgent = tasks.filter(t => t.priority === "urgent" && !t.done).length;

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const monthKudos = kudos.filter(k => new Date(k.createdAt) >= monthStart);
  const topMap: Record<string, { name: string; initials: string; gradient: string; count: number }> = {};
  monthKudos.forEach(k => {
    if (!topMap[k.toId]) topMap[k.toId] = { name: k.toName, initials: k.toInitials, gradient: k.toGradient, count: 0 };
    topMap[k.toId].count++;
  });
  const topArr = Object.values(topMap).sort((a, b) => b.count - a.count).slice(0, 5);

  const engScore = Math.min(100, Math.round(onlinePct * 0.4 + (tasks.length > 0 ? (taskDone / tasks.length) * 100 : 0) * 0.4 + Math.min(monthKudos.length * 5, 20)));

  const active    = allUsers.filter(u => u.accountStatus === "active");
  const pending   = allUsers.filter(u => u.roleName === "pending" && u.accountStatus !== "deleted");
  const suspended = allUsers.filter(u => u.accountStatus === "suspended");

  const deptPresence: Record<string, { total: number; online: number }> = {};
  team.forEach(m => {
    const k = m.dept || "Outros";
    if (!deptPresence[k]) deptPresence[k] = { total: 0, online: 0 };
    deptPresence[k].total++;
    if (m.status === "online") deptPresence[k].online++;
  });
  const deptArr = Object.entries(deptPresence).sort((a, b) => b[1].total - a[1].total);

  const filteredKudos = kudos.filter(k => {
    const q = ksearch.toLowerCase();
    return !q || k.fromName.toLowerCase().includes(q) || k.toName.toLowerCase().includes(q) || k.message.toLowerCase().includes(q);
  });

  const TABS: { key: PTab; label: string; icon: string; badge?: number }[] = [
    { key: "overview", label: "Visão Geral",     icon: "zap" },
    { key: "kudos",    label: "Reconhecimentos", icon: "award", badge: monthKudos.length || undefined },
    { key: "equipe",   label: "Equipe",          icon: "users" },
    { key: "eventos",  label: "Eventos",         icon: "calendar", badge: events.length || undefined },
    { key: "saude",    label: "Saúde",           icon: "shield" },
  ];

  const meId = currentUser?.id ?? "";

  return (
    <>
      <Toast msg={toast} onDone={() => setToast(null)} />

      <div>
        {/* Header */}
        <div className="sec-head">
          <span className="sec-title">Pulse</span>
          <span className="sec-count">Semana {Math.ceil(now.getDate() / 7)} · {now.getFullYear()}</span>
          <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }} onClick={() => setKudosModal(true)}>
            <Icon n="award" s={13} /> Dar Kudos
          </button>
        </div>

        {/* Tabs */}
        <div style={{ display: "inline-flex", background: "var(--surface-inset)", borderRadius: 12, padding: 4, gap: 2, marginBottom: 16, border: "1px solid var(--glass-border-subtle)" }}>
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 9, border: "none", cursor: "pointer", fontSize: 12.5, fontWeight: 600, letterSpacing: "-0.01em", background: tab === t.key ? "var(--glass-bg)" : "transparent", color: tab === t.key ? "var(--text)" : "var(--text3)", boxShadow: tab === t.key ? "var(--glass-shadow-card)" : "none", transition: "all 0.2s var(--ease-spring)" }}>
              <Icon n={t.icon} s={13} />
              {t.label}
              {t.badge ? <span style={{ background: "var(--blue)", color: "#fff", fontSize: 9, fontWeight: 800, padding: "1px 5px", borderRadius: 20, lineHeight: 1.4 }}>{t.badge}</span> : null}
            </button>
          ))}
        </div>

        {loading && tab !== "kudos" && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "48px 0", color: "var(--text4)", fontSize: 13 }}>
            <div style={{ animation: "spin 1s linear infinite", display: "flex" }}><Icon n="loader" s={16} /></div>
            Carregando…
          </div>
        )}

        {/* ════════ OVERVIEW ════════ */}
        {tab === "overview" && !loading && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 10, marginBottom: 14 }}>
              <KpiCard icon="users"       label="Online agora"     val={online}                  color="var(--green)"  sub={`${onlinePct}% do time`} />
              <KpiCard icon="zap"         label="Engajamento"      val={`${engScore}%`}          color="var(--blue)"   />
              <KpiCard icon="check-circle" label="Tarefas feitas"  val={taskDone}                color="var(--purple)" sub={`de ${tasks.length}`} />
              <KpiCard icon="alert-circle" label="Urgentes"        val={taskUrgent}              color="var(--red)"    />
              <KpiCard icon="award"        label="Kudos este mês"  val={monthKudos.length}       color="var(--orange)" />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 12 }}>
              {/* Status panel */}
              <div className="panel">
                <div className="panel-head">
                  <span className="panel-title">Status da Equipe</span>
                  <span className="panel-sub">{team.length} membros</span>
                </div>
                <div className="panel-divider" />
                <div style={{ display: "flex", alignItems: "center", gap: 24, padding: "16px 20px 14px" }}>
                  {/* Gauge */}
                  <div style={{ position: "relative", width: 84, height: 84, flexShrink: 0 }}>
                    <svg viewBox="0 0 84 84">
                      <circle cx="42" cy="42" r="34" fill="none" stroke="var(--surface-inset)" strokeWidth="8" />
                      <circle cx="42" cy="42" r="34" fill="none" stroke="var(--green)" strokeWidth="8"
                        strokeDasharray={`${2 * Math.PI * 34}`}
                        strokeDashoffset={`${2 * Math.PI * 34 * (1 - onlinePct / 100)}`}
                        strokeLinecap="round"
                        transform="rotate(-90 42 42)"
                        style={{ transition: "stroke-dashoffset 0.9s var(--ease-spring)" }}
                      />
                    </svg>
                    <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                      <span style={{ fontSize: 18, fontWeight: 800, color: "var(--green)", letterSpacing: "-0.04em", lineHeight: 1 }}>{onlinePct}%</span>
                      <span style={{ fontSize: 8.5, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.04em" }}>online</span>
                    </div>
                  </div>
                  {/* Bars */}
                  <div style={{ flex: 1 }}>
                    {[
                      { label: "Online",  count: online,  color: "var(--green)"  },
                      { label: "Ausente", count: away,    color: "var(--orange)" },
                      { label: "Offline", count: offline, color: "var(--text4)"  },
                    ].map(row => (
                      <div key={row.label} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 9 }}>
                        <div style={{ width: 8, height: 8, borderRadius: "50%", background: row.color, flexShrink: 0 }} />
                        <span style={{ fontSize: 12.5, color: "var(--text2)", flex: 1 }}>{row.label}</span>
                        <div style={{ width: 80, height: 6, borderRadius: 3, background: "var(--surface-inset)", overflow: "hidden" }}>
                          <div style={{ height: "100%", width: team.length ? `${(row.count / team.length) * 100}%` : "0%", background: row.color, borderRadius: 3, transition: "width 0.8s var(--ease-spring)" }} />
                        </div>
                        <span style={{ fontSize: 13, fontWeight: 700, color: row.color, width: 22, textAlign: "right" }}>{row.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Online avatars */}
                <div className="panel-divider" style={{ margin: "0 20px" }} />
                <div style={{ padding: "10px 20px 14px" }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 8 }}>Online agora</div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                    {team.filter(m => m.status === "online").slice(0, 18).map(m => (
                      <div key={m.id} title={`${m.name} · ${m.role}`} style={{ position: "relative" }}>
                        <div style={{ width: 30, height: 30, borderRadius: "50%", background: m.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, color: "#fff" }}>{m.initials}</div>
                        <div style={{ position: "absolute", bottom: 0, right: 0, width: 9, height: 9, borderRadius: "50%", background: "var(--green)", border: "1.5px solid var(--glass-bg-heavy)" }} />
                      </div>
                    ))}
                    {online > 18 && <div style={{ width: 30, height: 30, borderRadius: "50%", background: "var(--surface-inset)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 700, color: "var(--text3)" }}>+{online - 18}</div>}
                    {online === 0 && <span style={{ fontSize: 12, color: "var(--text4)" }}>Ninguém online</span>}
                  </div>
                </div>
              </div>

              {/* Right col */}
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {/* Tasks */}
                <div className="panel">
                  <div className="panel-head">
                    <span className="panel-title">Tarefas</span>
                    <span className="panel-sub">{tasks.length} total</span>
                  </div>
                  <div className="panel-divider" />
                  <div style={{ padding: "12px 18px 14px" }}>
                    <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                      {[
                        { label: "Feitas",    count: taskDone,                              color: "var(--green)"  },
                        { label: "Andamento", count: taskInProg,                            color: "var(--blue)"   },
                        { label: "Pendentes", count: Math.max(0, tasks.length - taskDone - taskInProg), color: "var(--orange)" },
                      ].map(row => (
                        <div key={row.label} style={{ flex: 1, background: row.color + "14", borderRadius: 8, padding: "8px", textAlign: "center" }}>
                          <div style={{ fontSize: 20, fontWeight: 800, color: row.color, letterSpacing: "-0.04em", lineHeight: 1 }}>{Math.max(0, row.count)}</div>
                          <div style={{ fontSize: 9.5, color: row.color, fontWeight: 600, marginTop: 2, opacity: 0.85 }}>{row.label}</div>
                        </div>
                      ))}
                    </div>
                    {tasks.length > 0 && (
                      <div style={{ height: 6, borderRadius: 3, background: "var(--surface-inset)", overflow: "hidden", display: "flex" }}>
                        <div style={{ width: `${(taskDone / tasks.length) * 100}%`, background: "var(--green)", transition: "width 0.8s var(--ease-spring)" }} />
                        <div style={{ width: `${(taskInProg / tasks.length) * 100}%`, background: "var(--blue)", transition: "width 0.8s var(--ease-spring)" }} />
                      </div>
                    )}
                    {taskUrgent > 0 && (
                      <div style={{ marginTop: 10, display: "flex", alignItems: "center", gap: 6, background: "var(--red-tint)", borderRadius: 8, padding: "7px 10px", fontSize: 12, color: "var(--red)", fontWeight: 600 }}>
                        <Icon n="alert-circle" s={12} /> {taskUrgent} tarefa{taskUrgent !== 1 ? "s urgentes" : " urgente"} em aberto
                      </div>
                    )}
                  </div>
                </div>

                {/* Recent kudos */}
                <div className="panel" style={{ flex: 1 }}>
                  <div className="panel-head">
                    <span className="panel-title">Reconhecimentos</span>
                    <button className="btn btn-secondary btn-sm" style={{ marginLeft: "auto", padding: "4px 8px" }} onClick={() => setKudosModal(true)}>
                      <Icon n="plus" s={12} />
                    </button>
                  </div>
                  <div className="panel-divider" />
                  {kudos.length === 0 ? (
                    <div style={{ padding: "16px 18px", fontSize: 12.5, color: "var(--text4)", textAlign: "center", lineHeight: 1.5 }}>
                      Nenhum kudos ainda.<br />Seja o primeiro a reconhecer alguém!
                    </div>
                  ) : kudos.slice(0, 3).map((k, i) => {
                    const cat = KUDOS_CATEGORIES.find(c => c.value === k.category);
                    return (
                      <div key={k.id} style={{ padding: "10px 18px", borderBottom: i < Math.min(kudos.length, 3) - 1 ? "1px solid var(--divider-subtle)" : "none", transition: "background 0.15s" }}
                        onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
                        onMouseLeave={e => (e.currentTarget.style.background = "")}>
                        <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 3 }}>
                          <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text2)" }}>{k.fromName.split(" ")[0]}</span>
                          <div style={{ color: "var(--text4)", display: "flex" }}><Icon n="trending-up" s={11} /></div>
                          <span style={{ fontSize: 12, fontWeight: 700, color: "var(--blue)" }}>{k.toName.split(" ")[0]}</span>
                          {cat && <span style={{ display: "inline-flex", alignItems: "center", gap: 3, fontSize: 10, fontWeight: 700, padding: "1px 6px", borderRadius: 20, background: "var(--blue-tint)", color: "var(--blue)" }}><Icon n={cat.icon} s={9} /> {cat.label}</span>}
                          <span style={{ marginLeft: "auto", fontSize: 10.5, color: "var(--text4)" }}>{fmtRel(k.createdAt)}</span>
                        </div>
                        <div style={{ fontSize: 12.5, color: "var(--text3)", lineHeight: 1.4, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>{k.message}</div>
                      </div>
                    );
                  })}
                  {kudos.length > 3 && (
                    <button onClick={() => setTab("kudos")} style={{ display: "block", width: "100%", padding: "9px 18px", background: "none", border: "none", borderTop: "1px solid var(--divider-subtle)", cursor: "pointer", fontSize: 12.5, color: "var(--blue)", fontWeight: 600, textAlign: "left", transition: "background 0.15s" }}
                      onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
                      onMouseLeave={e => (e.currentTarget.style.background = "")}>
                      Ver todos os {kudos.length} kudos
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Activity */}
            {activity.length > 0 && (
              <div className="panel" style={{ marginTop: 12 }}>
                <div className="panel-head"><span className="panel-title">Atividade Recente</span></div>
                <div className="panel-divider" />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                  {activity.slice(0, 10).map((a) => (
                    <div key={a.id} style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: "9px 18px", borderBottom: "1px solid var(--divider-subtle)", transition: "background 0.15s" }}
                      onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
                      onMouseLeave={e => (e.currentTarget.style.background = "")}>
                      <div style={{ width: 7, height: 7, borderRadius: "50%", background: a.dotColor ?? "var(--blue)", marginTop: 5, flexShrink: 0 }} />
                      <span style={{ flex: 1, fontSize: 12.5, color: "var(--text2)", lineHeight: 1.4 }}>{a.text}</span>
                      <span style={{ fontSize: 10.5, color: "var(--text4)", whiteSpace: "nowrap", flexShrink: 0 }}>{a.time}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ════════ KUDOS ════════ */}
        {tab === "kudos" && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 264px", gap: 12 }}>
              <div>
                {/* Search + actions */}
                <div style={{ display: "flex", gap: 10, marginBottom: 12, alignItems: "center" }}>
                  <div style={{ position: "relative", flex: 1, maxWidth: 300 }}>
                    <div style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--text4)", pointerEvents: "none", display: "flex" }}>
                      <Icon n="search" s={13} />
                    </div>
                    <input className="mf-input" placeholder="Buscar kudos…" value={ksearch} onChange={e => setKsearch(e.target.value)} style={{ paddingLeft: 34 }} />
                  </div>
                  <span style={{ fontSize: 12, color: "var(--text4)", whiteSpace: "nowrap" }}>{filteredKudos.length} item{filteredKudos.length !== 1 ? "s" : ""}</span>
                  <button className="btn btn-primary btn-sm" style={{ marginLeft: "auto" }} onClick={() => setKudosModal(true)}>
                    <Icon n="plus" s={13} /> Dar Kudos
                  </button>
                </div>

                {filteredKudos.length === 0 ? (
                  <div className="panel" style={{ padding: "56px 32px", textAlign: "center" }}>
                    <div style={{ width: 52, height: 52, borderRadius: "50%", background: "var(--orange-tint)", color: "var(--orange)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                      <Icon n="award" s={24} />
                    </div>
                    <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text2)", marginBottom: 6 }}>
                      {ksearch ? "Nenhum resultado" : "Nenhum kudos ainda"}
                    </div>
                    <div style={{ fontSize: 13, color: "var(--text4)", marginBottom: 20 }}>Reconheça o trabalho incrível da equipe!</div>
                    {!ksearch && <button className="btn btn-primary btn-sm" onClick={() => setKudosModal(true)}><Icon n="plus" s={13} /> Dar o primeiro Kudos</button>}
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {filteredKudos.map(k => (
                      <KudosCard key={k.id} k={k} canDelete={isHR || k.fromId === meId} meId={meId} onDelete={deleteKudos} onReact={reactKudos} />
                    ))}
                  </div>
                )}
              </div>

              {/* Sidebar */}
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {/* Top recognized */}
                <div className="panel">
                  <div className="panel-head">
                    <span className="panel-title">Top Reconhecidos</span>
                    <span className="panel-sub">este mês</span>
                  </div>
                  <div className="panel-divider" />
                  <div style={{ padding: "8px 16px 12px" }}>
                    {topArr.length === 0 && <div style={{ fontSize: 12, color: "var(--text4)", textAlign: "center", padding: "12px 0" }}>Nenhum kudos este mês</div>}
                    {topArr.map((m, i) => (
                      <div key={m.name} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderBottom: i < topArr.length - 1 ? "1px solid var(--divider-subtle)" : "none" }}>
                        <div style={{ width: 18, textAlign: "center", flexShrink: 0 }}>
                          {i === 0 ? <div style={{ width: 18, height: 18, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--orange)" }}><Icon n="star" s={14} w={2} /></div>
                           : i === 1 ? <div style={{ width: 18, height: 18, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text3)" }}><Icon n="star" s={13} /></div>
                           : <span style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)" }}>{i + 1}</span>}
                        </div>
                        <div style={{ width: 26, height: 26, borderRadius: "50%", background: m.gradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 700, color: "#fff", flexShrink: 0 }}>{m.initials}</div>
                        <span style={{ flex: 1, fontSize: 12.5, fontWeight: 600, color: "var(--text2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</span>
                        <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 7px", borderRadius: 20, background: "var(--orange-tint)", color: "var(--orange)" }}>×{m.count}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Stats */}
                <div className="panel">
                  <div className="panel-head"><span className="panel-title">Estatísticas</span></div>
                  <div className="panel-divider" />
                  <div style={{ padding: "4px 0 8px" }}>
                    {[
                      { label: "Total de kudos",       val: kudos.length,                          color: "var(--blue)"   },
                      { label: "Este mês",             val: monthKudos.length,                     color: "var(--orange)" },
                      { label: "Membros reconhecidos", val: new Set(kudos.map(k => k.toId)).size,  color: "var(--green)"  },
                      { label: "Membros que enviaram", val: new Set(kudos.map(k => k.fromId)).size,color: "var(--purple)" },
                    ].map(s => (
                      <div key={s.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "9px 16px", borderBottom: "1px solid var(--divider-subtle)" }}>
                        <span style={{ fontSize: 12.5, color: "var(--text3)" }}>{s.label}</span>
                        <span style={{ fontSize: 15, fontWeight: 800, color: s.color, letterSpacing: "-0.03em" }}>{s.val}</span>
                      </div>
                    ))}
                    {isHR && kudos.length > 0 && (
                      <div style={{ padding: "10px 16px 4px" }}>
                        <button onClick={() => { if (window.confirm("Remover todos os kudos? Esta ação é irreversível.")) { setKudos([]); showToast("Todos os kudos removidos."); } }} style={{ width: "100%", background: "none", border: "1px solid var(--divider)", borderRadius: 8, padding: "7px 0", fontSize: 12, fontWeight: 600, color: "var(--red)", cursor: "pointer", transition: "all 0.15s", display: "flex", alignItems: "center", justifyContent: "center", gap: 6 }}
                          onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = "var(--red-tint)"; }}
                          onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = "none"; }}>
                          <Icon n="trash-2" s={12} /> Limpar todos
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ════════ EQUIPE ════════ */}
        {tab === "equipe" && !loading && (
          <div>
            <div className="panel" style={{ marginBottom: 12 }}>
              <div className="panel-head">
                <span className="panel-title">Presença por Departamento</span>
                <span className="panel-sub">ao vivo</span>
              </div>
              <div className="panel-divider" />
              <div style={{ padding: "14px 20px 16px" }}>
                {deptArr.map(([dept, data]) => {
                  const pct = data.total > 0 ? Math.round((data.online / data.total) * 100) : 0;
                  const color = deptCol(dept);
                  const bar = pct >= 70 ? "var(--green)" : pct >= 40 ? "var(--orange)" : "var(--red)";
                  return (
                    <div key={dept} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
                      <div style={{ width: 9, height: 9, borderRadius: "50%", background: color, flexShrink: 0 }} />
                      <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text2)", width: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{dept}</span>
                      <div style={{ flex: 1, height: 7, borderRadius: 4, background: "var(--surface-inset)", overflow: "hidden" }}>
                        <div style={{ height: "100%", width: `${pct}%`, background: bar, borderRadius: 4, transition: "width 0.8s var(--ease-spring)" }} />
                      </div>
                      <span style={{ fontSize: 12, fontWeight: 700, color: bar, width: 34, textAlign: "right" }}>{pct}%</span>
                      <span style={{ fontSize: 11, color: "var(--text4)", width: 48, textAlign: "right" }}>{data.online}/{data.total}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">Membros</span>
                <span className="panel-sub">{team.length}</span>
              </div>
              <div className="panel-divider" />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))" }}>
                {[...team].sort((a, b) => ({ online: 0, away: 1, offline: 2 }[a.status] ?? 2) - ({ online: 0, away: 1, offline: 2 }[b.status] ?? 2) || a.name.localeCompare(b.name)).map((m, i) => (
                  <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderBottom: "1px solid var(--divider-subtle)", transition: "background 0.15s", animation: `fadeUp 0.25s var(--ease-spring) ${Math.min(i, 10) * 20}ms both` }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "")}>
                    <div style={{ position: "relative", flexShrink: 0 }}>
                      <div style={{ width: 32, height: 32, borderRadius: "50%", background: m.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700, color: "#fff" }}>{m.initials}</div>
                      <div style={{ position: "absolute", bottom: 0, right: 0, width: 9, height: 9, borderRadius: "50%", background: m.status === "online" ? "var(--green)" : m.status === "away" ? "var(--orange)" : "var(--text4)", border: "1.5px solid var(--glass-bg-heavy)" }} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.name}</div>
                      <div style={{ fontSize: 11, color: "var(--text4)", marginTop: 1 }}>{m.dept}</div>
                    </div>
                    <span style={{ fontSize: 10.5, fontWeight: 600, padding: "2px 7px", borderRadius: 20, flexShrink: 0, background: m.status === "online" ? "var(--green-tint)" : m.status === "away" ? "var(--orange-tint)" : "var(--surface-inset)", color: m.status === "online" ? "var(--green)" : m.status === "away" ? "var(--orange)" : "var(--text4)" }}>
                      {m.status === "online" ? "Online" : m.status === "away" ? "Ausente" : "Offline"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ════════ EVENTOS ════════ */}
        {tab === "eventos" && (
          <div>
            {loading ? (
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "48px 0", color: "var(--text4)", fontSize: 13 }}>
                <div style={{ animation: "spin 1s linear infinite", display: "flex" }}><Icon n="loader" s={16} /></div>
                Carregando eventos…
              </div>
            ) : events.length === 0 ? (
              <div className="panel" style={{ padding: "56px 32px", textAlign: "center" }}>
                <div style={{ width: 52, height: 52, borderRadius: "50%", background: "var(--blue-tint)", color: "var(--blue)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                  <Icon n="calendar" s={24} />
                </div>
                <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text2)", marginBottom: 6 }}>Nenhum evento próximo</div>
                <div style={{ fontSize: 13, color: "var(--text4)" }}>Adicione eventos no Calendário para aparecerem aqui.</div>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
                {events.map((ev, i) => {
                  const color   = ev.color ?? "var(--blue)";
                  const today   = new Date().toISOString().slice(0, 10);
                  const tomorrow = new Date(Date.now() + 86400_000).toISOString().slice(0, 10);
                  const isToday = ev.date === today;
                  const isTomorrow = ev.date === tomorrow;
                  return (
                    <div key={ev.id} className="panel" style={{ padding: 0, overflow: "hidden", animation: `fadeUp 0.3s var(--ease-spring) ${i * 25}ms both` }}>
                      <div style={{ height: 4, background: color }} />
                      <div style={{ padding: "14px 16px" }}>
                        <div style={{ fontSize: 14, fontWeight: 700, color: "var(--text)", letterSpacing: "-0.02em", marginBottom: ev.description ? 4 : 8 }}>{ev.title}</div>
                        {ev.description && <div style={{ fontSize: 12.5, color: "var(--text3)", marginBottom: 8, lineHeight: 1.4 }}>{ev.description}</div>}
                        <div style={{ display: "flex", alignItems: "center", gap: 7, flexWrap: "wrap" }}>
                          <span style={{ fontSize: 11, fontWeight: 700, padding: "2px 8px", borderRadius: 20, background: color + "18", color }}>{ev.type === "meeting" ? "Reunião" : "Evento"}</span>
                          <span style={{ fontSize: 12, color: "var(--text3)" }}>{fmtDate(ev.date)}</span>
                          {ev.time && <span style={{ fontSize: 11.5, color: "var(--text4)" }}>{ev.time}</span>}
                          {isToday && <span style={{ fontSize: 10, fontWeight: 800, padding: "2px 8px", borderRadius: 20, background: "var(--green-tint)", color: "var(--green)", textTransform: "uppercase", letterSpacing: "0.04em" }}>Hoje</span>}
                          {isTomorrow && <span style={{ fontSize: 10, fontWeight: 800, padding: "2px 8px", borderRadius: 20, background: "var(--orange-tint)", color: "var(--orange)", textTransform: "uppercase", letterSpacing: "0.04em" }}>Amanhã</span>}
                        </div>
                        {ev.attendees && ev.attendees.length > 0 && (
                          <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 2 }}>
                            {ev.attendees.slice(0, 7).map(a => (
                              <div key={a.id} title={a.name} style={{ width: 22, height: 22, borderRadius: "50%", background: a.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, fontWeight: 700, color: "#fff", border: "1.5px solid var(--glass-bg-heavy)", marginLeft: -4 }}>{a.initials}</div>
                            ))}
                            {ev.attendees.length > 7 && <span style={{ fontSize: 10.5, color: "var(--text4)", marginLeft: 6 }}>+{ev.attendees.length - 7}</span>}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ════════ SAÚDE ════════ */}
        {tab === "saude" && !loading && (
          <div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 10, marginBottom: 14 }}>
              <KpiCard icon="users"       label="Ativos"          val={active.length}   color="var(--green)"  />
              <KpiCard icon="clock"       label="Sem cargo"       val={pending.length}  color="var(--orange)" />
              <KpiCard icon="ban"         label="Suspensos"       val={suspended.length}color="var(--red)"    />
              <KpiCard icon="trending-up" label="Online agora"    val={`${onlinePct}%`} color="var(--blue)"   sub={`${online} de ${team.length}`} />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
              {/* Health indicators */}
              <div className="panel">
                <div className="panel-head"><span className="panel-title">Indicadores de Saúde</span></div>
                <div className="panel-divider" />
                <div style={{ padding: "4px 0 8px" }}>
                  {[
                    { label: "Presença média",          val: `${onlinePct}%`,  color: onlinePct >= 70 ? "var(--green)" : onlinePct >= 40 ? "var(--orange)" : "var(--red)",   icon: "users" },
                    { label: "Membros sem cargo",       val: pending.length,   color: pending.length > 2 ? "var(--red)" : pending.length > 0 ? "var(--orange)" : "var(--green)", icon: "alert-circle" },
                    { label: "Contas suspensas",        val: suspended.length, color: suspended.length > 0 ? "var(--red)" : "var(--green)",   icon: "ban" },
                    { label: "Kudos este mês",          val: monthKudos.length,color: monthKudos.length >= 5 ? "var(--green)" : monthKudos.length > 0 ? "var(--orange)" : "var(--red)", icon: "award" },
                    { label: "Urgentes em aberto",      val: taskUrgent,       color: taskUrgent > 3 ? "var(--red)" : taskUrgent > 0 ? "var(--orange)" : "var(--green)", icon: "zap" },
                    { label: "Taxa de conclusão",       val: `${tasks.length > 0 ? Math.round((taskDone / tasks.length) * 100) : 0}%`, color: tasks.length > 0 && taskDone / tasks.length >= 0.7 ? "var(--green)" : "var(--orange)", icon: "check-circle" },
                  ].map((item, i) => (
                    <div key={item.label} style={{ display: "flex", alignItems: "center", gap: 12, padding: "10px 20px", borderBottom: "1px solid var(--divider-subtle)", animation: `fadeUp 0.3s var(--ease-spring) ${i * 25}ms both` }}>
                      <div style={{ width: 32, height: 32, borderRadius: 8, background: item.color + "18", color: item.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        <Icon n={item.icon} s={14} />
                      </div>
                      <span style={{ flex: 1, fontSize: 13, color: "var(--text2)" }}>{item.label}</span>
                      <span style={{ fontSize: 17, fontWeight: 800, color: item.color, letterSpacing: "-0.04em" }}>{item.val}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Pending onboarding */}
              <div className="panel">
                <div className="panel-head">
                  <div>
                    <div className="panel-title">Onboarding Pendente</div>
                    <div className="panel-sub">sem cargo atribuído</div>
                  </div>
                  {pending.length > 0 && <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20, background: "var(--red-tint)", color: "var(--red)" }}>{pending.length}</span>}
                </div>
                <div className="panel-divider" />
                {pending.length === 0 ? (
                  <div style={{ padding: "24px", textAlign: "center" }}>
                    <div style={{ width: 44, height: 44, borderRadius: "50%", background: "var(--green-tint)", color: "var(--green)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 10px" }}>
                      <Icon n="check-circle" s={22} />
                    </div>
                    <div style={{ fontSize: 13, color: "var(--text4)" }}>Nenhum membro aguardando onboarding</div>
                  </div>
                ) : pending.slice(0, 6).map((u, i) => (
                  <div key={u.id} className="project-row" style={{ animation: `fadeUp 0.3s var(--ease-spring) ${i * 25}ms both`, gap: 10, padding: "11px 18px" }}>
                    <div style={{ width: 34, height: 34, borderRadius: "50%", background: u.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, fontWeight: 700, color: "#fff", flexShrink: 0 }}>{u.initials}</div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>{u.name}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text4)", marginTop: 2 }}>{u.email}</div>
                    </div>
                    <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 20, background: "var(--orange-tint)", color: "var(--orange)", flexShrink: 0 }}>Pendente</span>
                  </div>
                ))}

                {suspended.length > 0 && (
                  <>
                    <div className="panel-divider" style={{ margin: "0 18px" }} />
                    <div style={{ padding: "10px 18px 14px" }}>
                      <div style={{ fontSize: 11, fontWeight: 700, color: "var(--red)", marginBottom: 8, display: "flex", alignItems: "center", gap: 6 }}>
                        <Icon n="ban" s={11} /> Contas Suspensas ({suspended.length})
                      </div>
                      {suspended.slice(0, 4).map(u => (
                        <div key={u.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "4px 0", fontSize: 12.5, color: "var(--text2)" }}>
                          <div style={{ width: 22, height: 22, borderRadius: "50%", background: u.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, fontWeight: 700, color: "#fff", flexShrink: 0 }}>{u.initials}</div>
                          {u.name}
                        </div>
                      ))}
                      {suspended.length > 4 && <div style={{ fontSize: 11, color: "var(--red)", marginTop: 4 }}>+{suspended.length - 4} mais</div>}
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <KudosModal
        open={kudosModal}
        onClose={() => setKudosModal(false)}
        onSave={createKudos}
        members={allUsers.filter(u => u.accountStatus === "active")}
        meId={meId}
      />
    </>
  );
}