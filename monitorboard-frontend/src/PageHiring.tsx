/**
 * PageHiring.tsx — Recrutamento & Análise de Equipe
 * Classes CSS exclusivas do App.css: panel, mf-input, btn, f-tab, sec-head, modal-*, etc.
 * Apenas SVG inline — zero emojis. Animações via fadeUp / pageEnter do App.css.
 */

import React, { useState, useEffect, useCallback } from "react";
import { type ApiUser, usersApi } from "./api";

// ─── SVG Icon ─────────────────────────────────────────────────────────────────
function Icon({ n, s = 15, w = 1.5 }: { n: string; s?: number; w?: number }) {
  const d: Record<string, React.ReactElement> = {
    users:         <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    "bar-chart-2": <><path d="M18 20V10M12 20V4M6 20v-6"/></>,
    "pie-chart":   <><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></>,
    "alert-tri":   <><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></>,
    "alert-circle":<><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>,
    info:          <><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></>,
    check:         <><polyline points="20 6 9 17 5 12"/></>,
    "check-circle":<><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></>,
    ban:           <><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></>,
    clock:         <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
    star:          <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
    "trending-up": <><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></>,
    shield:        <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
    "chevron-down":<><polyline points="6 9 12 15 18 9"/></>,
    loader:        <><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="4.93" y1="4.93" x2="7.76" y2="7.76"/><line x1="16.24" y1="16.24" x2="19.07" y2="19.07"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><line x1="4.93" y1="19.07" x2="7.76" y2="16.24"/><line x1="16.24" y1="7.76" x2="19.07" y2="4.93"/></>,
    search:        <><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
    "refresh-cw":  <><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></>,
  };
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"
      style={{ flexShrink: 0, display: "block" }}>
      {d[n] ?? null}
    </svg>
  );
}

// ─── Constants ────────────────────────────────────────────────────────────────
const ROLE_LABELS: Record<string, string> = {
  owner:"Owner", admin:"Admin", manager:"Manager", tech_lead:"Tech Lead",
  team_lead:"Team Lead", hr:"RH", recruiter:"Recrutamento", finance:"Financeiro",
  legal:"Jurídico", senior_dev:"Senior Dev", senior_designer:"Senior Design",
  senior_pm:"Senior PM", devops:"DevOps", data_analyst:"Data Analyst",
  qa_engineer:"QA", employee:"Funcionário", junior_dev:"Junior Dev",
  junior_designer:"Junior Design", junior_pm:"Junior PM", intern:"Estagiário",
  pending:"Sem cargo",
};
const ROLE_COLORS: Record<string, string> = {
  owner:"#1d1d1f", admin:"var(--blue)", manager:"var(--orange)", tech_lead:"var(--indigo)",
  team_lead:"var(--green)", hr:"var(--purple)", recruiter:"var(--teal)", finance:"var(--green)",
  legal:"var(--red)", senior_dev:"var(--teal)", senior_designer:"var(--purple)",
  senior_pm:"var(--orange)", devops:"var(--red)", data_analyst:"var(--blue)",
  qa_engineer:"var(--indigo)", employee:"var(--green)", junior_dev:"var(--teal)",
  junior_designer:"var(--purple)", junior_pm:"var(--orange)", intern:"var(--text3)",
  pending:"var(--text4)",
};
const SENIOR_ROLES = ["owner","admin","manager","tech_lead","team_lead","senior_dev","senior_designer","senior_pm","hr","recruiter","finance","legal","data_analyst","devops","qa_engineer"];
const JUNIOR_ROLES = ["junior_dev","junior_designer","junior_pm","employee","intern"];
const LEADER_ROLES = ["owner","admin","manager","tech_lead","team_lead","hr"];
const DEPT_IDEALS: Record<string, { min: number; roles: string[] }> = {
  "Engenharia":  { min: 3, roles: ["senior_dev","junior_dev","tech_lead","devops","qa_engineer"] },
  "Engineering": { min: 3, roles: ["senior_dev","junior_dev","tech_lead","devops","qa_engineer"] },
  "Produto":     { min: 2, roles: ["senior_pm","junior_pm","manager"] },
  "Product":     { min: 2, roles: ["senior_pm","junior_pm","manager"] },
  "Design":      { min: 1, roles: ["senior_designer","junior_designer"] },
  "RH":          { min: 1, roles: ["hr","recruiter"] },
  "Dados":       { min: 1, roles: ["data_analyst"] },
  "Data":        { min: 1, roles: ["data_analyst"] },
  "Infra":       { min: 1, roles: ["devops"] },
  "Financeiro":  { min: 1, roles: ["finance"] },
  "Jurídico":    { min: 1, roles: ["legal"] },
};

