/**
 * PageReports.tsx — Central de Inteligência v4
 * Melhorias: log detalhado de erros, inconveniências, design aprimorado, todos os dados disponíveis
 */
import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  reportsApi, financeApi, fetchTaskStats, fetchTasksChart, fetchMessagesChart,
  fetchTeam, fetchActivity, fetchProjects, fetchOKRs, fetchAnnouncements,
  invitesApi,
  type FullReport,
  type FinanceHealthStats, type FinanceTeamPayroll,
} from "./api";

import { formatarComFormato, formatarMoedaCompacta } from "./lib/format";
/**
 * A API passou a devolver `null` onde não existe fonte de dado (NPS sem
 * pesquisa, commits, uptime…). Esta tela é a antiga e trabalha com número em
 * toda parte; para não espalhar `?? 0` por 40 lugares, a resposta é normalizada
 * na entrada. Tela nova não faz isso: ela mostra "indisponível".
 */
type RelatorioLegado = {
  overview: { kpis: Record<string, number>; period: string };
  team: { id: string; name: string; initials: string; dept: string; roleName: string; avatarGradient: string; score: number; tasks: number; messages: number; commits: number }[];
  financial: FullReport["financial"];
  expenses: FullReport["expenses"];
  activity: { day: string; tasks: number; messages: number; commits: number }[];
  nps: { score: number; respondents: number; distribution: { label: string; pct: number; count: number }[] };
  operations: { uptime: number; mttr: number; incidentsThisMonth: number; deployFrequency: number; systems: { name: string; status: string; uptime: string }[] };
};

function paraLegado(r: FullReport): RelatorioLegado {
  const n = (v: number | null | undefined) => v ?? 0;
  const kpis: Record<string, number> = {};
  for (const [chave, valor] of Object.entries(r.overview.kpis)) kpis[chave] = n(valor as number | null);
  return {
    overview: { kpis, period: r.overview.period },
    team: r.team.map((m) => ({ ...m, score: n(m.score), commits: n(m.commits) })),
    financial: r.financial,
    expenses: r.expenses,
    activity: r.activity.map((a) => ({ day: a.day, tasks: a.tasks, messages: a.messages, commits: n(a.commits) })),
    nps: { score: n(r.nps.score), respondents: n(r.nps.respondents), distribution: r.nps.distribution ?? [] },
    operations: {
      uptime: n(r.operations.uptime),
      mttr: n(r.operations.mttr),
      incidentsThisMonth: n(r.operations.incidentsThisMonth),
      deployFrequency: n(r.operations.deployFrequency),
      systems: r.operations.systems ?? [],
    },
  };
}

// ─── ERROR LOG TYPES ──────────────────────────────────────────────────────────
interface ErrorEntry {
  id: string;
  ts: Date;
  endpoint: string;
  label: string;
  message: string;
  status?: number;
  severity: "error" | "warn" | "info";
  duration?: number;
  resolved?: boolean;
}

// ─── ICON SVG ─────────────────────────────────────────────────────────────────
function Ico({ n, s = 15, w = 1.5 }: { n: string; s?: number; w?: number }) {
  const p: Record<string, React.ReactNode> = {
    "bar-chart":    <><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></>,
    "trending-up":  <><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></>,
    "trending-dn":  <><polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/></>,
    "download":     <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>,
    "refresh":      <><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></>,
    "users":        <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></>,
    "zap":          <><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></>,
    "message":      <><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></>,
    "check":        <><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></>,
    "alert":        <><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>,
    "alert-tri":    <><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></>,
    "activity":     <><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></>,
    "pie":          <><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></>,
    "clock":        <><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></>,
    "star":         <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
    "award":        <><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></>,
    "inbox":        <><polyline points="22 13 16 13 14 16 10 16 8 13 2 13"/><path d="M5.45 5.11L2 13v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-7.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/></>,
    "layers":       <><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></>,
    "chevron":      <><polyline points="6 9 12 15 18 9"/></>,
    "chevron-r":    <><polyline points="9 6 15 12 9 18"/></>,
    "dollar":       <><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></>,
    "cpu":          <><rect x="4" y="4" width="16" height="16" rx="2"/><rect x="9" y="9" width="6" height="6"/><line x1="9" y1="1" x2="9" y2="4"/><line x1="15" y1="1" x2="15" y2="4"/><line x1="9" y1="20" x2="9" y2="23"/><line x1="15" y1="20" x2="15" y2="23"/><line x1="20" y1="9" x2="23" y2="9"/><line x1="20" y1="14" x2="23" y2="14"/><line x1="1" y1="9" x2="4" y2="9"/><line x1="1" y1="14" x2="4" y2="14"/></>,
    "target":       <><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></>,
    "shield":       <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></>,
    "key":          <><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></>,
    "calendar":     <><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></>,
    "okr":          <><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></>,
    "folder":       <><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></>,
    "link":         <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></>,
    "globe":        <><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></>,
    "x":            <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    "heart":        <><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></>,
    "percent":      <><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></>,
    "terminal":     <><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></>,
    "trash":        <><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
    "wifi-off":     <><line x1="1" y1="1" x2="23" y2="23"/><path d="M16.72 11.06A10.94 10.94 0 0 1 19 12.55"/><path d="M5 12.55a10.94 10.94 0 0 1 5.17-2.39"/><path d="M10.71 5.05A16 16 0 0 1 22.56 9"/><path d="M1.42 9a15.91 15.91 0 0 1 4.7-2.88"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/></>,
    "info":         <><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></>,
    "bug":          <><path d="M8 2l1.88 1.88"/><path d="M14.12 3.88L16 2"/><path d="M9 7.13v-1a3.003 3.003 0 1 1 6 0v1"/><path d="M12 20c-3.3 0-6-2.7-6-6v-3a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v3c0 3.3-2.7 6-6 6z"/><path d="M12 20v-9"/><path d="M6.53 9C4.6 8.8 3 7.1 3 5"/><path d="M6 13H2"/><path d="M3 21c0-2.1 1.7-3.9 3.8-4"/><path d="M20.97 5c0 2.1-1.6 3.8-3.5 4"/><path d="M22 13h-4"/><path d="M17.2 17c2.1.1 3.8 1.9 3.8 4"/></>,
    "sliders":      <><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></>,
    "announce":     <><path d="M22 3l-9.5 9.5"/><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></>,
    "megaphone":    <><path d="M3 11l19-9-9 19-2-8-8-2z"/></>,
    "user-check":   <><path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/></>,
    "mail":         <><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></>,
    "copy":         <><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></>,
    "filter":       <><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></>,
    "payroll":      <><rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/></>,
    "expand":       <><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></>,
  };
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round">
      {p[n] ?? <circle cx="12" cy="12" r="10"/>}
    </svg>
  );
}

// ─── PRIMITIVES ───────────────────────────────────────────────────────────────
const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const fmtN = (n: number) => n >= 1e6 ? `${(n/1e6).toFixed(1)}M` : n >= 1e3 ? `${(n/1e3).toFixed(0)}k` : String(n);
const fmtDur = (ms: number) => ms >= 1000 ? `${(ms/1000).toFixed(2)}s` : `${ms}ms`;
const COLORS = ["#3b82f6","#10b981","#f59e0b","#ef4444","#8b5cf6","#06b6d4","#f43f5e","#84cc16","#e879f9","#fb923c","#fbbf24","#34d399"];

function Spin() {
  return <div style={{ width: 14, height: 14, borderRadius: "50%", border: "2px solid rgba(255,255,255,0.1)", borderTopColor: "#3b82f6", animation: "rp-spin .8s linear infinite", flexShrink: 0 }}/>;
}

function Skel({ w = "100%", h = 20 }: { w?: string|number; h?: number }) {
  return <div style={{ width: w, height: h, borderRadius: 8, background: "var(--surface-inset)", animation: "rp-pulse 1.6s ease-in-out infinite" }}/>;
}

function BarAnim({ v, c = "#3b82f6", h = 6, d = 0 }: { v: number; c?: string; h?: number; d?: number }) {
  const [w, sw] = useState(0);
  useEffect(() => { const t = setTimeout(() => sw(clamp(v)), 80 + d); return () => clearTimeout(t); }, [v, d]);
  return (
    <div style={{ height: h, borderRadius: 99, background: "var(--surface-inset)", overflow: "hidden" }}>
      <div style={{ height: "100%", width: `${w}%`, borderRadius: 99, background: c, transition: `width .75s cubic-bezier(.2,.8,.2,1) ${d}ms`, boxShadow: `0 0 6px ${c}55` }}/>
    </div>
  );
}

function Spark({ data, color = "#3b82f6", h = 34, w = 88 }: { data: number[]; color?: string; h?: number; w?: number }) {
  if (!data.length) return <div style={{ width: w, height: h }}/>;
  const mx = Math.max(...data), mn = Math.min(...data), rng = mx - mn || 1;
  const pts = data.map((v, i) => `${(i / Math.max(data.length - 1, 1)) * w},${h - 4 - ((v - mn) / rng) * (h - 8)}`).join(" ");
  const gid = `sp${Math.random().toString(36).slice(2, 7)}`;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} fill="none">
      <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={color} stopOpacity=".3"/><stop offset="100%" stopColor={color} stopOpacity="0"/></linearGradient></defs>
      <polygon points={`0,${h} ${pts} ${w},${h}`} fill={`url(#${gid})`}/>
      <polyline points={pts} stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none"/>
    </svg>
  );
}