function fmtDate(iso: string) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
}
function fmtRel(iso: string) {
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  if (d === 0) return "Hoje"; if (d === 1) return "Ontem";
  if (d < 30) return `${d}d`; return `${Math.floor(d / 30)}m atrás`;
}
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

// ─── Micro-components ─────────────────────────────────────────────────────────
function KpiCard({ icon, label, val, sub, color, urgent }: {
  icon: string; label: string; val: number | string;
  sub?: string; color: string; urgent?: boolean;
}) {
  return (
    <div className="panel" style={{ padding: "16px 18px", borderTop: `3px solid ${urgent ? color : "transparent"}` }}>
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

function Av({ u, size = 34 }: { u: ApiUser; size?: number }) {
  return (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <div style={{ width: size, height: size, borderRadius: "50%", background: u.avatarGradient ?? "var(--blue)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: size * 0.33, fontWeight: 700, color: "#fff", boxShadow: "inset 0 1px 0 rgba(255,255,255,0.25)" }}>
        {u.initials}
      </div>
      <div style={{ position: "absolute", bottom: 1, right: 1, width: size * 0.27, height: size * 0.27, borderRadius: "50%", border: "1.5px solid var(--glass-bg-heavy)", background: u.status === "online" ? "var(--green)" : u.status === "away" ? "var(--orange)" : "var(--text4)" }} />
    </div>
  );
}

function RolePill({ role }: { role: string }) {
  const c = ROLE_COLORS[role] ?? "var(--text3)";
  return <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 9px", borderRadius: 20, background: c + "18", color: c, display: "inline-block" }}>{ROLE_LABELS[role] ?? role}</span>;
}

function Bar({ pct, color }: { pct: number; color: string }) {
  return (
    <div style={{ flex: 1, height: 6, borderRadius: 3, background: "var(--surface-inset)", overflow: "hidden" }}>
      <div style={{ height: "100%", width: `${Math.min(100, Math.max(0, pct))}%`, background: color, borderRadius: 3, transition: "width 0.8s var(--ease-spring)" }} />
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
type HTab = "visao" | "gaps" | "membros" | "relatorio";
export interface PageHiringProps { canManage?: boolean }

export function PageHiring({ canManage: _c = false }: PageHiringProps) {
  const [users,      setUsers]      = useState<ApiUser[]>([]);
  const [loading,    setLoading]    = useState(true);
  const [tab,        setTab]        = useState<HTab>("visao");
  const [search,     setSearch]     = useState("");
  const [deptFilter, setDeptFilter] = useState("all");
  const [openDept,   setOpenDept]   = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await usersApi.list(200);
      setUsers(Array.isArray(data) ? data : (data as any)?.data ?? []);
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  // ── Derived ──────────────────────────────────────────────────────────────
  const active    = users.filter(u => u.accountStatus === "active");
  const suspended = users.filter(u => u.accountStatus === "suspended");
  const pending   = users.filter(u => u.roleName === "pending" && u.accountStatus !== "deleted");
  const deleted   = users.filter(u => u.accountStatus === "deleted");

  const deptMap: Record<string, ApiUser[]> = {};
  active.forEach(u => { const k = u.dept || "Sem departamento"; (deptMap[k] = deptMap[k] ?? []).push(u); });
  const depts    = Object.entries(deptMap).sort((a, b) => b[1].length - a[1].length);
  const maxDept  = depts[0]?.[1].length ?? 1;
  const deptNames = depts.map(([k]) => k);

  const seniors = active.filter(u => SENIOR_ROLES.includes(u.roleName)).length;
  const juniors = active.filter(u => JUNIOR_ROLES.includes(u.roleName)).length;
  const leaders = active.filter(u => LEADER_ROLES.includes(u.roleName)).length;
  const mid     = Math.max(0, active.length - seniors - juniors);

  const roleMap: Record<string, number> = {};
  active.forEach(u => { roleMap[u.roleName] = (roleMap[u.roleName] ?? 0) + 1; });
  const roleEntries = Object.entries(roleMap).sort((a, b) => b[1] - a[1]);

  // Gaps
  type Gap = { dept: string; issue: string; detail: string; sev: "high" | "medium" | "low"; have: number; need: number };
  const gaps: Gap[] = [];
  for (const [dept, ideal] of Object.entries(DEPT_IDEALS)) {
    const ms = deptMap[dept] ?? [];
    if (ms.length === 0) { gaps.push({ dept, issue: `${dept} sem membros`, detail: `Mínimo recomendado: ${ideal.min}`, sev: "high", have: 0, need: ideal.min }); continue; }
    if (ms.length < ideal.min) gaps.push({ dept, issue: `${dept} abaixo do mínimo`, detail: `${ms.length}/${ideal.min} — faltam ${ideal.min - ms.length}`, sev: ms.length === 1 ? "medium" : "high", have: ms.length, need: ideal.min });
    if (!ms.some(m => LEADER_ROLES.includes(m.roleName))) gaps.push({ dept, issue: `${dept} sem liderança`, detail: "Nenhum cargo de liderança encontrado", sev: "high", have: 0, need: 1 });
    const existing = new Set(ms.map(m => m.roleName));
    const missing  = ideal.roles.filter(r => !existing.has(r));
    if (missing.length > 0 && missing.length <= 3) gaps.push({ dept, issue: `Cargos ausentes em ${dept}`, detail: missing.map(r => ROLE_LABELS[r] ?? r).join(", "), sev: "medium", have: ideal.roles.length - missing.length, need: ideal.roles.length });
  }
  if (pending.length >= 3) gaps.push({ dept: "Geral", issue: `${pending.length} membros sem cargo`, detail: "roleName=pending — atribuir urgente", sev: "high", have: 0, need: pending.length });
  if (juniors > seniors * 2 && active.length > 4) gaps.push({ dept: "Geral", issue: "Alta proporção de júniores", detail: `${juniors} júniores / ${seniors} sêniores`, sev: "medium", have: seniors, need: juniors });
  gaps.sort((a, b) => ({ high: 0, medium: 1, low: 2 }[a.sev] - { high: 0, medium: 1, low: 2 }[b.sev]));

  // Join history 12m
  const months12 = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - (11 - i));
    return { label: d.toLocaleDateString("pt-BR", { month: "short" }), count: users.filter(u => { const j = new Date(u.createdAt); return j.getMonth() === d.getMonth() && j.getFullYear() === d.getFullYear(); }).length };
  });
  const maxJoins = Math.max(...months12.map(m => m.count), 1);

  const thirtyAgo   = new Date(Date.now() - 30 * 86400_000);
  const recentJoins = active.filter(u => new Date(u.createdAt) > thirtyAgo).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const filtered = active.filter(u => {
    const q = search.toLowerCase();
    return (deptFilter === "all" || u.dept === deptFilter) && (!q || u.name.toLowerCase().includes(q) || (u.email ?? "").toLowerCase().includes(q) || (u.dept ?? "").toLowerCase().includes(q) || u.roleName.toLowerCase().includes(q));
  });

  const TABS: { key: HTab; label: string; icon: string; badge?: number }[] = [
    { key: "visao",     label: "Visão Geral",  icon: "bar-chart-2" },
    { key: "gaps",      label: "Necessidades", icon: "alert-tri",  badge: gaps.filter(g => g.sev === "high").length || undefined },
    { key: "membros",   label: "Membros",      icon: "users" },
    { key: "relatorio", label: "Relatório",    icon: "pie-chart" },
  ];

  const SEV = { high: { label: "Crítico", color: "var(--red)", icon: "alert-circle" as const }, medium: { label: "Moderado", color: "var(--orange)", icon: "alert-tri" as const }, low: { label: "Baixo", color: "var(--blue)", icon: "info" as const } };

  return (
    <div>
      {/* ── Header ── */}
      <div className="sec-head">
        <span className="sec-title">Recrutamento & Equipe</span>
        <span className="sec-count">{active.length} membros ativos</span>
        {gaps.filter(g => g.sev === "high").length > 0 && (
          <span style={{ marginLeft: 6, display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20, background: "var(--red-tint)", color: "var(--red)" }}>
            <Icon n="alert-circle" s={11} /> {gaps.filter(g => g.sev === "high").length} alertas críticos
          </span>
        )}
        <button className="btn btn-secondary btn-sm" style={{ marginLeft: "auto" }} onClick={load}>
          <Icon n="refresh-cw" s={12} /> Atualizar
        </button>
      </div>

      {/* ── Tabs ── */}
      <div style={{ display: "inline-flex", background: "var(--surface-inset)", borderRadius: 12, padding: 4, gap: 2, marginBottom: 16, border: "1px solid var(--glass-border-subtle)" }}>
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 14px", borderRadius: 9, border: "none", cursor: "pointer", fontSize: 12.5, fontWeight: 600, letterSpacing: "-0.01em", background: tab === t.key ? "var(--glass-bg)" : "transparent", color: tab === t.key ? "var(--text)" : "var(--text3)", boxShadow: tab === t.key ? "var(--glass-shadow-card)" : "none", transition: "all 0.2s var(--ease-spring)" }}>
            <Icon n={t.icon} s={13} />
            {t.label}
            {t.badge ? <span style={{ background: "var(--red)", color: "#fff", fontSize: 9, fontWeight: 800, padding: "1px 5px", borderRadius: 20, lineHeight: 1.4 }}>{t.badge}</span> : null}
          </button>
        ))}
      </div>

      {/* ── Loading ── */}
      {loading && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 10, padding: "56px 0", color: "var(--text4)", fontSize: 13 }}>
          <div style={{ animation: "spin 1s linear infinite", display: "flex" }}><Icon n="loader" s={16} /></div>
          Carregando dados da equipe…
        </div>
      )}

      {/* ════════ VISÃO GERAL ════════ */}
      {!loading && tab === "visao" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5,1fr)", gap: 10, marginBottom: 14 }}>
            <KpiCard icon="users"       label="Ativos"       val={active.length}      color="var(--green)"  sub={`${depts.length} departamentos`} />
            <KpiCard icon="clock"       label="Pendentes"    val={pending.length}     color="var(--orange)" sub="sem cargo" urgent={pending.length > 0} />
            <KpiCard icon="ban"         label="Suspensos"    val={suspended.length}   color="var(--red)"    urgent={suspended.length > 0} />
            <KpiCard icon="star"        label="Sêniores"     val={seniors}            color="var(--blue)"   sub={active.length ? `${Math.round(seniors/active.length*100)}% do time` : ""} />
            <KpiCard icon="trending-up" label="Entradas/30d" val={recentJoins.length} color="var(--purple)" />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1.4fr 1fr", gap: 12, marginBottom: 12 }}>
            {/* Dept */}
            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">Distribuição por Departamento</span>
                <span className="panel-sub">{active.length} pessoas</span>
              </div>
              <div className="panel-divider" />
              <div style={{ padding: "14px 20px 18px" }}>
                {depts.length === 0 && <p style={{ fontSize: 13, color: "var(--text4)", textAlign: "center", padding: "12px 0" }}>Nenhum membro ativo</p>}
                {depts.map(([dept, ms]) => {
                  const pct   = Math.round((ms.length / active.length) * 100);
                  const color = deptCol(dept);
                  const open  = openDept === dept;
                  return (
                    <div key={dept}>
                      <div onClick={() => setOpenDept(open ? null : dept)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "6px 0", cursor: "pointer" }}>
                        <div style={{ width: 8, height: 8, borderRadius: "50%", background: color, flexShrink: 0 }} />
                        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text2)", flex: 1, letterSpacing: "-0.02em" }}>{dept}</span>
                        <Bar pct={(ms.length / maxDept) * 100} color={color} />
                        <span style={{ fontSize: 13, fontWeight: 700, color, width: 22, textAlign: "right" }}>{ms.length}</span>
                        <span style={{ fontSize: 10, color: "var(--text4)", width: 30, textAlign: "right" }}>{pct}%</span>
                        <div style={{ color: "var(--text4)", transform: open ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>
                          <Icon n="chevron-down" s={12} />
                        </div>
                      </div>
                      {open && (
                        <div style={{ marginLeft: 18, marginBottom: 8, padding: "10px 12px", background: "var(--surface-inset)", borderRadius: 10, animation: "fadeUp 0.2s var(--ease-spring)" }}>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                            {ms.map(m => (
                              <div key={m.id} title={`${m.name} — ${ROLE_LABELS[m.roleName] ?? m.roleName}`}
                                style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "var(--glass-bg)", border: "1px solid var(--glass-border)", borderRadius: 20, padding: "3px 10px 3px 4px" }}>
                                <div style={{ width: 20, height: 20, borderRadius: "50%", background: m.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 8, fontWeight: 700, color: "#fff" }}>{m.initials}</div>
                                <span style={{ fontSize: 11.5, color: "var(--text2)", fontWeight: 500 }}>{m.name.split(" ")[0]}</span>
                                <RolePill role={m.roleName} />
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right col */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="panel">
                <div className="panel-head"><span className="panel-title">Senioridade</span></div>
                <div className="panel-divider" />
                <div style={{ padding: "12px 18px 16px" }}>
                  {[
                    { label: "Liderança",               count: leaders,                        color: "var(--purple)" },
                    { label: "Sêniores",                count: Math.max(0, seniors - leaders), color: "var(--blue)"   },
                    { label: "Plenos / Especialistas",  count: mid,                            color: "var(--orange)" },
                    { label: "Júniores / Estágios",     count: juniors,                        color: "var(--teal)"   },
                  ].map(row => (
                    <div key={row.label} style={{ marginBottom: 10 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <span style={{ fontSize: 12, color: "var(--text2)", fontWeight: 500 }}>{row.label}</span>
                        <span style={{ fontSize: 12, fontWeight: 700, color: row.color }}>{Math.max(0, row.count)}</span>
                      </div>
                      <Bar pct={active.length ? (Math.max(0, row.count) / active.length) * 100 : 0} color={row.color} />
                    </div>
                  ))}
                </div>
              </div>

              <div className="panel" style={{ flex: 1 }}>
                <div className="panel-head">
                  <span className="panel-title">Entradas por Mês</span>
                  <span className="panel-sub">12 meses</span>
                </div>
                <div className="panel-divider" />
                <div style={{ padding: "14px 18px" }}>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 4, height: 64 }}>
                    {months12.map((m, i) => (
                      <div key={i} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }} title={`${m.label}: ${m.count}`}>
                        {m.count > 0 && <span style={{ fontSize: 8.5, fontWeight: 700, color: "var(--blue)" }}>{m.count}</span>}
                        <div style={{ width: "100%", borderRadius: "3px 3px 0 0", background: m.count > 0 ? "var(--blue)" : "var(--surface-inset)", height: `${Math.max(4, (m.count / maxJoins) * 48)}px`, transition: "height 0.7s var(--ease-spring)" }} />
                        <span style={{ fontSize: 7.5, color: "var(--text4)", textTransform: "capitalize" }}>{m.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {recentJoins.length > 0 && (
            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">Entradas Recentes</span>
                <span className="panel-sub">{recentJoins.length} nos últimos 30 dias</span>
              </div>
              <div className="panel-divider" />
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))" }}>
                {recentJoins.slice(0, 12).map((u, i) => (
                  <div key={u.id} className="project-row" style={{ animation: `fadeUp 0.3s var(--ease-spring) ${i * 25}ms both`, gap: 10, padding: "12px 18px" }}>
                    <Av u={u} size={34} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)", letterSpacing: "-0.02em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{u.name}</div>
                      <div style={{ fontSize: 11.5, color: "var(--text4)", marginTop: 2, display: "flex", alignItems: "center", gap: 5 }}>
                        <span>{u.dept || "—"}</span>
                        <span>·</span>
                        <RolePill role={u.roleName} />
                      </div>
                    </div>
                    <span style={{ fontSize: 11, color: "var(--text4)", whiteSpace: "nowrap", flexShrink: 0 }}>{fmtRel(u.createdAt)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════ NECESSIDADES ════════ */}
      {!loading && tab === "gaps" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10, marginBottom: 14 }}>
            <KpiCard icon="alert-circle" label="Críticos"     val={gaps.filter(g => g.sev === "high").length}   color="var(--red)"    urgent />
            <KpiCard icon="alert-tri"   label="Moderados"    val={gaps.filter(g => g.sev === "medium").length} color="var(--orange)" />
            <KpiCard icon="info"        label="Informativos" val={gaps.filter(g => g.sev === "low").length}    color="var(--blue)"   />
          </div>

          {gaps.length === 0 ? (
            <div className="panel" style={{ padding: "56px 32px", textAlign: "center" }}>
              <div style={{ width: 52, height: 52, borderRadius: "50%", background: "var(--green-tint)", color: "var(--green)", display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 14px" }}>
                <Icon n="check-circle" s={24} />
              </div>
              <div style={{ fontSize: 15, fontWeight: 700, color: "var(--text2)", marginBottom: 6 }}>Nenhuma necessidade identificada</div>
              <div style={{ fontSize: 13, color: "var(--text4)" }}>A composição está dentro dos parâmetros recomendados.</div>
            </div>
          ) : (
            <>
              <div className="panel" style={{ marginBottom: 12 }}>
                <div className="panel-head">
                  <span className="panel-title">Necessidades Identificadas</span>
                  <span className="panel-sub">{gaps.length} itens</span>
                </div>
                <div className="panel-divider" />
                {gaps.map((g, i) => {
                  const m = SEV[g.sev];
                  return (
                    <div key={i} className="announce-item" style={{ display: "flex", alignItems: "flex-start", gap: 14, animation: `fadeUp 0.3s var(--ease-spring) ${i * 25}ms both` }}>
                      <div style={{ width: 36, height: 36, borderRadius: 10, background: m.color + "18", color: m.color, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 2 }}>
                        <Icon n={m.icon} s={16} />
                      </div>
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 700, color: "var(--text)", letterSpacing: "-0.02em", marginBottom: 3 }}>{g.issue}</div>
                        <div style={{ fontSize: 12.5, color: "var(--text3)", marginBottom: g.need > 0 ? 8 : 0 }}>{g.detail}</div>
                        {g.need > 0 && (
                          <div style={{ display: "flex", alignItems: "center", gap: 8, maxWidth: 240 }}>
                            <Bar pct={g.need ? Math.min(100, (g.have / g.need) * 100) : 100} color={m.color} />
                            <span style={{ fontSize: 11, color: "var(--text4)", whiteSpace: "nowrap" }}>{g.have}/{g.need}</span>
                          </div>
                        )}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5, flexShrink: 0 }}>
                        <span style={{ fontSize: 10, fontWeight: 700, padding: "3px 9px", borderRadius: 20, background: m.color + "18", color: m.color, textTransform: "uppercase", letterSpacing: "0.04em" }}>{m.label}</span>
                        <span style={{ fontSize: 10.5, color: "var(--text4)", background: "var(--surface-inset)", padding: "2px 8px", borderRadius: 20 }}>{g.dept}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {pending.length > 0 && (
                <div className="panel">
                  <div className="panel-head">
                    <div>
                      <div className="panel-title">Onboarding Pendente</div>
                      <div className="panel-sub">membros sem cargo atribuído</div>
                    </div>
                    <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20, background: "var(--red-tint)", color: "var(--red)" }}>{pending.length}</span>
                  </div>
                  <div className="panel-divider" />
                  {pending.map((u, i) => (
                    <div key={u.id} className="project-row" style={{ animation: `fadeUp 0.3s var(--ease-spring) ${i * 25}ms both`, gap: 12, padding: "12px 20px" }}>
                      <Av u={u} size={36} />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>{u.name}</div>
                        <div style={{ fontSize: 12, color: "var(--text4)", marginTop: 2 }}>{u.email} · {u.dept || "Sem dept"} · entrou {fmtDate(u.createdAt)}</div>
                      </div>
                      <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 10px", borderRadius: 20, background: "var(--orange-tint)", color: "var(--orange)" }}>Pendente</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ════════ MEMBROS ════════ */}
      {!loading && tab === "membros" && (
        <div>
          <div style={{ display: "flex", gap: 10, marginBottom: 14, alignItems: "center" }}>
            <div style={{ position: "relative", flex: 1, maxWidth: 340 }}>
              <div style={{ position: "absolute", left: 11, top: "50%", transform: "translateY(-50%)", color: "var(--text4)", pointerEvents: "none", display: "flex" }}>
                <Icon n="search" s={13} />
              </div>
              <input className="mf-input" placeholder="Buscar por nome, email ou cargo…" value={search} onChange={e => setSearch(e.target.value)} style={{ paddingLeft: 34 }} />
            </div>
            <select className="mf-input" value={deptFilter} onChange={e => setDeptFilter(e.target.value)} style={{ width: "auto" }}>
              <option value="all">Todos os departamentos</option>
              {deptNames.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
            <span style={{ fontSize: 12, color: "var(--text4)", whiteSpace: "nowrap", flexShrink: 0 }}>{filtered.length} resultado{filtered.length !== 1 ? "s" : ""}</span>
          </div>

          <div className="panel">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 120px 160px 120px 80px", padding: "8px 20px", borderBottom: "1px solid var(--divider)", gap: 0 }}>
              {["Membro", "Departamento", "Cargo", "Último login", "Status"].map(h => (
                <div key={h} style={{ fontSize: 10, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{h}</div>
              ))}
            </div>
            {filtered.length === 0 && <div style={{ padding: "28px", textAlign: "center", fontSize: 13, color: "var(--text4)" }}>Nenhum membro encontrado</div>}
            {filtered.map((u, i) => (
              <div key={u.id} style={{ display: "grid", gridTemplateColumns: "1fr 120px 160px 120px 80px", alignItems: "center", padding: "11px 20px", borderBottom: i < filtered.length - 1 ? "1px solid var(--divider-subtle)" : "none", transition: "background 0.15s", animation: `fadeUp 0.25s var(--ease-spring) ${Math.min(i, 8) * 20}ms both` }}
                onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
                onMouseLeave={e => (e.currentTarget.style.background = "")}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <Av u={u} size={32} />
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)", letterSpacing: "-0.02em" }}>{u.name}</div>
                    <div style={{ fontSize: 11, color: "var(--text4)" }}>{u.email}</div>
                  </div>
                </div>
                <div style={{ fontSize: 12, color: "var(--text3)" }}>{u.dept || "—"}</div>
                <div><RolePill role={u.roleName} /></div>
                <div style={{ fontSize: 12, color: "var(--text3)" }}>{u.lastLoginAt ? fmtRel(u.lastLoginAt) : "Nunca"}</div>
                <div>
                  <span style={{ fontSize: 11, fontWeight: 700, padding: "3px 8px", borderRadius: 20, background: u.accountStatus === "active" ? "var(--green-tint)" : "var(--red-tint)", color: u.accountStatus === "active" ? "var(--green)" : "var(--red)" }}>
                    {u.accountStatus === "active" ? "Ativo" : "Suspenso"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ════════ RELATÓRIO ════════ */}
      {!loading && tab === "relatorio" && (
        <div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
            <div className="panel">
              <div className="panel-head">
                <span className="panel-title">Distribuição de Cargos</span>
                <span className="panel-sub">{roleEntries.length} cargos</span>
              </div>
              <div className="panel-divider" />
              <div style={{ padding: "14px 20px 16px" }}>
                {roleEntries.slice(0, 14).map(([role, count], i) => {
                  const c = ROLE_COLORS[role] ?? "var(--text3)";
                  return (
                    <div key={role} style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 9, animation: `fadeUp 0.3s var(--ease-spring) ${i * 20}ms both` }}>
                      <div style={{ width: 8, height: 8, borderRadius: "50%", background: c, flexShrink: 0 }} />
                      <span style={{ fontSize: 12.5, color: "var(--text2)", flex: 1, fontWeight: 500 }}>{ROLE_LABELS[role] ?? role}</span>
                      <Bar pct={(count / (roleEntries[0]?.[1] ?? 1)) * 100} color={c} />
                      <span style={{ fontSize: 12, fontWeight: 700, color: c, width: 20, textAlign: "right" }}>{count}</span>
                      <span style={{ fontSize: 10, color: "var(--text4)", width: 30, textAlign: "right" }}>{active.length ? Math.round((count / active.length) * 100) : 0}%</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="panel">
              <div className="panel-head"><span className="panel-title">Por Departamento</span></div>
              <div className="panel-divider" />
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
                <thead>
                  <tr style={{ borderBottom: "1px solid var(--divider)" }}>
                    {["Departamento","Total","Sên.","Jún.","Online"].map(h => (
                      <th key={h} style={{ padding: "8px 14px", textAlign: h === "Departamento" ? "left" : "center", fontSize: 10, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {depts.map(([dept, ms], i) => {
                    const sen    = ms.filter(m => SENIOR_ROLES.includes(m.roleName)).length;
                    const jun    = ms.filter(m => JUNIOR_ROLES.includes(m.roleName)).length;
                    const online = ms.filter(m => m.status === "online").length;
                    return (
                      <tr key={dept} style={{ borderBottom: "1px solid var(--divider-subtle)", transition: "background 0.15s", animation: `fadeUp 0.3s var(--ease-spring) ${i * 20}ms both` }}
                        onMouseEnter={e => (e.currentTarget.style.background = "var(--hover-tint)")}
                        onMouseLeave={e => (e.currentTarget.style.background = "")}>
                        <td style={{ padding: "9px 14px" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                            <div style={{ width: 7, height: 7, borderRadius: "50%", background: deptCol(dept), flexShrink: 0 }} />
                            <span style={{ fontWeight: 600, color: "var(--text2)", letterSpacing: "-0.01em" }}>{dept}</span>
                          </div>
                        </td>
                        <td style={{ padding: "9px 14px", textAlign: "center", fontWeight: 700, color: "var(--text)" }}>{ms.length}</td>
                        <td style={{ padding: "9px 14px", textAlign: "center", color: "var(--blue)" }}>{sen}</td>
                        <td style={{ padding: "9px 14px", textAlign: "center", color: "var(--teal)" }}>{jun}</td>
                        <td style={{ padding: "9px 14px", textAlign: "center", fontWeight: 600, color: online > 0 ? "var(--green)" : "var(--text4)" }}>{online}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-head"><span className="panel-title">Resumo Geral</span></div>
            <div className="panel-divider" />
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))" }}>
              {[
                { label: "Membros ativos",      val: active.length,     color: "var(--green)"  },
                { label: "Suspensos",           val: suspended.length,  color: "var(--red)"    },
                { label: "Sem cargo",           val: pending.length,    color: "var(--orange)" },
                { label: "Excluídos",           val: deleted.length,    color: "var(--text4)"  },
                { label: "Departamentos",       val: depts.length,      color: "var(--blue)"   },
                { label: "Cargos únicos",       val: roleEntries.length,color: "var(--purple)" },
                { label: "Ratio sên./jún.",     val: juniors > 0 ? `${(seniors/juniors).toFixed(1)}:1` : `${seniors}:0`, color: "var(--indigo)" },
                { label: "Entradas (30d)",      val: recentJoins.length,color: "var(--teal)"   },
              ].map((s, i) => (
                <div key={s.label} style={{ padding: "16px 20px", borderRight: "1px solid var(--divider-subtle)", borderBottom: "1px solid var(--divider-subtle)", animation: `fadeUp 0.3s var(--ease-spring) ${i * 25}ms both` }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>{s.label}</div>
                  <div style={{ fontSize: 26, fontWeight: 800, color: s.color, letterSpacing: "-0.04em" }}>{s.val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}