function LineChart({ data, series, height = 200 }: { data: Record<string, any>[]; series: { key: string; label: string; color: string }[]; height?: number }) {
  const [hov, sHov] = useState<number | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const W = 560, H = height, PL = 52, PR = 8, PT = 10, PB = 28;
  const iW = W - PL - PR, iH = H - PT - PB, n = data.length;
  if (!n) return <div style={{ height, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text4)", fontSize: 12 }}>Sem dados</div>;
  const vals = data.flatMap(d => series.map(s => d[s.key] ?? 0));
  const mn = Math.min(...vals, 0), mx = Math.max(...vals, 1), rng = mx - mn || 1;
  const px = (i: number) => PL + (n > 1 ? (i / (n - 1)) * iW : iW / 2);
  const py = (v: number) => PT + (1 - (v - mn) / rng) * iH;
  const grid = Array.from({ length: 4 }, (_, i) => mn + (rng / 3) * i);
  return (
    <div style={{ position: "relative" }} onMouseLeave={() => sHov(null)}>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height, display: "block" }}
        onMouseMove={e => {
          if (!ref.current) return;
          const r = ref.current.getBoundingClientRect();
          sHov(Math.round(clamp((((e.clientX - r.left) / r.width) * W - PL) / (iW / Math.max(n - 1, 1)), 0, n - 1)));
        }}>
        {grid.map((v, i) => (
          <g key={i}>
            <line x1={PL} y1={py(v)} x2={W - PR} y2={py(v)} stroke="rgba(255,255,255,.04)" strokeWidth={.7} strokeDasharray={i ? "3 3" : undefined}/>
            <text x={PL - 5} y={py(v) + 4} textAnchor="end" fontSize={9} fill="var(--text4)">{v >= 1000 ? `${(v/1000).toFixed(0)}k` : v.toFixed(0)}</text>
          </g>
        ))}
        {data.map((d, i) => <text key={i} x={px(i)} y={H - 5} textAnchor="middle" fontSize={9} fill={hov === i ? "var(--text2)" : "var(--text4)"}>{d.month ?? d.label ?? d.day ?? i}</text>)}
        {hov !== null && <line x1={px(hov)} y1={PT} x2={px(hov)} y2={H - PB} stroke="var(--text4)" strokeWidth={1} strokeDasharray="3 3" opacity={.4}/>}
        {series.map(s => {
          const pts = data.map((d, i) => `${px(i)},${py(d[s.key] ?? 0)}`).join(" ");
          const fill = `${px(0)},${py(mn)} ${pts} ${px(n - 1)},${py(mn)}`;
          const gid = `lc${s.key}${Math.random().toString(36).slice(2, 6)}`;
          return (
            <g key={s.key}>
              <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.color} stopOpacity=".18"/><stop offset="100%" stopColor={s.color} stopOpacity="0"/></linearGradient></defs>
              <polygon points={fill} fill={`url(#${gid})`}/>
              <polyline points={pts} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round"/>
              {data.map((d, i) => <circle key={i} cx={px(i)} cy={py(d[s.key] ?? 0)} r={hov === i ? 5 : 2.5} fill={s.color} stroke="var(--glass-bg,#1c1c1e)" strokeWidth={1.5} style={{ transition: "r .1s" }}/>)}
            </g>
          );
        })}
      </svg>
      {hov !== null && data[hov] && (() => {
        const d = data[hov]; const lp = (px(hov) / W) * 100;
        return (
          <div style={{ position: "absolute", top: 4, left: `${lp}%`, transform: lp > 60 ? "translateX(-110%)" : "translateX(10px)", background: "var(--glass-bg-heavy,rgba(18,18,20,.97))", border: "1px solid var(--glass-border)", borderRadius: 12, padding: "10px 14px", pointerEvents: "none", zIndex: 20, minWidth: 140, boxShadow: "0 8px 24px rgba(0,0,0,.5)" }}>
            <div style={{ fontSize: 10, fontWeight: 700, color: "var(--text4)", marginBottom: 7, textTransform: "uppercase", letterSpacing: ".05em" }}>{d.month ?? d.label ?? d.day}</div>
            {series.map(s => (
              <div key={s.key} style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 3, alignItems: "center" }}>
                <span style={{ fontSize: 11, color: s.color, fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}><span style={{ width: 6, height: 6, borderRadius: "50%", background: s.color, display: "inline-block" }}/>{s.label}</span>
                <span style={{ fontSize: 12, fontWeight: 900, color: "var(--text)" }}>{d[s.key] ?? 0}</span>
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );
}

function Donut({ items, size = 170 }: { items: { label: string; value: number; color: string }[]; size?: number }) {
  const total = items.reduce((a, i) => a + i.value, 0);
  const cx = size / 2, cy = size / 2, r = size * .36, ir = size * .22;
  const [hov, sHov] = useState<number | null>(null);
  const [rdy, sRdy] = useState(false);
  useEffect(() => { const t = setTimeout(() => sRdy(true), 100); return () => clearTimeout(t); }, []);
  let cum = -Math.PI / 2;
  const segs = items.map((item, i) => {
    const angle = total > 0 ? (item.value / total) * 2 * Math.PI : 0;
    const s = cum, e = cum + angle; cum = e;
    const x1 = cx + r * Math.cos(s), y1 = cy + r * Math.sin(s);
    const x2 = cx + r * Math.cos(e), y2 = cy + r * Math.sin(e);
    const ix1 = cx + ir * Math.cos(e), iy1 = cy + ir * Math.sin(e);
    const ix2 = cx + ir * Math.cos(s), iy2 = cy + ir * Math.sin(s);
    const la = angle > Math.PI ? 1 : 0;
    return { ...item, d: `M ${x1} ${y1} A ${r} ${r} 0 ${la} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${ir} ${ir} 0 ${la} 0 ${ix2} ${iy2} Z`, i, pct: total > 0 ? Math.round((item.value / total) * 100) : 0 };
  });
  const hi = hov !== null ? segs[hov] : null;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: "visible" }}>
      {rdy && segs.map((seg, i) => (
        <path key={i} d={seg.d} fill={seg.color} opacity={hov === null ? .9 : hov === i ? 1 : .3}
          style={{ cursor: "pointer", transition: "opacity .2s, transform .18s", transformOrigin: `${cx}px ${cy}px`, transform: hov === i ? "scale(1.04)" : "scale(1)" }}
          onMouseEnter={() => sHov(i)} onMouseLeave={() => sHov(null)}/>
      ))}
      <circle cx={cx} cy={cy} r={ir} fill="var(--glass-bg,#1c1c1e)"/>
      {hi ? (
        <><text x={cx} y={cy - 6} textAnchor="middle" fontSize={9} fill="var(--text3)" fontWeight={600}>{hi.label}</text>
        <text x={cx} y={cy + 11} textAnchor="middle" fontSize={16} fill={hi.color} fontWeight={900}>{hi.pct}%</text></>
      ) : (
        <><text x={cx} y={cy - 4} textAnchor="middle" fontSize={9} fill="var(--text4)">Total</text>
        <text x={cx} y={cy + 13} textAnchor="middle" fontSize={13} fill="var(--text)" fontWeight={800}>{total >= 1000 ? `${(total/1000).toFixed(0)}k` : total}</text></>
      )}
    </svg>
  );
}

function Gauge({ value, max = 100, color = "#3b82f6" }: { value: number; max?: number; color?: string }) {
  const pct = clamp(value / max, 0, 1), angle = -135 + 270 * pct;
  const r = 42, cx = 64, cy = 64;
  const xy = (a: number) => ({ x: cx + r * Math.cos(a * Math.PI / 180), y: cy + r * Math.sin(a * Math.PI / 180) });
  const s = xy(-135), e = xy(angle), bg = xy(135);
  const la = 270 * pct > 180 ? 1 : 0;
  return (
    <svg width={128} height={88} viewBox="0 0 128 88">
      <path d={`M ${s.x} ${s.y} A ${r} ${r} 0 1 1 ${bg.x} ${bg.y}`} stroke="var(--surface-inset)" strokeWidth={9} fill="none" strokeLinecap="round"/>
      {pct > 0 && <path d={`M ${s.x} ${s.y} A ${r} ${r} 0 ${la} 1 ${e.x} ${e.y}`} stroke={color} strokeWidth={9} fill="none" strokeLinecap="round"/>}
      <text x={cx} y={cy + 8} textAnchor="middle" fontSize={17} fontWeight={900} fill="var(--text)">{value}</text>
    </svg>
  );
}

// ─── PANEL COMPONENT ──────────────────────────────────────────────────────────
function P({ children, style = {} }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ background: "var(--glass-bg)", backdropFilter: "var(--glass-blur)", WebkitBackdropFilter: "var(--glass-blur)", border: "1px solid var(--glass-border)", boxShadow: "var(--glass-shadow-card)", borderRadius: 18, ...style }}>
      {children}
    </div>
  );
}
function PH({ title, sub, right }: { title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <>
      <div style={{ padding: "15px 20px 0", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div>
          <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text)", letterSpacing: "-.03em" }}>{title}</div>
          {sub && <div style={{ fontSize: 11.5, color: "var(--text4)", marginTop: 2 }}>{sub}</div>}
        </div>
        {right}
      </div>
      <div style={{ height: 1, background: "var(--divider,rgba(255,255,255,.06))", marginTop: 12 }}/>
    </>
  );
}

// ─── KPI CARD ─────────────────────────────────────────────────────────────────
function KPI({ label, val, sub, color, icon, spark, trend }: { label: string; val: string | number; sub?: string; color: string; icon: string; spark?: number[]; trend?: { v: number; up: boolean } }) {
  return (
    <div style={{ padding: "14px 16px", background: "var(--glass-bg)", border: "1px solid var(--glass-border)", borderRadius: 16, boxShadow: "var(--glass-shadow-card)", borderTop: `3px solid ${color}`, position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", right: -8, bottom: -8, opacity: .04 }}>
        <Ico n={icon} s={64} w={1}/>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
          <div style={{ width: 30, height: 30, borderRadius: 9, background: `${color}20`, color, display: "flex", alignItems: "center", justifyContent: "center" }}><Ico n={icon} s={13} w={2}/></div>
          <div style={{ fontSize: 10.5, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: ".06em" }}>{label}</div>
        </div>
        {spark && <Spark data={spark} color={color} w={70} h={28}/>}
      </div>
      <div style={{ fontSize: 22, fontWeight: 900, color: "var(--text)", letterSpacing: "-.045em" }}>{val}</div>
      {(sub || trend) && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 4 }}>
          {sub && <div style={{ fontSize: 11.5, color: "var(--text4)" }}>{sub}</div>}
          {trend && (
            <div style={{ fontSize: 11.5, fontWeight: 700, color: trend.up ? "#10b981" : "#ef4444", display: "flex", alignItems: "center", gap: 3 }}>
              <Ico n={trend.up ? "trending-up" : "trending-dn"} s={11} w={2.5}/>{trend.v > 0 ? "+" : ""}{trend.v}%
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── ERROR LOG PANEL ──────────────────────────────────────────────────────────
function ErrorLogPanel({ errors, onClear, onDismiss }: {
  errors: ErrorEntry[];
  onClear: () => void;
  onDismiss: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "error" | "warn" | "info">("all");
  const [showResolved, setShowResolved] = useState(false);

  const filtered = errors.filter(e =>
    (filter === "all" || e.severity === filter) &&
    (showResolved || !e.resolved)
  );

  const counts = {
    error: errors.filter(e => e.severity === "error" && !e.resolved).length,
    warn: errors.filter(e => e.severity === "warn" && !e.resolved).length,
    info: errors.filter(e => e.severity === "info" && !e.resolved).length,
  };

  const sevColor = (s: ErrorEntry["severity"]) =>
    s === "error" ? "#ef4444" : s === "warn" ? "#f59e0b" : "#3b82f6";
  const sevBg = (s: ErrorEntry["severity"]) =>
    s === "error" ? "rgba(239,68,68,.08)" : s === "warn" ? "rgba(245,158,11,.08)" : "rgba(59,130,246,.08)";
  const sevIcon = (s: ErrorEntry["severity"]) =>
    s === "error" ? "bug" : s === "warn" ? "alert-tri" : "info";

  if (errors.length === 0) return null;

  return (
    <P>
      <PH
        title="Log de Diagnóstico"
        sub={`${counts.error} erros · ${counts.warn} avisos · ${counts.info} informações`}
        right={
          <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: "var(--text4)", cursor: "pointer" }}>
              <input type="checkbox" checked={showResolved} onChange={e => setShowResolved(e.target.checked)} style={{ accentColor: "#10b981" }}/>
              resolvidos
            </label>
            <div style={{ display: "flex", background: "var(--surface-inset)", borderRadius: 8, padding: 3, gap: 2 }}>
              {(["all","error","warn","info"] as const).map(f => (
                <button key={f} onClick={() => setFilter(f)}
                  style={{ padding: "3px 10px", borderRadius: 6, border: "none", cursor: "pointer", fontSize: 11, fontWeight: 700,
                    background: filter === f ? "var(--glass-bg)" : "transparent",
                    color: filter === f ? (f === "all" ? "var(--text)" : sevColor(f as any)) : "var(--text4)" }}>
                  {f === "all" ? "Todos" : f === "error" ? `Erros${counts.error > 0 ? ` (${counts.error})` : ""}` : f === "warn" ? `Avisos${counts.warn > 0 ? ` (${counts.warn})` : ""}` : "Info"}
                </button>
              ))}
            </div>
            {errors.length > 0 && (
              <button onClick={onClear} style={{ padding: "4px 10px", borderRadius: 7, border: "1px solid var(--glass-border)", background: "transparent", color: "var(--text4)", fontSize: 11, fontWeight: 600, cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}>
                <Ico n="trash" s={11}/>Limpar
              </button>
            )}
          </div>
        }
      />
      <div style={{ maxHeight: 380, overflowY: "auto" }}>
        {filtered.length === 0 ? (
          <div style={{ padding: "24px", textAlign: "center", color: "var(--text4)", fontSize: 12.5 }}>
            <Ico n="check" s={24}/><br/>Nenhum evento encontrado
          </div>
        ) : filtered.map((e, idx) => (
          <div key={e.id}
            style={{ borderBottom: idx < filtered.length - 1 ? "1px solid var(--divider)" : "none",
              opacity: e.resolved ? .55 : 1 }}>
            <div
              onClick={() => setExpanded(expanded === e.id ? null : e.id)}
              style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "10px 18px", cursor: "pointer", transition: "background .1s" }}
              onMouseEnter={ev => (ev.currentTarget.style.background = "var(--surface-inset)")}
              onMouseLeave={ev => (ev.currentTarget.style.background = "")}>
              {/* Severity indicator */}
              <div style={{ width: 28, height: 28, borderRadius: 8, background: sevBg(e.severity), color: sevColor(e.severity), display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>
                <Ico n={sevIcon(e.severity)} s={13} w={2}/>
              </div>
              {/* Content */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 2 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text)" }}>{e.label}</span>
                  <span style={{ fontSize: 10, color: "var(--text4)", fontFamily: "monospace", background: "var(--surface-inset)", padding: "1px 6px", borderRadius: 4 }}>{e.endpoint}</span>
                  {e.status && (
                    <span style={{ fontSize: 10, fontWeight: 800, color: e.status >= 500 ? "#ef4444" : e.status >= 400 ? "#f59e0b" : "#10b981", background: `${e.status >= 500 ? "rgba(239,68,68" : e.status >= 400 ? "rgba(245,158,11" : "rgba(16,185,129"},.1)`, padding: "1px 7px", borderRadius: 4, border: `1px solid ${e.status >= 500 ? "rgba(239,68,68" : e.status >= 400 ? "rgba(245,158,11" : "rgba(16,185,129"},.25)` }}>
                      HTTP {e.status}
                    </span>
                  )}
                  {e.resolved && <span style={{ fontSize: 10, color: "#10b981", fontWeight: 700 }}>✓ resolvido</span>}
                </div>
                <div style={{ fontSize: 11.5, color: "var(--text3)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.message}</div>
                <div style={{ display: "flex", gap: 12, marginTop: 3 }}>
                  <span style={{ fontSize: 10.5, color: "var(--text4)" }}>
                    {formatarComFormato(e.ts, { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                  </span>
                  {e.duration !== undefined && (
                    <span style={{ fontSize: 10.5, color: e.duration > 3000 ? "#f59e0b" : "var(--text4)" }}>
                      ⏱ {fmtDur(e.duration)}
                    </span>
                  )}
                </div>
              </div>
              {/* Actions */}
              <div style={{ display: "flex", gap: 5, flexShrink: 0, alignItems: "center" }}>
                <div style={{ color: "var(--text4)", transition: "transform .15s", transform: expanded === e.id ? "rotate(90deg)" : "none" }}>
                  <Ico n="chevron-r" s={13}/>
                </div>
                <button onClick={ev => { ev.stopPropagation(); onDismiss(e.id); }}
                  style={{ width: 24, height: 24, borderRadius: 6, border: "1px solid var(--glass-border)", background: "transparent", color: "var(--text4)", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11 }}>
                  <Ico n="x" s={11}/>
                </button>
              </div>
            </div>
            {/* Expanded detail */}
            {expanded === e.id && (
              <div style={{ padding: "0 18px 14px 58px", animation: "rp-in .15s ease both" }}>
                <div style={{ background: "rgba(0,0,0,.25)", borderRadius: 10, padding: "12px 14px", fontFamily: "monospace", fontSize: 11.5, color: "var(--text3)", lineHeight: 1.6, border: "1px solid var(--divider)" }}>
                  <div style={{ color: sevColor(e.severity), fontWeight: 700, marginBottom: 6 }}>
                    [{e.severity.toUpperCase()}] {e.label}
                  </div>
                  <div>Endpoint: <span style={{ color: "#06b6d4" }}>{e.endpoint}</span></div>
                  {e.status && <div>Status HTTP: <span style={{ color: e.status >= 500 ? "#ef4444" : "#f59e0b" }}>{e.status}</span></div>}
                  <div>Timestamp: <span style={{ color: "#f59e0b" }}>{e.ts.toISOString()}</span></div>
                  {e.duration !== undefined && <div>Duração: <span style={{ color: e.duration > 3000 ? "#ef4444" : "#10b981" }}>{fmtDur(e.duration)}</span></div>}
                  <div style={{ marginTop: 8, paddingTop: 8, borderTop: "1px solid var(--divider)", color: "var(--text3)", whiteSpace: "pre-wrap", wordBreak: "break-all" }}>{e.message}</div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </P>
  );
}

// ─── CSV EXPORT ───────────────────────────────────────────────────────────────
function buildCSV(report: RelatorioLegado | null, extras: any, errors: ErrorEntry[]) {
  const kpis = report?.overview?.kpis;
  const rows: string[][] = [
    [`Relatório Completo Inserth — ${formatarComFormato(new Date(), { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" })}`], [""],
    ["=== KPIs PRINCIPAIS ==="], ["Métrica","Valor"],
    ["MRR", formatarMoedaCompacta(kpis?.mrr ?? 0)], ["ARR", formatarMoedaCompacta(kpis?.arr ?? 0)],
    ["Despesas", formatarMoedaCompacta(kpis?.expenses ?? 0)], ["Lucro", formatarMoedaCompacta(kpis?.profit ?? 0)],
    ["Margem", `${kpis?.profitMargin ?? 0}%`], ["Usuários Ativos", String(kpis?.activeUsers ?? 0)],
    ["Tarefas Concluídas", `${kpis?.tasksDone ?? 0}/${kpis?.tasksTotal ?? 0}`],
    ["Mensagens", String(kpis?.messagesSent ?? 0)], ["NPS", String(kpis?.npsScore ?? 0)],
    ["Churn Rate", `${kpis?.churnRate ?? 0}%`], ["Tickets Abertos", String(kpis?.openTickets ?? 0)],
    ["Uptime", `${kpis?.uptime ?? 0}%`], [""],
    ["=== EQUIPE ==="], ["Nome","Dept","Cargo","Score","Tarefas","Mensagens","Commits"],
    ...(report?.team ?? []).map(m => [m.name, m.dept, m.roleName, String(m.score), String(m.tasks), String(m.messages), String(m.commits)]),
    [""], ["=== FINANCEIRO ==="], ["Mês","Receita","Despesas","Lucro","Margem%"],
    ...(report?.financial ?? []).map(f => [f.month, String(f.revenue), String(f.expenses), String(f.profit), String(f.margin)]),
    [""], ["=== DESPESAS ==="], ["Categoria","Valor","Percentual"],
    ...(report?.expenses ?? []).map(e => [e.category, String(e.val), `${e.pct}%`]),
    [""], ["=== ATIVIDADE ==="], ["Dia","Tarefas","Mensagens","Commits"],
    ...(report?.activity ?? []).map(a => [a.day, String(a.tasks), String(a.messages), String(a.commits)]),
    [""], ["=== NPS ==="], ["Score", String(report?.nps?.score ?? 0)], ["Respondentes", String(report?.nps?.respondents ?? 0)],
    ...(report?.nps?.distribution ?? []).map(d => [d.label, `${d.pct}%`, String(d.count)]),
    [""], ["=== OPERAÇÕES ==="],
    ["Uptime", `${report?.operations?.uptime ?? 0}%`], ["MTTR", `${report?.operations?.mttr ?? 0}h`],
    ["Incidentes", String(report?.operations?.incidentsThisMonth ?? 0)], ["Deploy/sem", String(report?.operations?.deployFrequency ?? 0)],
    ...(report?.operations?.systems ?? []).map(s => [s.name, s.status, s.uptime]),
    [""], ["=== TAREFAS ==="], ["Total","Pendentes","Concluídas","Urgentes"],
    [String(extras.taskStats?.total ?? 0), String(extras.taskStats?.pending ?? 0), String(extras.taskStats?.done ?? 0), String(extras.taskStats?.urgent ?? 0)],
    [""], ["=== SAÚDE FINANCEIRA ==="],
    ["Receita", formatarMoedaCompacta(extras.health?.revenue ?? 0)], ["Despesas", formatarMoedaCompacta(extras.health?.expenses ?? 0)],
    ["Lucro", formatarMoedaCompacta(extras.health?.profit ?? 0)], ["Margem", `${extras.health?.margin ?? 0}%`],
    ["Custo/Colaborador", formatarMoedaCompacta(extras.health?.costPerEmployee ?? 0)], ["Headcount", String(extras.health?.headcount ?? 0)],
    ["Health Score", String(extras.health?.healthScore ?? 0)],
    [""], ["=== CONVITES ==="],
    ["Total","Ativos","Usados","Revogados","Expirados"],
    [String(extras.inviteStats?.total ?? 0), String(extras.inviteStats?.active ?? 0), String(extras.inviteStats?.used ?? 0), String(extras.inviteStats?.revoked ?? 0), String(extras.inviteStats?.expired ?? 0)],
    [""], ["=== LOG DE DIAGNÓSTICO ==="],
    ["Timestamp","Severidade","Endpoint","Label","Status HTTP","Duração","Mensagem"],
    ...errors.map(e => [
      e.ts.toISOString(), e.severity.toUpperCase(), e.endpoint, e.label,
      e.status ? String(e.status) : "—", e.duration !== undefined ? fmtDur(e.duration) : "—", e.message
    ]),
  ];
  return "\uFEFF" + rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
}

// ─── TYPES ────────────────────────────────────────────────────────────────────
type Tab = "overview" | "financial" | "team" | "activity" | "customers" | "operations" | "platform" | "diagnostics";

// ─── MAIN ─────────────────────────────────────────────────────────────────────
export function PageReports() {
  const [tab, setTab] = useState<Tab>("overview");
  const [period, setPeriod] = useState("current");
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [showExport, setShowExport] = useState(false);
  const [teamSort, setTeamSort] = useState<"score" | "tasks" | "messages" | "commits">("score");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [errorLog, setErrorLog] = useState<ErrorEntry[]>([]);

  // Report data
  const [report, setReport] = useState<RelatorioLegado | null>(null);
  const [health, setHealth] = useState<FinanceHealthStats | null>(null);
  const [payroll, setPayroll] = useState<FinanceTeamPayroll | null>(null);
  const [taskStats, setTaskStats] = useState<any>(null);
  const [taskChart, setTaskChart] = useState<any[]>([]);
  const [msgChart, setMsgChart] = useState<any[]>([]);
  const [team, setTeam] = useState<any[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [okrs, setOkrs] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [inviteStats, setInviteStats] = useState<any>(null);

  const addLog = useCallback((entry: Omit<ErrorEntry, "id">) => {
    setErrorLog(prev => [{ ...entry, id: `${Date.now()}-${Math.random().toString(36).slice(2)}` }, ...prev].slice(0, 100));
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setErr(null);

    const endpoints = [
      { key: "report",       label: "Relatório Completo",    fn: () => reportsApi.getFull(period === "current" ? undefined : period) },
      { key: "health",       label: "Saúde Financeira",      fn: () => financeApi.getHealth() },
      { key: "payroll",      label: "Folha de Pagamento",     fn: () => financeApi.getTeamPayroll() },
      { key: "taskStats",    label: "Estatísticas de Tarefas",fn: () => fetchTaskStats() },
      { key: "taskChart",    label: "Gráfico de Tarefas",     fn: () => fetchTasksChart() },
      { key: "msgChart",     label: "Gráfico de Mensagens",   fn: () => fetchMessagesChart() },
      { key: "team",         label: "Equipe",                 fn: () => fetchTeam() },
      { key: "activity",     label: "Atividade",              fn: () => fetchActivity() },
      { key: "projects",     label: "Projetos",               fn: () => fetchProjects() },
      { key: "okrs",         label: "OKRs",                   fn: () => fetchOKRs() },
      { key: "announcements",label: "Anúncios",               fn: () => fetchAnnouncements() },
      { key: "invites",      label: "Convites",               fn: () => invitesApi.stats().catch(() => null) },
    ];

    const results = await Promise.all(
      endpoints.map(async ep => {
        const t0 = performance.now();
        try {
          const value = await ep.fn();
          const dur = Math.round(performance.now() - t0);
          if (dur > 3000) {
            addLog({ ts: new Date(), endpoint: ep.key, label: `Resposta lenta: ${ep.label}`, message: `Endpoint demorou ${fmtDur(dur)} para responder. Considere otimização no backend.`, severity: "warn", duration: dur });
          }
          if (value == null) {
            addLog({ ts: new Date(), endpoint: ep.key, label: `Dados vazios: ${ep.label}`, message: `O endpoint retornou valor nulo ou indefinido. Exibindo dados parciais.`, severity: "warn", duration: dur });
          }
          return { status: "fulfilled", value, dur };
        } catch (e: any) {
          const dur = Math.round(performance.now() - t0);
          const msg = e?.message ?? String(e);
          const status = e?.status ?? e?.response?.status;
          addLog({
            ts: new Date(), endpoint: ep.key, label: `Falha: ${ep.label}`,
            message: msg, severity: "error", status, duration: dur,
          });
          return { status: "rejected", reason: e, dur };
        }
      })
    );

    const [r, h, pr, ts, tc, mc, tm, act, proj, ok, ann, inv] = results;

    if (r.status === "fulfilled" && r.value) setReport(paraLegado(r.value as FullReport));
    if (h.status === "fulfilled" && h.value) setHealth(h.value as any);
    if (pr.status === "fulfilled" && pr.value) setPayroll(pr.value as any);
    if (ts.status === "fulfilled" && ts.value) setTaskStats(ts.value as any);
    if (tc.status === "fulfilled" && tc.value) setTaskChart(tc.value as any);
    if (mc.status === "fulfilled" && mc.value) setMsgChart(mc.value as any);
    if (tm.status === "fulfilled" && tm.value) setTeam(tm.value as any);
    if (act.status === "fulfilled" && act.value) setActivity(act.value as any);
    if (proj.status === "fulfilled" && proj.value) setProjects(proj.value as any);
    if (ok.status === "fulfilled" && ok.value) setOkrs(ok.value as any);
    if (ann.status === "fulfilled" && ann.value) setAnnouncements(ann.value as any);
    if (inv.status === "fulfilled") setInviteStats(inv.value);

    const failCount = results.filter(r => r.status === "rejected").length;
    if (failCount > 0) {
      setErr(`${failCount} de ${endpoints.length} endpoints falharam. Dados parciais exibidos.`);
    }
    setLastUpdated(new Date());
    setLoading(false);
  }, [period, addLog]);

  useEffect(() => { load(); }, [load]);

  const kpis = report?.overview?.kpis;
  const sortedTeam = (report?.team ?? []).slice().sort((a, b) =>
    teamSort === "tasks" ? b.tasks - a.tasks : teamSort === "messages" ? b.messages - a.messages : teamSort === "commits" ? b.commits - a.commits : b.score - a.score
  );
  const nps = report?.nps?.score ?? 0;
  const ops = report?.operations;

  const errorCount = errorLog.filter(e => e.severity === "error" && !e.resolved).length;
  const warnCount = errorLog.filter(e => e.severity === "warn" && !e.resolved).length;

  const doExport = () => {
    const csv = buildCSV(report, { taskStats, health, inviteStats }, errorLog);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `relatorio_completo_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click(); URL.revokeObjectURL(url);
    setShowExport(false);
  };

  return (
    <>
      <style>{`
        @keyframes rp-spin { to { transform: rotate(360deg); } }
        @keyframes rp-pulse { 0%,100% { opacity:.45; } 50% { opacity:1; } }
        @keyframes rp-in { from { opacity:0; transform:translateY(9px); } to { opacity:1; transform:none; } }
        @keyframes rp-badge-pulse { 0%,100%{transform:scale(1)} 50%{transform:scale(1.15)} }
        .rp-row:hover { background: var(--surface-inset) !important; }
        .rp-tab { padding:8px 16px; border-radius:9px; border:none; background:transparent; color:var(--text3); font-weight:700; font-size:12px; cursor:pointer; display:flex; align-items:center; gap:6px; transition:all .15s; white-space:nowrap; }
        .rp-tab.on { background:var(--glass-bg); color:var(--text); box-shadow:var(--glass-shadow-card); }
        .rp-badge { display:inline-flex; align-items:center; padding:2px 8px; border-radius:20px; font-size:10px; font-weight:700; }
        .rp-diag-badge { animation: rp-badge-pulse 2s ease infinite; }
        .rp-hover-row:hover { background: var(--surface-inset); }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,.1); border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,.2); }
      `}</style>

      <div style={{ height: "100%", overflowY: "auto", padding: "24px 28px 48px", display: "flex", flexDirection: "column", gap: 18 }}>

        {/* HEADER */}
        <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
          <div>
            <h1 style={{ fontSize: 24, fontWeight: 900, color: "var(--text)", letterSpacing: "-.05em", lineHeight: 1 }}>
              Central de Relatórios
            </h1>
            <div style={{ fontSize: 12.5, color: "var(--text3)", marginTop: 5, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span>Todos os dados via API em tempo real</span>
              {lastUpdated && <><span style={{ opacity: .4 }}>·</span><span>Atualizado {formatarComFormato(lastUpdated, { hour: "2-digit", minute: "2-digit" })}</span></>}
              {loading && <><span style={{ opacity: .4 }}>·</span><Spin/><span>Carregando…</span></>}
              {(errorCount > 0 || warnCount > 0) && !loading && (
                <span style={{ display: "flex", alignItems: "center", gap: 5, cursor: "pointer" }} onClick={() => setTab("diagnostics")}>
                  {errorCount > 0 && <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11.5, color: "#ef4444", fontWeight: 700, background: "rgba(239,68,68,.12)", padding: "2px 8px", borderRadius: 6, border: "1px solid rgba(239,68,68,.25)" }}>
                    <Ico n="bug" s={11}/> {errorCount} erro{errorCount !== 1 ? "s" : ""}
                  </span>}
                  {warnCount > 0 && <span style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 11.5, color: "#f59e0b", fontWeight: 700, background: "rgba(245,158,11,.12)", padding: "2px 8px", borderRadius: 6, border: "1px solid rgba(245,158,11,.25)" }}>
                    <Ico n="alert-tri" s={11}/> {warnCount} aviso{warnCount !== 1 ? "s" : ""}
                  </span>}
                </span>
              )}
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <select value={period} onChange={e => setPeriod(e.target.value)}
              style={{ padding: "7px 12px", borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--glass-bg)", color: "var(--text)", fontSize: 12.5, fontWeight: 600, cursor: "pointer", outline: "none" }}>
              <option value="current">Mês Atual</option>
              <option value="last_month">Mês Anterior</option>
              <option value="q1">Q1 2025</option>
              <option value="2024">Ano 2024</option>
            </select>
            <div style={{ position: "relative" }}>
              <button onClick={() => setShowExport(v => !v)} style={{ padding: "7px 13px", borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--glass-bg)", color: "var(--text2)", fontSize: 12, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
                <Ico n="download" s={13}/>Exportar<Ico n="chevron" s={11}/>
              </button>
              {showExport && (
                <div style={{ position: "absolute", right: 0, top: "calc(100% + 4px)", zIndex: 300, background: "var(--glass-bg-heavy,rgba(18,18,20,.98))", border: "1px solid var(--glass-border)", borderRadius: 12, boxShadow: "0 8px 32px rgba(0,0,0,.4)", overflow: "hidden", minWidth: 220 }}>
                  <div onClick={doExport} style={{ padding: "11px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", color: "var(--text)", display: "flex", alignItems: "center", gap: 8 }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-inset)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "")}>
                    <Ico n="download" s={14}/>📊 CSV Completo + Log
                  </div>
                  <div onClick={() => { const j = JSON.stringify({ report, health, payroll, taskStats, errorLog }, null, 2); const b = new Blob([j],{type:"application/json"}); const u = URL.createObjectURL(b); const a = document.createElement("a"); a.href=u; a.download=`relatorio_${new Date().toISOString().slice(0,10)}.json`; a.click(); URL.revokeObjectURL(u); setShowExport(false); }}
                    style={{ padding: "11px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", color: "var(--text)", borderTop: "1px solid var(--divider)", display: "flex", alignItems: "center", gap: 8 }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-inset)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "")}>
                    <Ico n="folder" s={14}/>📁 JSON Completo (debug)
                  </div>
                  <div onClick={() => setShowExport(false)} style={{ padding: "11px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer", color: "var(--text4)", borderTop: "1px solid var(--divider)" }}
                    onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-inset)")}
                    onMouseLeave={e => (e.currentTarget.style.background = "")}>
                    ✕ Fechar
                  </div>
                </div>
              )}
            </div>
            <button onClick={load} disabled={loading} style={{ padding: "7px 14px", borderRadius: 9, border: "none", background: loading ? "rgba(59,130,246,.5)" : "#3b82f6", color: "#fff", fontSize: 12, fontWeight: 700, cursor: loading ? "not-allowed" : "pointer", display: "flex", alignItems: "center", gap: 6, transition: "background .2s" }}>
              {loading ? <Spin/> : <Ico n="refresh" s={13}/>}
              {loading ? "Carregando…" : "Atualizar"}
            </button>
          </div>
        </div>

        {/* ERROR BANNER */}
        {err && (
          <div style={{ padding: "11px 15px", borderRadius: 11, background: "rgba(255,59,48,.08)", border: "1px solid rgba(255,59,48,.2)", color: "#ff3b30", fontSize: 12.5, display: "flex", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", gap: 7, alignItems: "center" }}>
              <Ico n="alert-tri" s={15}/>{err}
            </div>
            <button onClick={() => setTab("diagnostics")} style={{ fontSize: 11, color: "#ff3b30", background: "rgba(255,59,48,.15)", border: "1px solid rgba(255,59,48,.3)", borderRadius: 7, padding: "3px 10px", cursor: "pointer", fontWeight: 700 }}>
              Ver diagnóstico →
            </button>
          </div>
        )}

        {/* TABS */}
        <div style={{ display: "flex", gap: 3, background: "var(--surface-inset)", borderRadius: 13, padding: 3, flexWrap: "wrap" }}>
          {([
            { k: "overview",     l: "Visão Geral",    i: "bar-chart" },
            { k: "financial",    l: "Financeiro",     i: "dollar" },
            { k: "team",         l: "Equipe",          i: "users" },
            { k: "activity",     l: "Atividade",       i: "activity" },
            { k: "customers",    l: "Clientes & NPS",  i: "star" },
            { k: "operations",   l: "Operações",       i: "cpu" },
            { k: "platform",     l: "Plataforma",      i: "layers" },
            { k: "diagnostics",  l: `Diagnóstico${errorLog.filter(e=>!e.resolved).length > 0 ? ` (${errorLog.filter(e=>!e.resolved).length})` : ""}`, i: "terminal" },
          ] as const).map(t => (
            <button key={t.k} onClick={() => setTab(t.k as Tab)}
              className={`rp-tab${tab === t.k ? " on" : ""}`}
              style={{ color: t.k === "diagnostics" && errorCount > 0 && tab !== "diagnostics" ? "#ef4444" : undefined }}>
              <Ico n={t.i} s={12} w={2}/>{t.l}
            </button>
          ))}
        </div>

        {/* CONTENT */}
        <div key={tab} style={{ animation: "rp-in .25s cubic-bezier(.2,.8,.2,1) both", display: "flex", flexDirection: "column", gap: 14 }}>

          {/* ══════════════ DIAGNOSTICS ══════════════ */}
          {tab === "diagnostics" && (
            <>
              {/* Summary cards */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 11 }}>
                {[
                  { label: "Total de Logs", val: errorLog.length, color: "#3b82f6", icon: "terminal" },
                  { label: "Erros Ativos", val: errorLog.filter(e => e.severity === "error" && !e.resolved).length, color: "#ef4444", icon: "bug" },
                  { label: "Avisos Ativos", val: errorLog.filter(e => e.severity === "warn" && !e.resolved).length, color: "#f59e0b", icon: "alert-tri" },
                  { label: "Endpoints OK", val: errorLog.length === 0 ? 12 : Math.max(0, 12 - errorLog.filter(e => e.severity === "error").length), color: "#10b981", icon: "shield" },
                ].map(k => <KPI key={k.label} {...k} sub={undefined} spark={undefined} trend={undefined}/>)}
              </div>

              {/* Error log */}
              <ErrorLogPanel
                errors={errorLog}
                onClear={() => setErrorLog([])}
                onDismiss={id => setErrorLog(prev => prev.map(e => e.id === id ? { ...e, resolved: true } : e))}
              />

              {/* Endpoint health table */}
              <P>
                <PH title="Status dos Endpoints" sub="Última verificação"/>
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid var(--divider)" }}>
                        {["Endpoint", "Label", "Status", "Última duração", "Erros recentes", "Dados"].map(h => (
                          <th key={h} style={{ padding: "10px 16px", textAlign: "left", fontSize: 10, fontWeight: 800, color: "var(--text4)", textTransform: "uppercase", letterSpacing: ".06em", whiteSpace: "nowrap" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { ep: "report",        label: "Relatório Completo",    data: report },
                        { ep: "health",        label: "Saúde Financeira",      data: health },
                        { ep: "payroll",       label: "Folha de Pagamento",     data: payroll },
                        { ep: "taskStats",     label: "Stats de Tarefas",       data: taskStats },
                        { ep: "taskChart",     label: "Gráfico de Tarefas",     data: taskChart.length > 0 ? taskChart : null },
                        { ep: "msgChart",      label: "Gráfico de Mensagens",   data: msgChart.length > 0 ? msgChart : null },
                        { ep: "team",          label: "Equipe",                 data: team.length > 0 ? team : null },
                        { ep: "activity",      label: "Atividade",              data: activity.length > 0 ? activity : null },
                        { ep: "projects",      label: "Projetos",               data: projects.length > 0 ? projects : null },
                        { ep: "okrs",          label: "OKRs",                   data: okrs.length > 0 ? okrs : null },
                        { ep: "announcements", label: "Anúncios",               data: announcements.length > 0 ? announcements : null },
                        { ep: "invites",       label: "Convites",               data: inviteStats },
                      ].map((row) => {
                        const epErrors = errorLog.filter(e => e.endpoint === row.ep && e.severity === "error");
                        const epWarns  = errorLog.filter(e => e.endpoint === row.ep && e.severity === "warn");
                        const lastLog = errorLog.find(e => e.endpoint === row.ep);
                        const hasErr = epErrors.length > 0;
                        const ok = !hasErr && row.data !== null && row.data !== undefined;
                        const sc = ok ? "#10b981" : hasErr ? "#ef4444" : "#f59e0b";
                        return (
                          <tr key={row.ep} className="rp-hover-row" style={{ borderBottom: "1px solid var(--divider)", transition: "background .1s" }}>
                            <td style={{ padding: "10px 16px" }}>
                              <span style={{ fontFamily: "monospace", fontSize: 11.5, color: "#06b6d4", background: "rgba(6,182,212,.08)", padding: "2px 8px", borderRadius: 5 }}>{row.ep}</span>
                            </td>
                            <td style={{ padding: "10px 16px", fontSize: 12.5, color: "var(--text2)", fontWeight: 600 }}>{row.label}</td>
                            <td style={{ padding: "10px 16px" }}>
                              <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11, fontWeight: 700, color: sc, background: `${sc}15`, padding: "3px 9px", borderRadius: 6, border: `1px solid ${sc}30` }}>
                                <span style={{ width: 6, height: 6, borderRadius: "50%", background: sc, display: "inline-block" }}/>
                                {ok ? "Online" : hasErr ? "Falhou" : "Aviso"}
                              </span>
                            </td>
                            <td style={{ padding: "10px 16px", fontSize: 11.5, color: lastLog?.duration && lastLog.duration > 3000 ? "#f59e0b" : "var(--text4)", fontFamily: "monospace" }}>
                              {lastLog?.duration !== undefined ? fmtDur(lastLog.duration) : loading ? "…" : "—"}
                            </td>
                            <td style={{ padding: "10px 16px" }}>
                              {epErrors.length > 0 ? <span style={{ fontSize: 11, color: "#ef4444", fontWeight: 700 }}>{epErrors.length}x erro</span>
                                : epWarns.length > 0 ? <span style={{ fontSize: 11, color: "#f59e0b", fontWeight: 700 }}>{epWarns.length}x aviso</span>
                                : <span style={{ fontSize: 11, color: "var(--text4)" }}>—</span>}
                            </td>
                            <td style={{ padding: "10px 16px" }}>
                              <span style={{ fontSize: 11, color: row.data !== null && row.data !== undefined ? "#10b981" : "var(--text4)", fontWeight: 600 }}>
                                {row.data !== null && row.data !== undefined ? "✓ disponível" : loading ? "carregando…" : "✗ ausente"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </P>

              {/* Warnings about data quality */}
              {!loading && (
                <P>
                  <PH title="Alertas de Qualidade de Dados"/>
                  <div style={{ padding: "12px 18px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
                    {[
                      { condition: !report, label: "Relatório principal não carregado", msg: "Dados de KPIs, equipe, financeiro, NPS e operações podem estar ausentes.", sev: "error" as const },
                      { condition: !health, label: "Saúde financeira indisponível", msg: "Métricas de health score, margem e custo por colaborador ausentes.", sev: "warn" as const },
                      { condition: !payroll, label: "Folha de pagamento indisponível", msg: "Dados de salário e headcount não serão exibidos na aba Financeiro.", sev: "warn" as const },
                      { condition: team.length === 0, label: "Lista de equipe vazia", msg: "Nenhum membro de equipe foi retornado. Verifique permissões de acesso.", sev: "warn" as const },
                      { condition: projects.length === 0, label: "Projetos não carregados", msg: "A listagem de projetos ativos está vazia.", sev: "info" as const },
                      { condition: okrs.length === 0, label: "OKRs não encontrados", msg: "Nenhum objetivo/resultado-chave foi retornado pela API.", sev: "info" as const },
                      { condition: !inviteStats, label: "Estatísticas de convites indisponíveis", msg: "Métricas de convite não serão exibidas.", sev: "info" as const },
                    ].filter(w => w.condition).map((w, i) => (
                      <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "10px 12px", borderRadius: 10,
                        background: w.sev === "error" ? "rgba(239,68,68,.06)" : w.sev === "warn" ? "rgba(245,158,11,.06)" : "rgba(59,130,246,.06)",
                        border: `1px solid ${w.sev === "error" ? "rgba(239,68,68,.2)" : w.sev === "warn" ? "rgba(245,158,11,.2)" : "rgba(59,130,246,.2)"}` }}>
                        <Ico n={w.sev === "error" ? "bug" : w.sev === "warn" ? "alert-tri" : "info"} s={14}
                          w={2} />
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 700, color: w.sev === "error" ? "#ef4444" : w.sev === "warn" ? "#f59e0b" : "#3b82f6", marginBottom: 2 }}>{w.label}</div>
                          <div style={{ fontSize: 11.5, color: "var(--text3)" }}>{w.msg}</div>
                        </div>
                      </div>
                    ))}
                    {[!report, !health, !payroll, team.length === 0, projects.length === 0, okrs.length === 0, !inviteStats].every(c => !c) && (
                      <div style={{ textAlign: "center", padding: "16px", color: "#10b981", fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                        <Ico n="check" s={16}/>Todos os dados foram carregados com sucesso.
                      </div>
                    )}
                  </div>
                </P>
              )}
            </>
          )}

          {/* ══════════════ OVERVIEW ══════════════ */}
          {tab === "overview" && (
            <>
              {/* Primary KPIs row 1 */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 11 }}>
                {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:16, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", borderRadius:16 }}><Skel h={80}/></div>) : [
                  { label:"MRR",           val:formatarMoedaCompacta(kpis?.mrr??0),          color:"#3b82f6", icon:"dollar",      spark:(report?.financial??[]).map(f=>f.revenue), trend:{v:12,up:true} },
                  { label:"ARR",           val:formatarMoedaCompacta(kpis?.arr??0),          color:"#10b981", icon:"trending-up", spark:(report?.financial??[]).map(f=>f.revenue), trend:{v:12,up:true} },
                  { label:"Lucro Líquido", val:formatarMoedaCompacta(kpis?.profit??0),       color:"#8b5cf6", icon:"percent",     spark:(report?.financial??[]).map(f=>f.profit), trend:{v:18,up:true} },
                  { label:"Margem Lucro",  val:`${kpis?.profitMargin??0}%`,  color:"#f59e0b", icon:"pie",        spark:(report?.financial??[]).map(f=>f.margin), trend:{v:2,up:true} },
                ].map(k=><KPI key={k.label} {...k} sub={undefined}/>)}
              </div>

              {/* Primary KPIs row 2 */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 11 }}>
                {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:14, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", borderRadius:16 }}><Skel h={70}/></div>) : [
                  { label:"Usuários Ativos",    val:fmtN(kpis?.activeUsers??0),   color:"#3b82f6", icon:"users",   trend:{v:5,up:true} },
                  { label:"Tarefas Concluídas", val:`${kpis?.tasksDone??0}/${kpis?.tasksTotal??0}`, color:"#10b981", icon:"check", trend:{v:8,up:true} },
                  { label:"NPS Score",          val:String(kpis?.npsScore??0),     color:nps>=50?"#10b981":"#f59e0b", icon:"star", trend:{v:6,up:true} },
                  { label:"Churn Rate",         val:`${kpis?.churnRate??0}%`,      color:"#f59e0b", icon:"percent", trend:{v:4,up:false} },
                ].map(k=><KPI key={k.label} {...k} sub={undefined}/>)}
              </div>

              {/* Adicional KPIs: tickets, mensagens, uptime, commits */}
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 11 }}>
                {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:14, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", borderRadius:16 }}><Skel h={60}/></div>) : [
                  { label:"Tickets Abertos",   val:String(kpis?.openTickets??0),  color:"#ef4444", icon:"inbox",    sub:"em atendimento" },
                  { label:"Mensagens Enviadas", val:fmtN(kpis?.messagesSent??0),  color:"#06b6d4", icon:"message",  spark:msgChart.map(m=>m.messages??0) },
                  { label:"Uptime",             val:`${kpis?.uptime??0}%`,         color:kpis?.uptime??0>=99?"#10b981":"#f59e0b", icon:"shield", sub:"SLA 99.5%" },
                  { label:"Commits",            val:fmtN(sortedTeam.reduce((s,m)=>s+(m.commits??0),0)), color:"#8b5cf6", icon:"layers", sub:"total do período" },
                ].map(k=><KPI key={k.label} {...k} trend={undefined}/>)}
              </div>

              {/* Financial trend + Goals */}
              <div style={{ display: "grid", gridTemplateColumns: "1.6fr 1fr", gap: 14 }}>
                <P>
                  <PH title="Tendência Financeira" sub="Receita, despesas e lucro" right={
                    <div style={{ display:"flex", gap:8 }}>
                      {[{label:"Receita",color:"#10b981"},{label:"Despesas",color:"#ef4444"},{label:"Lucro",color:"#3b82f6"}].map(s=>(
                        <div key={s.label} style={{ display:"flex", alignItems:"center", gap:4, fontSize:10.5, color:"var(--text3)", fontWeight:600 }}>
                          <div style={{ width:7,height:7,borderRadius:"50%",background:s.color }}/>{s.label}
                        </div>
                      ))}
                    </div>
                  }/>
                  <div style={{ padding:"14px 16px 12px" }}>
                    {loading ? <Skel h={180}/> : <LineChart data={report?.financial??[]} series={[{key:"revenue",label:"Receita",color:"#10b981"},{key:"expenses",label:"Despesas",color:"#ef4444"},{key:"profit",label:"Lucro",color:"#3b82f6"}]} height={185}/>}
                  </div>
                </P>
                <P>
                  <PH title="Metas do Período" sub="Progresso atual"/>
                  <div style={{ padding:"14px 18px 18px", display:"flex", flexDirection:"column", gap:13 }}>
                    {loading ? Array.from({length:4}).map((_,i)=><Skel key={i} h={34}/>) : [
                      { label:"MRR",        cur:(kpis?.mrr??0)/1000,   target:140, unit:"k",   color:"#3b82f6", lower:false },
                      { label:"NPS Score",  cur:kpis?.npsScore??0,      target:70,  unit:"pts", color:"#10b981", lower:false },
                      { label:"Churn Rate", cur:kpis?.churnRate??0,     target:2.5, unit:"%",   color:"#f59e0b", lower:true  },
                      { label:"Tickets",    cur:kpis?.openTickets??0,   target:30,  unit:"",    color:"#8b5cf6", lower:true  },
                    ].map(g => {
                      const ok = g.lower ? g.cur <= g.target : g.cur >= g.target;
                      const pct = clamp(g.lower ? (g.target/Math.max(g.cur,.01))*100 : (g.cur/g.target)*100);
                      return (
                        <div key={g.label}>
                          <div style={{ display:"flex", justifyContent:"space-between", marginBottom:5 }}>
                            <span style={{ fontSize:12.5, fontWeight:600, color:"var(--text2)" }}>{g.label}</span>
                            <span style={{ fontSize:12, fontWeight:800, color:ok?"#10b981":"#f59e0b" }}>
                              {typeof g.cur==="number"&&g.cur%1!==0?g.cur.toFixed(1):g.cur}{g.unit} {ok?"✓":`/ ${g.target}${g.unit}`}
                            </span>
                          </div>
                          <BarAnim v={pct} c={ok?"#10b981":g.color} h={7}/>
                        </div>
                      );
                    })}
                  </div>
                </P>
              </div>

              {/* Health + OKRs */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
                <P>
                  <PH title="Saúde Financeira" right={
                    health && <div style={{ fontSize:20, fontWeight:900, color:health.healthScore>=70?"#10b981":health.healthScore>=50?"#f59e0b":"#ef4444" }}>{health.healthScore}<span style={{ fontSize:11, color:"var(--text4)", fontWeight:600 }}>/100</span></div>
                  }/>
                  <div style={{ padding:"14px 18px 16px", display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                    {loading ? Array.from({length:6}).map((_,i)=><Skel key={i} h={48}/>) : [
                      { label:"Receita",          val:formatarMoedaCompacta(health?.revenue??0),         color:"#10b981" },
                      { label:"Despesas",          val:formatarMoedaCompacta(health?.expenses??0),        color:"#ef4444" },
                      { label:"Lucro",             val:formatarMoedaCompacta(health?.profit??0),          color:"#8b5cf6" },
                      { label:"Margem",            val:`${health?.margin??0}%`,           color:"#f59e0b" },
                      { label:"Custo/Colaborador", val:formatarMoedaCompacta(health?.costPerEmployee??0), color:"#06b6d4" },
                      { label:"Headcount",         val:String(health?.headcount??0),     color:"#3b82f6" },
                    ].map(m=>(
                      <div key={m.label} style={{ padding:"9px 11px", borderRadius:11, background:"var(--surface-inset)" }}>
                        <div style={{ fontSize:9.5, color:"var(--text4)", fontWeight:600, textTransform:"uppercase", letterSpacing:".05em" }}>{m.label}</div>
                        <div style={{ fontSize:16, fontWeight:900, color:m.color, letterSpacing:"-.04em", marginTop:3 }}>{m.val}</div>
                      </div>
                    ))}
                  </div>
                </P>
                <P>
                  <PH title="OKRs em Andamento" sub={`${okrs.length} objetivos`}/>
                  <div style={{ padding:"10px 0" }}>
                    {loading ? Array.from({length:3}).map((_,i)=><div key={i} style={{ padding:"10px 18px" }}><Skel h={32}/></div>) : okrs.length ? okrs.slice(0,5).map((o:any,i)=>(
                      <div key={o.id??i} style={{ padding:"10px 18px", borderBottom:i<Math.min(okrs.length-1,4)?"1px solid var(--divider)":"none" }}>
                        <div style={{ display:"flex", justifyContent:"space-between", marginBottom:5 }}>
                          <span style={{ fontSize:12.5, fontWeight:700, color:"var(--text)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap", maxWidth:"65%" }}>{o.title}</span>
                          <span style={{ fontSize:12, fontWeight:900, color:o.progress>=80?"#10b981":o.progress>=50?"#f59e0b":"#ef4444" }}>{o.progress}%</span>
                        </div>
                        <BarAnim v={o.progress??0} c={o.progress>=80?"#10b981":o.progress>=50?"#f59e0b":"#ef4444"} h={5} d={i*50}/>
                        {o.description&&<div style={{ fontSize:10.5, color:"var(--text4)", marginTop:4 }}>{o.description}</div>}
                      </div>
                    )) : <div style={{ padding:"20px 18px", textAlign:"center", color:"var(--text4)", fontSize:12.5 }}>Nenhum OKR cadastrado</div>}
                  </div>
                </P>
              </div>

              {/* Announcements */}
              {(loading || announcements.length > 0) && (
                <P>
                  <PH title="Comunicados Recentes" sub={`${announcements.length} comunicados`}/>
                  <div style={{ padding:"8px 0", maxHeight:240, overflowY:"auto" }}>
                    {loading ? Array.from({length:3}).map((_,i)=><div key={i} style={{ padding:"12px 18px" }}><Skel h={28}/></div>)
                      : announcements.slice(0,6).map((a:any,i)=>(
                      <div key={a.id??i} style={{ display:"flex", alignItems:"flex-start", gap:12, padding:"12px 18px", borderBottom:i<Math.min(announcements.length-1,5)?"1px solid var(--divider)":"none" }}
                        className="rp-hover-row">
                        <div style={{ width:32,height:32,borderRadius:9,background:"rgba(59,130,246,.12)",display:"flex",alignItems:"center",justifyContent:"center",color:"#3b82f6",flexShrink:0 }}>
                          <Ico n="megaphone" s={14}/>
                        </div>
                        <div style={{ flex:1 }}>
                          <div style={{ fontSize:12.5, fontWeight:700, color:"var(--text)" }}>{a.title??a.subject??a.text}</div>
                          {a.body && <div style={{ fontSize:11.5, color:"var(--text4)", marginTop:3, display:"-webkit-box", WebkitLineClamp:2, WebkitBoxOrient:"vertical", overflow:"hidden" }}>{a.body}</div>}
                        </div>
                        <div style={{ fontSize:11, color:"var(--text4)", whiteSpace:"nowrap", flexShrink:0 }}>{a.time??a.createdAt??""}</div>
                      </div>
                    ))}
                  </div>
                </P>
              )}
            </>
          )}

          {/* ══════════════ FINANCIAL ══════════════ */}
          {tab === "financial" && (
            <>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:11 }}>
                {loading ? Array.from({length:3}).map((_,i)=><div key={i} style={{ padding:16, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", borderRadius:16 }}><Skel h={80}/></div>) : [
                  { label:"Receita",   val:formatarMoedaCompacta(kpis?.mrr??0),     color:"#10b981", icon:"trending-up",spark:(report?.financial??[]).map(f=>f.revenue) },
                  { label:"Despesas",  val:formatarMoedaCompacta(kpis?.expenses??0), color:"#ef4444", icon:"trending-dn",spark:(report?.financial??[]).map(f=>f.expenses) },
                  { label:"Lucro",     val:formatarMoedaCompacta(kpis?.profit??0),   color:"#8b5cf6", icon:"dollar",     spark:(report?.financial??[]).map(f=>f.profit) },
                ].map(k=><KPI key={k.label} {...k} sub={undefined} trend={undefined}/>)}
              </div>

              <P>
                <PH title="Tendência Mensal Completa" sub="Receita · Despesas · Lucro · Margem" right={
                  <div style={{ display:"flex", gap:8 }}>
                    {[{l:"Receita",c:"#10b981"},{l:"Despesas",c:"#ef4444"},{l:"Lucro",c:"#3b82f6"},{l:"Margem %",c:"#f59e0b"}].map(s=>(
                      <div key={s.l} style={{ display:"flex", alignItems:"center", gap:4, fontSize:10.5, color:"var(--text3)", fontWeight:600 }}>
                        <div style={{ width:7,height:7,borderRadius:"50%",background:s.c }}/>{s.l}
                      </div>
                    ))}
                  </div>
                }/>
                <div style={{ padding:"14px 16px 12px" }}>
                  {loading ? <Skel h={220}/> : <LineChart data={report?.financial??[]} series={[{key:"revenue",label:"Receita",color:"#10b981"},{key:"expenses",label:"Despesas",color:"#ef4444"},{key:"profit",label:"Lucro",color:"#3b82f6"},{key:"margin",label:"Margem%",color:"#f59e0b"}]} height={230}/>}
                </div>
              </P>

              <div style={{ display:"grid", gridTemplateColumns:"280px 1fr", gap:14 }}>
                <P>
                  <PH title="Despesas por Categoria"/>
                  <div style={{ padding:"14px 16px", display:"flex", justifyContent:"center" }}>
                    {loading ? <Skel h={170} w={170}/> : <Donut size={170} items={(report?.expenses??[]).map((e,i)=>({ label:e.category, value:e.val, color:COLORS[i%COLORS.length] }))}/>}
                  </div>
                  <div style={{ padding:"0 16px 14px", display:"flex", flexDirection:"column", gap:5 }}>
                    {(report?.expenses??[]).slice(0,6).map((e,i)=>(
                      <div key={e.category} style={{ display:"flex", alignItems:"center", gap:7 }}>
                        <span style={{ width:8,height:8,borderRadius:2,background:COLORS[i%COLORS.length],flexShrink:0 }}/>
                        <span style={{ fontSize:11.5,color:"var(--text3)",flex:1,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap" }}>{e.category}</span>
                        <span style={{ fontSize:11.5,fontWeight:800,color:"var(--text)" }}>{e.pct}%</span>
                      </div>
                    ))}
                  </div>
                </P>
                <P>
                  <PH title="Breakdown Detalhado de Despesas"/>
                  <div style={{ padding:"14px 20px 16px", display:"flex", flexDirection:"column", gap:12 }}>
                    {loading ? Array.from({length:5}).map((_,i)=><Skel key={i} h={30}/>) : (report?.expenses??[]).map((e,i)=>(
                      <div key={e.category}>
                        <div style={{ display:"flex", justifyContent:"space-between", marginBottom:5 }}>
                          <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                            <span style={{ width:12,height:12,borderRadius:3,background:COLORS[i%COLORS.length],flexShrink:0 }}/>
                            <span style={{ fontSize:13, fontWeight:600, color:"var(--text2)" }}>{e.category}</span>
                          </div>
                          <div style={{ display:"flex", gap:10, alignItems:"center" }}>
                            <span style={{ fontSize:12, color:"var(--text4)" }}>{formatarMoedaCompacta(e.val)}</span>
                            <span style={{ fontSize:13, fontWeight:900, color:COLORS[i%COLORS.length], minWidth:40, textAlign:"right" }}>{e.pct}%</span>
                          </div>
                        </div>
                        <BarAnim v={e.pct} c={COLORS[i%COLORS.length]} h={7} d={i*50}/>
                      </div>
                    ))}
                    {!loading&&!report?.expenses?.length&&<div style={{ textAlign:"center",padding:24,color:"var(--text4)",fontSize:12.5 }}>Sem dados de despesas</div>}
                  </div>
                </P>
              </div>

              {/* Payroll summary */}
              {(loading || payroll) && (
                <P>
                  <PH title="Resumo da Folha de Pagamento" sub="Dados detalhados da equipe"/>
                  <div style={{ padding:"14px 18px 18px", display:"grid", gridTemplateColumns:"repeat(5,1fr)", gap:12 }}>
                    {loading ? Array.from({length:5}).map((_,i)=><Skel key={i} h={52}/>) : [
                      { label:"Total da Folha",  val:formatarMoedaCompacta(payroll?.summary.totalPayroll??0),     color:"#ef4444" },
                      { label:"Salário Médio",   val:formatarMoedaCompacta(payroll?.summary.avgSalary??0),         color:"#f59e0b" },
                      { label:"% da Receita",    val:`${payroll?.summary.payrollPctRevenue??0}%`, color:"#8b5cf6" },
                      { label:"Perf. Média",     val:`${payroll?.summary.avgPerformance??0}%`,    color:"#10b981" },
                      { label:"Headcount",       val:String(payroll?.summary.headcount??0),       color:"#3b82f6" },
                    ].map(m=>(
                      <div key={m.label} style={{ textAlign:"center", padding:"12px 8px", borderRadius:13, background:"var(--surface-inset)" }}>
                        <div style={{ fontSize:21, fontWeight:900, color:m.color, letterSpacing:"-.04em" }}>{m.val}</div>
                        <div style={{ fontSize:10.5, color:"var(--text4)", fontWeight:600, marginTop:4 }}>{m.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Payroll employee detail table */}
                  {payroll?.members && payroll.members.length > 0 && (
                    <>
                      <div style={{ height:1, background:"var(--divider)", margin:"0 18px" }}/>
                      <div style={{ overflowX:"auto", maxHeight:280, overflowY:"auto" }}>
                        <table style={{ width:"100%", borderCollapse:"collapse" }}>
                          <thead>
                            <tr style={{ borderBottom:"1px solid var(--divider)", position:"sticky", top:0, background:"var(--glass-bg)", zIndex:1 }}>
                              {["Colaborador","Dept","Salário","Performance","% da Folha"].map(h=>(
                                <th key={h} style={{ padding:"9px 16px", textAlign:"left", fontSize:10, fontWeight:800, color:"var(--text4)", textTransform:"uppercase", letterSpacing:".06em", whiteSpace:"nowrap" }}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {payroll.members.map((emp:any, i:number) => (
                              <tr key={emp.id??i} className="rp-row" style={{ borderBottom:"1px solid var(--divider)", transition:"background .1s" }}>
                                <td style={{ padding:"9px 16px" }}>
                                  <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                                    <div style={{ width:26,height:26,borderRadius:7,background:emp.avatarGradient??"#3b82f6",display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:800,fontSize:9,flexShrink:0 }}>{emp.initials??emp.name?.[0]??"?"}</div>
                                    <div>
                                      <div style={{ fontSize:12.5, fontWeight:700, color:"var(--text)" }}>{emp.name}</div>
                                      <div style={{ fontSize:10.5, color:"var(--text4)" }}>{emp.roleName}</div>
                                    </div>
                                  </div>
                                </td>
                                <td style={{ padding:"9px 16px", fontSize:12, color:"var(--text3)" }}>{emp.dept}</td>
                                <td style={{ padding:"9px 16px", fontSize:12.5, fontWeight:800, color:"var(--text)" }}>{formatarMoedaCompacta(emp.salary??0)}</td>
                                <td style={{ padding:"9px 16px" }}>
                                  <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                                    <BarAnim v={emp.performance??0} c={emp.performance>=80?"#10b981":emp.performance>=60?"#f59e0b":"#ef4444"} h={5}/>
                                    <span style={{ fontSize:11.5, fontWeight:800, color:emp.performance>=80?"#10b981":emp.performance>=60?"#f59e0b":"#ef4444", minWidth:32 }}>{emp.performance??0}%</span>
                                  </div>
                                </td>
                                <td style={{ padding:"9px 16px", fontSize:12, color:"var(--text3)", fontWeight:600 }}>
                                  {payroll.summary.totalPayroll>0?((emp.salary/payroll.summary.totalPayroll)*100).toFixed(1):"—"}%
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </P>
              )}
            </>
          )}

          {/* ══════════════ TEAM ══════════════ */}
          {tab === "team" && (
            <>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:11 }}>
                {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:14, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", borderRadius:16 }}><Skel h={70}/></div>) : [
                  { label:"Score Médio",        val:sortedTeam.length?Math.round(sortedTeam.reduce((s,m)=>s+m.score,0)/sortedTeam.length):0, color:"#10b981", icon:"award",   trend:{v:5,up:true} },
                  { label:"Total de Membros",   val:sortedTeam.length, color:"#3b82f6", icon:"users",   trend:{v:8,up:true} },
                  { label:"Tarefas Concluídas", val:sortedTeam.reduce((s,m)=>s+m.tasks,0),    color:"#8b5cf6", icon:"check",   trend:{v:8,up:true} },
                  { label:"Mensagens Enviadas", val:sortedTeam.reduce((s,m)=>s+m.messages,0), color:"#06b6d4", icon:"message", trend:{v:12,up:true} },
                ].map(k=><KPI key={k.label} {...k} sub={undefined} spark={undefined}/>)}
              </div>

              <P>
                <PH title="Desempenho por Colaborador" right={
                  <div style={{ display:"flex", gap:3, background:"var(--surface-inset)", borderRadius:8, padding:3 }}>
                    {(["score","tasks","messages","commits"] as const).map(s=>(
                      <button key={s} onClick={()=>setTeamSort(s)} style={{ padding:"4px 10px", borderRadius:6, border:"none", background:teamSort===s?"var(--glass-bg)":"transparent", color:teamSort===s?"var(--text)":"var(--text4)", fontWeight:700, fontSize:11, cursor:"pointer" }}>
                        {s==="score"?"Score":s==="tasks"?"Tarefas":s==="messages"?"Mensagens":"Commits"}
                      </button>
                    ))}
                  </div>
                }/>
                <div style={{ overflowX:"auto" }}>
                  <table style={{ width:"100%", borderCollapse:"collapse" }}>
                    <thead>
                      <tr style={{ borderBottom:"1px solid var(--divider)" }}>
                        {["#","Colaborador","Dept","Cargo","Tarefas","Mensagens","Commits","Score"].map(h=>(
                          <th key={h} style={{ padding:"10px 16px", textAlign:"left", fontSize:10, fontWeight:800, color:"var(--text4)", textTransform:"uppercase", letterSpacing:".06em", whiteSpace:"nowrap" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? Array.from({length:5}).map((_,i)=>(
                        <tr key={i}><td colSpan={8} style={{ padding:"12px 16px" }}><Skel h={24}/></td></tr>
                      )) : sortedTeam.map((m,i)=>{
                        const sc = m.score;
                        const col = sc>=90?"#10b981":sc>=70?"#3b82f6":"#f59e0b";
                        return (
                          <tr key={m.id} className="rp-row" style={{ borderBottom:"1px solid var(--divider)", transition:"background .1s" }}>
                            <td style={{ padding:"11px 16px" }}><span style={{ fontSize:11, fontWeight:900, color:i<3?["#f59e0b","#94a3b8","#cd7c3d"][i]:"var(--text4)" }}>#{i+1}</span></td>
                            <td style={{ padding:"11px 16px" }}>
                              <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                                <div style={{ width:30,height:30,borderRadius:9,background:m.avatarGradient,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:800,fontSize:9,flexShrink:0 }}>{m.initials}</div>
                                <div style={{ fontSize:13, fontWeight:700, color:"var(--text)" }}>{m.name}</div>
                              </div>
                            </td>
                            <td style={{ padding:"11px 16px", fontSize:12, color:"var(--text3)" }}>{m.dept}</td>
                            <td style={{ padding:"11px 16px", fontSize:12, color:"var(--text4)" }}>{m.roleName}</td>
                            <td style={{ padding:"11px 16px", fontSize:13, fontWeight:700, color:"var(--text2)" }}>{m.tasks}</td>
                            <td style={{ padding:"11px 16px", fontSize:13, fontWeight:700, color:"var(--text2)" }}>{m.messages}</td>
                            <td style={{ padding:"11px 16px", fontSize:13, fontWeight:700, color:"var(--text2)" }}>{m.commits}</td>
                            <td style={{ padding:"11px 16px" }}>
                              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                                <div style={{ flex:1, height:5, borderRadius:99, background:"var(--surface-inset)", overflow:"hidden" }}>
                                  <div style={{ height:"100%", width:`${sc}%`, background:col, borderRadius:99 }}/>
                                </div>
                                <span style={{ fontSize:13, fontWeight:900, color:col, minWidth:28, textAlign:"right" }}>{sc}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </P>

              {/* Team distribution */}
              <div style={{ display:"grid", gridTemplateColumns:"240px 1fr", gap:14 }}>
                <P>
                  <PH title="Distribuição por Dept."/>
                  <div style={{ padding:"14px", display:"flex", justifyContent:"center" }}>
                    {loading ? <Skel h={160} w={160}/> : (() => {
                      const depts: Record<string,number> = {};
                      sortedTeam.forEach(m => { depts[m.dept] = (depts[m.dept]??0)+1; });
                      const items = Object.entries(depts).map(([l,v],i)=>({ label:l, value:v, color:COLORS[i%COLORS.length] }));
                      return <Donut size={160} items={items}/>;
                    })()}
                  </div>
                  <div style={{ padding:"0 16px 14px", display:"flex", flexDirection:"column", gap:5 }}>
                    {sortedTeam.length > 0 && (() => {
                      const depts: Record<string,number> = {};
                      sortedTeam.forEach(m => { depts[m.dept] = (depts[m.dept]??0)+1; });
                      return Object.entries(depts).map(([dept,cnt],i) => (
                        <div key={dept} style={{ display:"flex", alignItems:"center", gap:7 }}>
                          <span style={{ width:8,height:8,borderRadius:2,background:COLORS[i%COLORS.length],flexShrink:0 }}/>
                          <span style={{ fontSize:11.5,color:"var(--text3)",flex:1 }}>{dept}</span>
                          <span style={{ fontSize:11.5,fontWeight:800,color:"var(--text)" }}>{cnt}</span>
                        </div>
                      ));
                    })()}
                  </div>
                </P>
                <P>
                  <PH title="Score por Membro" sub="Top performers"/>
                  <div style={{ padding:"14px 20px 16px", display:"flex", flexDirection:"column", gap:10 }}>
                    {loading ? Array.from({length:6}).map((_,i)=><Skel key={i} h={24}/>) : sortedTeam.slice(0,8).map((m,i)=>(
                      <div key={m.id} style={{ display:"flex", alignItems:"center", gap:10 }}>
                        <span style={{ width:18, fontSize:10.5, fontWeight:900, color:"var(--text4)", textAlign:"right", flexShrink:0 }}>#{i+1}</span>
                        <div style={{ width:22,height:22,borderRadius:7,background:m.avatarGradient,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:800,fontSize:8,flexShrink:0 }}>{m.initials}</div>
                        <span style={{ fontSize:12, fontWeight:600, color:"var(--text2)", minWidth:100, flex:1, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{m.name}</span>
                        <div style={{ flex:2, minWidth:60 }}><BarAnim v={m.score} c={m.score>=90?"#10b981":m.score>=70?"#3b82f6":"#f59e0b"} h={6} d={i*30}/></div>
                        <span style={{ fontSize:12.5, fontWeight:900, color:m.score>=90?"#10b981":m.score>=70?"#3b82f6":"#f59e0b", minWidth:28, textAlign:"right" }}>{m.score}</span>
                      </div>
                    ))}
                  </div>
                </P>
              </div>
            </>
          )}

          {/* ══════════════ ACTIVITY ══════════════ */}
          {tab === "activity" && (
            <>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:11 }}>
                {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:14, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", borderRadius:16 }}><Skel h={70}/></div>) : [
                  { label:"Tarefas Total",  val:String(taskStats?.total??0),    color:"#3b82f6", icon:"check",   spark:(report?.activity??[]).map(a=>a.tasks) },
                  { label:"Pendentes",      val:String(taskStats?.pending??0),  color:"#f59e0b", icon:"clock",   spark:(report?.activity??[]).map(a=>a.tasks) },
                  { label:"Concluídas",     val:String(taskStats?.done??0),     color:"#10b981", icon:"check",   spark:(report?.activity??[]).map(a=>a.tasks) },
                  { label:"Urgentes",       val:String(taskStats?.urgent??0),   color:"#ef4444", icon:"zap",     spark:(report?.activity??[]).map(a=>a.tasks) },
                ].map(k=><KPI key={k.label} {...k} sub={undefined} trend={undefined}/>)}
              </div>

              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
                <P>
                  <PH title="Atividade Semanal — Tarefas" right={
                    <div style={{ display:"flex", gap:8 }}>
                      {[{l:"Tarefas",c:"#3b82f6"},{l:"Commits",c:"#8b5cf6"}].map(s=>(
                        <div key={s.l} style={{ display:"flex", alignItems:"center", gap:4, fontSize:10.5, color:"var(--text3)", fontWeight:600 }}>
                          <div style={{ width:7,height:7,borderRadius:"50%",background:s.c }}/>{s.l}
                        </div>
                      ))}
                    </div>
                  }/>
                  <div style={{ padding:"14px 16px 12px" }}>
                    {loading ? <Skel h={180}/> : <LineChart data={report?.activity??[]} series={[{key:"tasks",label:"Tarefas",color:"#3b82f6"},{key:"commits",label:"Commits",color:"#8b5cf6"}]} height={180}/>}
                  </div>
                </P>
                <P>
                  <PH title="Atividade Semanal — Mensagens" right={
                    <div style={{ display:"flex", gap:8 }}>
                      {[{l:"Mensagens",c:"#10b981"}].map(s=>(
                        <div key={s.l} style={{ display:"flex", alignItems:"center", gap:4, fontSize:10.5, color:"var(--text3)", fontWeight:600 }}>
                          <div style={{ width:7,height:7,borderRadius:"50%",background:s.c }}/>{s.l}
                        </div>
                      ))}
                    </div>
                  }/>
                  <div style={{ padding:"14px 16px 12px" }}>
                    {loading ? <Skel h={180}/> : <LineChart data={report?.activity??[]} series={[{key:"messages",label:"Mensagens",color:"#10b981"}]} height={180}/>}
                  </div>
                </P>
              </div>

              {/* Activity table */}
              <P>
                <PH title="Tabela de Atividade Diária" sub={`${(report?.activity??[]).length} dias`}/>
                <div style={{ overflowX:"auto" }}>
                  <table style={{ width:"100%", borderCollapse:"collapse" }}>
                    <thead>
                      <tr style={{ borderBottom:"1px solid var(--divider)" }}>
                        {["Dia","Tarefas","Mensagens","Commits","Total de Eventos"].map(h=>(
                          <th key={h} style={{ padding:"10px 18px", textAlign:"left", fontSize:10, fontWeight:800, color:"var(--text4)", textTransform:"uppercase", letterSpacing:".06em" }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? Array.from({length:5}).map((_,i)=>(
                        <tr key={i}><td colSpan={5} style={{ padding:"10px 18px" }}><Skel h={22}/></td></tr>
                      )) : (report?.activity??[]).map((a,i)=>{
                        const total = (a.tasks??0)+(a.messages??0)+(a.commits??0);
                        const maxTotal = Math.max(...(report?.activity??[]).map(d=>(d.tasks??0)+(d.messages??0)+(d.commits??0)), 1);
                        return (
                          <tr key={a.day??i} className="rp-row" style={{ borderBottom:"1px solid var(--divider)", transition:"background .1s" }}>
                            <td style={{ padding:"9px 18px", fontSize:13, fontWeight:700, color:"var(--text)" }}>{a.day}</td>
                            <td style={{ padding:"9px 18px", fontSize:12.5, color:"var(--text2)" }}>{a.tasks??0}</td>
                            <td style={{ padding:"9px 18px", fontSize:12.5, color:"var(--text2)" }}>{a.messages??0}</td>
                            <td style={{ padding:"9px 18px", fontSize:12.5, color:"var(--text2)" }}>{a.commits??0}</td>
                            <td style={{ padding:"9px 18px" }}>
                              <div style={{ display:"flex", alignItems:"center", gap:8 }}>
                                <div style={{ flex:1, height:5, borderRadius:99, background:"var(--surface-inset)", overflow:"hidden" }}>
                                  <div style={{ height:"100%", width:`${(total/maxTotal)*100}%`, background:"#3b82f6", borderRadius:99 }}/>
                                </div>
                                <span style={{ fontSize:12, fontWeight:700, color:"var(--text4)", minWidth:24 }}>{total}</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </P>

              {/* Recent Activity Feed */}
              <P>
                <PH title="Feed de Atividade Recente" sub={`${activity.length} eventos`}/>
                <div style={{ padding:"8px 0", maxHeight:280, overflowY:"auto" }}>
                  {loading ? Array.from({length:5}).map((_,i)=><div key={i} style={{ padding:"9px 18px" }}><Skel h={24}/></div>) : activity.length ? activity.slice(0,20).map((a:any,i)=>(
                    <div key={a.id??i} style={{ display:"flex", alignItems:"flex-start", gap:12, padding:"9px 18px", borderBottom:i<Math.min(activity.length-1,19)?"1px solid var(--divider)":"none" }} className="rp-hover-row">
                      <div style={{ width:8, height:8, borderRadius:"50%", background:a.dotColor??"#3b82f6", flexShrink:0, marginTop:5 }}/>
                      <div style={{ flex:1, fontSize:12.5, color:"var(--text2)", lineHeight:1.45 }}>{a.text}</div>
                      <div style={{ fontSize:11, color:"var(--text4)", whiteSpace:"nowrap", flexShrink:0 }}>{a.time}</div>
                    </div>
                  )) : <div style={{ padding:"20px 18px", textAlign:"center", color:"var(--text4)", fontSize:12.5 }}>Sem atividade recente</div>}
                </div>
              </P>
            </>
          )}

          {/* ══════════════ CUSTOMERS ══════════════ */}
          {tab === "customers" && (
            <>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:11 }}>
                {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:14, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", borderRadius:16 }}><Skel h={80}/></div>) : [
                  { label:"NPS Score",      val:nps,                           color:nps>=50?"#10b981":"#f59e0b", icon:"star",    sub:`${report?.nps?.respondents??0} respondentes` },
                  { label:"Promotores",     val:`${(report?.nps?.distribution??[]).find(d=>d.label==="Promotores")?.pct??0}%`, color:"#10b981", icon:"heart", sub:"score 9-10" },
                  { label:"Detratores",     val:`${(report?.nps?.distribution??[]).find(d=>d.label==="Detratores")?.pct??0}%`, color:"#ef4444", icon:"trending-dn", sub:"score 0-6" },
                  { label:"Churn Rate",     val:`${kpis?.churnRate??0}%`,       color:"#f59e0b", icon:"percent", sub:"perda de clientes" },
                ].map(k=><KPI key={k.label} {...k} spark={undefined} trend={undefined}/>)}
              </div>

              <div style={{ display:"grid", gridTemplateColumns:"300px 1fr", gap:14 }}>
                <P>
                  <PH title="NPS Gauge"/>
                  <div style={{ padding:"20px", display:"flex", flexDirection:"column", alignItems:"center", gap:12 }}>
                    {loading ? <Skel h={90} w={128}/> : <>
                      <Gauge value={nps} max={100} color={nps>=50?"#10b981":nps>=30?"#f59e0b":"#ef4444"}/>
                      <div style={{ textAlign:"center" }}>
                        <div style={{ fontSize:30, fontWeight:900, color:nps>=50?"#10b981":nps>=30?"#f59e0b":"#ef4444", letterSpacing:"-.05em" }}>{nps}</div>
                        <div style={{ fontSize:12, color:"var(--text4)" }}>Net Promoter Score</div>
                      </div>
                      <div style={{ width:"100%", padding:"9px 14px", borderRadius:11, background:nps>=50?"rgba(16,185,129,.08)":nps>=30?"rgba(245,158,11,.08)":"rgba(239,68,68,.08)", border:`1px solid ${nps>=50?"rgba(16,185,129,.25)":nps>=30?"rgba(245,158,11,.25)":"rgba(239,68,68,.25)"}`, textAlign:"center" }}>
                        <div style={{ fontSize:12.5, fontWeight:700, color:nps>=50?"#10b981":nps>=30?"#f59e0b":"#ef4444" }}>
                          {nps>=70?"Excelente 🏆":nps>=50?"Muito Bom ✓":nps>=30?"Bom":"Atenção ⚠"}
                        </div>
                        <div style={{ fontSize:10.5, color:"var(--text4)", marginTop:2 }}>{report?.nps?.respondents??0} respostas coletadas</div>
                      </div>
                    </>}
                  </div>
                </P>
                <P>
                  <PH title="Distribuição NPS Detalhada"/>
                  <div style={{ padding:"14px 20px 16px", display:"flex", flexDirection:"column", gap:13 }}>
                    {loading ? Array.from({length:3}).map((_,i)=><Skel key={i} h={44}/>) : (report?.nps?.distribution??[]).map((d,i)=>{
                      const col = d.label==="Promotores"?"#10b981":d.label==="Detratores"?"#ef4444":"#f59e0b";
                      return (
                        <div key={d.label}>
                          <div style={{ display:"flex", justifyContent:"space-between", marginBottom:6, alignItems:"center" }}>
                            <div style={{ display:"flex", alignItems:"center", gap:9 }}>
                              <div style={{ width:10,height:10,borderRadius:"50%",background:col }}/>
                              <span style={{ fontSize:13, fontWeight:600, color:"var(--text2)" }}>{d.label}</span>
                            </div>
                            <div style={{ display:"flex", gap:14, alignItems:"center" }}>
                              <span style={{ fontSize:11.5, color:"var(--text4)" }}>{d.count} respostas</span>
                              <span style={{ fontSize:14, fontWeight:900, color:col, minWidth:40, textAlign:"right" }}>{d.pct}%</span>
                            </div>
                          </div>
                          <BarAnim v={d.pct} c={col} h={9} d={i*80}/>
                        </div>
                      );
                    })}
                  </div>
                </P>
              </div>

              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
                <P>
                  <PH title="Indicadores de Retenção"/>
                  <div style={{ padding:"14px 18px 16px", display:"flex", flexDirection:"column", gap:11 }}>
                    {[
                      { label:"Taxa de Retenção",  val:`${100-(kpis?.churnRate??0)}%`,              pct:100-(kpis?.churnRate??0),  color:"#10b981" },
                      { label:"Churn Rate",         val:`${kpis?.churnRate??0}%`,                   pct:kpis?.churnRate??0,       color:"#ef4444" },
                      { label:"Usuários Ativos",    val:fmtN(kpis?.activeUsers??0),                  pct:100,                       color:"#3b82f6" },
                      { label:"Tickets Abertos",    val:String(kpis?.openTickets??0),               pct:kpis?.openTickets?Math.min((kpis.openTickets/100)*100,100):0, color:"#f59e0b" },
                    ].map(m=>(
                      <div key={m.label}>
                        <div style={{ display:"flex", justifyContent:"space-between", marginBottom:5 }}>
                          <span style={{ fontSize:12.5, fontWeight:600, color:"var(--text2)" }}>{m.label}</span>
                          <span style={{ fontSize:13, fontWeight:900, color:m.color }}>{loading?"…":m.val}</span>
                        </div>
                        {!loading&&<BarAnim v={m.pct} c={m.color} h={6}/>}
                      </div>
                    ))}
                  </div>
                </P>
                <P>
                  <PH title="Status da Satisfação"/>
                  <div style={{ padding:"14px 18px 16px", display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                    {[
                      { label:"NPS",       val:nps>=50?"Excelente":nps>=30?"Boa":"Atenção",  color:nps>=50?"#10b981":"#f59e0b", icon:"star" },
                      { label:"Churn",     val:(kpis?.churnRate??0)<=2?"Baixo":(kpis?.churnRate??0)<=5?"Médio":"Alto",  color:(kpis?.churnRate??0)<=2?"#10b981":(kpis?.churnRate??0)<=5?"#f59e0b":"#ef4444", icon:"percent" },
                      { label:"Suporte",   val:(kpis?.openTickets??0)<=20?"Normal":"Acima", color:(kpis?.openTickets??0)<=20?"#10b981":"#f59e0b", icon:"inbox" },
                      { label:"Uptime",    val:(kpis?.uptime??0)>=99.5?"SLA OK":"Abaixo",  color:(kpis?.uptime??0)>=99.5?"#10b981":"#f59e0b", icon:"shield" },
                    ].map(m=>(
                      <div key={m.label} style={{ padding:"14px 12px", borderRadius:12, background:`${m.color}10`, border:`1px solid ${m.color}25`, textAlign:"center" }}>
                        <div style={{ color:m.color, marginBottom:6 }}><Ico n={m.icon} s={18} w={2}/></div>
                        <div style={{ fontSize:15, fontWeight:900, color:m.color }}>{loading?"…":m.val}</div>
                        <div style={{ fontSize:10.5, color:"var(--text4)", marginTop:4, fontWeight:600 }}>{m.label}</div>
                      </div>
                    ))}
                  </div>
                </P>
              </div>
            </>
          )}

          {/* ══════════════ OPERATIONS ══════════════ */}
          {tab === "operations" && (
            <>
              <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:11 }}>
                {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:14, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", borderRadius:16 }}><Skel h={80}/></div>) : [
                  { label:"Uptime",         val:`${ops?.uptime??0}%`,               color:ops?.uptime??0>=99?"#10b981":"#f59e0b", icon:"shield",  sub:"SLA: 99.5%" },
                  { label:"MTTR",           val:`${ops?.mttr??0}h`,                 color:"#3b82f6", icon:"clock",   sub:"Tempo médio de recuperação" },
                  { label:"Incidentes/mês", val:String(ops?.incidentsThisMonth??0), color:"#f59e0b", icon:"alert",   sub:"Este período" },
                  { label:"Deploy Freq.",   val:`${ops?.deployFrequency??0}/sem`,    color:"#8b5cf6", icon:"layers",  sub:"Deploys por semana" },
                ].map(k=><KPI key={k.label} {...k} trend={undefined} spark={undefined}/>)}
              </div>

              <div style={{ display:"grid", gridTemplateColumns:"300px 1fr", gap:14 }}>
                <P>
                  <PH title="Uptime Global"/>
                  <div style={{ padding:"20px", display:"flex", flexDirection:"column", alignItems:"center", gap:14 }}>
                    {loading ? <Skel h={90} w={128}/> : <>
                      <Gauge value={Math.round(ops?.uptime??0)} max={100} color={(ops?.uptime??0)>=99?"#10b981":"#f59e0b"}/>
                      <div style={{ textAlign:"center" }}>
                        <div style={{ fontSize:30, fontWeight:900, color:(ops?.uptime??0)>=99?"#10b981":"#f59e0b", letterSpacing:"-.05em" }}>{ops?.uptime??0}%</div>
                        <div style={{ fontSize:12, color:"var(--text4)" }}>Disponibilidade do sistema</div>
                      </div>
                      <div style={{ width:"100%", padding:"9px 14px", borderRadius:11, background:(ops?.uptime??0)>=99.5?"rgba(16,185,129,.1)":"rgba(245,158,11,.1)", border:`1px solid ${(ops?.uptime??0)>=99.5?"rgba(16,185,129,.3)":"rgba(245,158,11,.3)"}`, textAlign:"center" }}>
                        <div style={{ fontSize:12.5, fontWeight:700, color:(ops?.uptime??0)>=99.5?"#10b981":"#f59e0b" }}>
                          {(ops?.uptime??0)>=99.5?"✓ SLA Atingido":"⚠ Abaixo do SLA"}
                        </div>
                        <div style={{ fontSize:10.5, color:"var(--text4)", marginTop:2 }}>Meta: 99.5%</div>
                      </div>
                    </>}
                  </div>
                </P>
                <P>
                  <PH title="Status dos Sistemas" sub="Monitoramento em tempo real"/>
                  <div style={{ padding:"6px 0" }}>
                    {loading ? Array.from({length:5}).map((_,i)=><div key={i} style={{ padding:"10px 20px" }}><Skel h={28}/></div>) : (ops?.systems??[]).map((s,i)=>{
                      const sc = s.status==="operational"?"#10b981":s.status==="degraded"?"#f59e0b":"#ef4444";
                      const sl = s.status==="operational"?"Operacional":s.status==="degraded"?"Degradado":"Fora do ar";
                      return (
                        <div key={s.name} style={{ display:"flex", alignItems:"center", padding:"12px 20px", borderBottom:i<(ops?.systems?.length??0)-1?"1px solid var(--divider)":"none", gap:12 }} className="rp-hover-row">
                          <div style={{ width:10, height:10, borderRadius:"50%", background:sc, flexShrink:0, boxShadow:`0 0 8px ${sc}99`, animation:s.status!=="operational"?"rp-badge-pulse 2s ease infinite":"none" }}/>
                          <div style={{ flex:1 }}>
                            <div style={{ fontSize:13, fontWeight:600, color:"var(--text)" }}>{s.name}</div>
                          </div>
                          <div style={{ fontSize:12.5, fontWeight:800, color:sc, minWidth:50, textAlign:"right" }}>{s.uptime}</div>
                          <span className="rp-badge" style={{ background:`${sc}18`, color:sc, border:`1px solid ${sc}40`, minWidth:80, justifyContent:"center" }}>{sl}</span>
                        </div>
                      );
                    })}
                    {!loading&&!ops?.systems?.length&&<div style={{ padding:"20px", textAlign:"center", color:"var(--text4)", fontSize:12.5 }}>Sem dados de sistemas</div>}
                  </div>
                </P>
              </div>

              {/* Operational metrics grid */}
              <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:11 }}>
                {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:14, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", borderRadius:16 }}><Skel h={60}/></div>) : [
                  { label:"Disponibilidade", pct:ops?.uptime??0,                          val:`${ops?.uptime??0}%`,            color:"#10b981" },
                  { label:"Eficiência MTTR", pct:Math.max(0,100-(ops?.mttr??0)*10),       val:`${ops?.mttr??0}h`,              color:"#3b82f6" },
                  { label:"Estabilidade",    pct:Math.max(0,100-(ops?.incidentsThisMonth??0)*5), val:`${ops?.incidentsThisMonth??0} inc`, color:"#f59e0b" },
                  { label:"Vel. Deploy",     pct:Math.min((ops?.deployFrequency??0)*10,100), val:`${ops?.deployFrequency??0}/sem`, color:"#8b5cf6" },
                ].map(m=>(
                  <div key={m.label} style={{ textAlign:"center", padding:"14px 12px", borderRadius:14, background:"var(--glass-bg)", border:"1px solid var(--glass-border)", boxShadow:"var(--glass-shadow-card)" }}>
                    <div style={{ fontSize:22, fontWeight:900, color:m.color, letterSpacing:"-.04em", marginBottom:5 }}>{m.val}</div>
                    <div style={{ fontSize:10.5, color:"var(--text4)", fontWeight:600, marginBottom:9 }}>{m.label}</div>
                    <BarAnim v={m.pct} c={m.color} h={5}/>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* ══════════════ PLATFORM ══════════════ */}
          {tab === "platform" && (
            <>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
                <P>
                  <PH title="Projetos Ativos" sub={`${projects.length} projetos`}/>
                  <div style={{ padding:"8px 0", maxHeight:360, overflowY:"auto" }}>
                    {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:"10px 18px" }}><Skel h={36}/></div>) : projects.length ? projects.map((p:any,i)=>(
                      <div key={p.id??i} style={{ display:"flex", alignItems:"center", gap:12, padding:"11px 18px", borderBottom:i<projects.length-1?"1px solid var(--divider)":"none" }} className="rp-hover-row">
                        <div style={{ width:10, height:10, borderRadius:2, background:p.color??"#3b82f6", flexShrink:0 }}/>
                        <div style={{ flex:1 }}>
                          <div style={{ fontSize:12.5, fontWeight:700, color:"var(--text)" }}>{p.name}</div>
                          <div style={{ fontSize:10.5, color:"var(--text4)", marginTop:2 }}>
                            Prazo: {p.deadline} · {p.team?.length??0} membros
                            {p.description && ` · ${p.description.slice(0,40)}…`}
                          </div>
                        </div>
                        <div style={{ minWidth:90 }}>
                          <BarAnim v={p.progress??0} c={p.color??"#3b82f6"} h={4}/>
                          <div style={{ fontSize:10, color:"var(--text4)", textAlign:"right", marginTop:2 }}>{p.progress??0}%</div>
                        </div>
                        {p.status && <span className="rp-badge" style={{ background:p.statusBg??"rgba(59,130,246,.1)", color:p.statusColor??"#3b82f6", border:`1px solid ${p.statusColor??"#3b82f6"}30`, flexShrink:0 }}>{p.status}</span>}
                      </div>
                    )) : <div style={{ padding:"20px 18px", textAlign:"center", color:"var(--text4)", fontSize:12.5 }}>Sem projetos</div>}
                  </div>
                </P>

                <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
                  <P>
                    <PH title="Convites do Sistema"/>
                    <div style={{ padding:"14px 18px 16px", display:"grid", gridTemplateColumns:"repeat(5,1fr)", gap:9 }}>
                      {loading ? Array.from({length:5}).map((_,i)=><Skel key={i} h={48}/>) : [
                        { label:"Total",     val:inviteStats?.total??0,   color:"#3b82f6" },
                        { label:"Ativos",    val:inviteStats?.active??0,  color:"#10b981" },
                        { label:"Usados",    val:inviteStats?.used??0,    color:"#8b5cf6" },
                        { label:"Revogados", val:inviteStats?.revoked??0, color:"#ef4444" },
                        { label:"Expirados", val:inviteStats?.expired??0, color:"#f59e0b" },
                      ].map(m=>(
                        <div key={m.label} style={{ textAlign:"center", padding:"9px 6px", borderRadius:10, background:"var(--surface-inset)" }}>
                          <div style={{ fontSize:20, fontWeight:900, color:m.color, letterSpacing:"-.04em" }}>{m.val}</div>
                          <div style={{ fontSize:10, color:"var(--text4)", fontWeight:600, marginTop:3 }}>{m.label}</div>
                        </div>
                      ))}
                    </div>
                    {!loading && inviteStats && (
                      <div style={{ padding:"0 18px 14px" }}>
                        <BarAnim v={inviteStats.total>0?(inviteStats.used/inviteStats.total)*100:0} c="#10b981" h={5}/>
                        <div style={{ fontSize:11, color:"var(--text4)", marginTop:4, display:"flex", justifyContent:"space-between" }}>
                          <span>Taxa de conversão:</span>
                          <span style={{ fontWeight:700, color:"#10b981" }}>{inviteStats.total>0?Math.round((inviteStats.used/inviteStats.total)*100):0}%</span>
                        </div>
                      </div>
                    )}
                  </P>

                  <P style={{ flex:1 }}>
                    <PH title="Equipe Online" sub={`${team.length} membros`}/>
                    <div style={{ padding:"8px 0", overflowY:"auto", maxHeight:240 }}>
                      {loading ? Array.from({length:4}).map((_,i)=><div key={i} style={{ padding:"8px 16px" }}><Skel h={26}/></div>) : team.slice(0,10).map((m:any,i)=>(
                        <div key={m.id} style={{ display:"flex", alignItems:"center", gap:10, padding:"8px 18px", borderBottom:i<Math.min(team.length-1,9)?"1px solid var(--divider)":"none" }} className="rp-hover-row">
                          <div style={{ width:28, height:28, borderRadius:8, background:m.avatarGradient, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontWeight:800, fontSize:9, flexShrink:0 }}>{m.initials}</div>
                          <div style={{ flex:1 }}>
                            <div style={{ fontSize:12.5, fontWeight:700, color:"var(--text)" }}>{m.name}</div>
                            <div style={{ fontSize:10.5, color:"var(--text4)" }}>{m.role} · {m.dept}</div>
                          </div>
                          <span style={{ width:8, height:8, borderRadius:"50%", background:m.status==="online"?"#10b981":m.status==="away"?"#f59e0b":"#6b7280", flexShrink:0, boxShadow:m.status==="online"?"0 0 5px #10b98188":"none" }}/>
                          <span style={{ fontSize:10.5, color:m.status==="online"?"#10b981":m.status==="away"?"#f59e0b":"var(--text4)", fontWeight:600, minWidth:40, textAlign:"right" }}>{m.status}</span>
                        </div>
                      ))}
                    </div>
                  </P>
                </div>
              </div>

              {/* Activity Feed */}
              <P>
                <PH title="Feed de Atividade Recente" sub={`${activity.length} eventos`}/>
                <div style={{ padding:"8px 0", maxHeight:280, overflowY:"auto" }}>
                  {loading ? Array.from({length:5}).map((_,i)=><div key={i} style={{ padding:"9px 18px" }}><Skel h={24}/></div>) : activity.length ? activity.slice(0,15).map((a:any,i)=>(
                    <div key={a.id??i} style={{ display:"flex", alignItems:"flex-start", gap:12, padding:"9px 18px", borderBottom:i<Math.min(activity.length-1,14)?"1px solid var(--divider)":"none" }} className="rp-hover-row">
                      <div style={{ width:8, height:8, borderRadius:"50%", background:a.dotColor??"#3b82f6", flexShrink:0, marginTop:5 }}/>
                      <div style={{ flex:1, fontSize:12.5, color:"var(--text2)", lineHeight:1.45 }}>{a.text}</div>
                      <div style={{ fontSize:11, color:"var(--text4)", whiteSpace:"nowrap", flexShrink:0 }}>{a.time}</div>
                    </div>
                  )) : <div style={{ padding:"20px 18px", textAlign:"center", color:"var(--text4)", fontSize:12.5 }}>Sem atividade recente</div>}
                </div>
              </P>
            </>
          )}

        </div>
      </div>
    </>
  );
}

export default PageReports;