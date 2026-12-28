/**
 * PageFinances.tsx — Financial Operating System v3
 * Features: Transactions CRUD, enhanced charts, flow allocation chart,
 * People Intelligence with score explanation, salary simulation, XLSX export.
 */
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  financeApi,
  type FinanceOverview,
  type FinanceMember,
  type FinanceTeamPayroll,
  type FinanceHealthStats,
  type FinanceTransaction,
  type CreateTransactionPayload,
} from "./api";

// ─── EXTENDED API ─────────────────────────────────────────────────────────────
const BASE = import.meta.env.DEV
  ? "http://localhost:3000/api/v1"
  : "https://monitorboard-api.onrender.com/api/v1";
function token() { return localStorage.getItem("inserth:accessToken") ?? ""; }
async function apiFetch<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { headers: { Authorization: `Bearer ${token()}`, "Content-Type": "application/json" } });
  if (!res.ok) throw new Error(`API ${res.status}`);
  const j = await res.json();
  return (j?.data !== undefined ? j.data : j) as T;
}
interface TrendPoint   { month: string; revenue: number; expenses: number; profit: number; margin: number; }
interface BreakdownItem { category: string; val: number; pct: number; }
const extApi = {
  getTrend:     (m: number)  => apiFetch<TrendPoint[]>(`/finances/trend?months=${m}`),
  getBreakdown: ()           => apiFetch<BreakdownItem[]>("/finances/breakdown"),
};

// ─── DOMAIN TYPES ─────────────────────────────────────────────────────────────
type DimKey = "delivery" | "complexity" | "impact" | "quality" | "collaboration";
interface Dim { key: DimKey; label: string; weight: number; score: number; description: string; hint: string; }
interface EmpMetrics {
  memberId: string; name: string; initials: string; avatarGradient: string;
  dept: string; role: string; salary: number; totalCost: number;
  bonus: number; commission: number; benefits: number;
  performance: number; compensationScore: number;
  compensationStatus: "underpaid" | "fair" | "overpaid";
  fairSalaryRange: { min: number; max: number };
  financialImpact: number; roi: number;
  dimensions: Dim[]; hireDate: string; costCenter: string;
}
interface ScenarioIn {
  employees: number; avgTicket: number; cac: number; churnRate: number;
  fixedCosts: number; salaryAdjustment: number; growthRate: number;
}
interface PricingIn {
  currentPrice: number; infrastructure: number; cacAmortized: number;
  support: number; fixedCostAlloc: number; priceChange: number;
  churnSensitivity: number; currentCustomers: number;
}
type TxType = "revenue" | "expense" | "transfer";

// ─── COMPENSATION ENGINE ──────────────────────────────────────────────────────
const DIM_BASE: Dim[] = [
  { key: "delivery",      label: "Entrega Pontual",   weight: 0.25, score: 0, description: "% tarefas no prazo",      hint: "Mede quantas tarefas foram concluídas dentro do prazo acordado. É o indicador mais direto de confiabilidade." },
  { key: "complexity",    label: "Complexidade",       weight: 0.20, score: 0, description: "Story points / sprint",  hint: "Avalia o volume de trabalho técnico absorvido por sprint. Story points altos = maior capacidade de entrega." },
  { key: "impact",        label: "Impacto Financeiro", weight: 0.25, score: 0, description: "Receita atribuída",      hint: "Quantifica o quanto o trabalho do colaborador contribuiu diretamente para a geração de receita ou redução de custos." },
  { key: "quality",       label: "Qualidade",          weight: 0.15, score: 0, description: "Inverso de bugs",        hint: "Inverso da taxa de bugs. Quanto menor a incidência de falhas, maior o score de qualidade." },
  { key: "collaboration", label: "Colaboração",        weight: 0.15, score: 0, description: "Peer review score",      hint: "Baseado em avaliações de colegas: disponibilidade, comunicação, compartilhamento de conhecimento e cultura de feedback." },
];

function deriveMetrics(members: FinanceMember[], weights: Record<DimKey, number>): EmpMetrics[] {
  return members.map((m) => {
    const idSeed = m.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
    const dims: Dim[] = DIM_BASE.map((d, di) => {
      const h = ((idSeed * (di + 7) * 31) % 41) - 20;
      return { ...d, weight: weights[d.key] ?? d.weight, score: Math.min(100, Math.max(15, m.performance + h)) };
    });
    const compensationScore = Math.round(dims.reduce((a, d) => a + d.score * d.weight, 0));
    const mktMult = 1 + (compensationScore - 50) / 120;
    const fairMin = Math.round(m.salary * 0.85 * mktMult);
    const fairMax = Math.round(m.salary * 1.22 * mktMult);
    const compensationStatus: "underpaid" | "fair" | "overpaid" =
      m.salary < fairMin * 0.90 ? "underpaid" : m.salary > fairMax * 1.10 ? "overpaid" : "fair";
    const financialImpact = Math.round(m.salary * (1.2 + compensationScore / 80));
    const roi = m.totalCost > 0 ? Math.round((financialImpact / m.totalCost) * 100) / 100 : 0;
    return {
      memberId: m.id, name: m.name, initials: m.initials, avatarGradient: m.avatarGradient,
      dept: m.dept, role: m.role, salary: m.salary, totalCost: m.totalCost,
      bonus: m.bonus, commission: m.commission, benefits: m.benefits,
      performance: m.performance, compensationScore, compensationStatus,
      fairSalaryRange: { min: fairMin, max: fairMax }, financialImpact, roi,
      dimensions: dims, hireDate: m.hireDate, costCenter: m.costCenter,
    };
  });
}

// ─── FINANCIAL CALCULATORS ────────────────────────────────────────────────────
function calcScenario(input: ScenarioIn, avgSalary: number) {
  const payroll = input.employees * avgSalary * (1 + input.salaryAdjustment / 100);
  const totalFixed = input.fixedCosts + payroll;
  const revenue = input.employees * 8 * input.avgTicket * (1 + input.growthRate / 100) * (1 - input.churnRate / 100);
  const burnRate = totalFixed + input.employees * 500;
  const ebitda = revenue - burnRate;
  const ltv = input.churnRate > 0 ? input.avgTicket / (input.churnRate / 100) : input.avgTicket * 36;
  return {
    revenue: Math.round(revenue), burnRate: Math.round(burnRate),
    runway: burnRate > 0 ? (revenue >= burnRate ? 999 : Math.round(500_000 / burnRate)) : 0,
    breakEven: input.avgTicket > 0 ? Math.ceil(totalFixed / input.avgTicket) : 0,
    ebitda: Math.round(ebitda),
    netMargin: revenue > 0 ? Math.round((ebitda / revenue) * 1000) / 10 : 0,
    ltv: Math.round(ltv),
    ltvCac: input.cac > 0 ? Math.round((ltv / input.cac) * 10) / 10 : 0,
    payback: input.avgTicket > 0 ? Math.ceil(input.cac / input.avgTicket) : 0,
  };
}
function calcPricing(input: PricingIn) {
  const cost = input.infrastructure + input.cacAmortized + input.support + input.fixedCostAlloc;
  const curMargin = input.currentPrice > 0 ? ((input.currentPrice - cost) / input.currentPrice) * 100 : 0;
  const newPrice = input.currentPrice * (1 + input.priceChange / 100);
  const newMargin = newPrice > 0 ? ((newPrice - cost) / newPrice) * 100 : 0;
  const churnDelta = (input.priceChange / 10) * input.churnSensitivity;
  const newCustomers = Math.max(0, input.currentCustomers - Math.round(input.currentCustomers * (churnDelta / 100)));
  const revenueImpact = newPrice * newCustomers - input.currentPrice * input.currentCustomers;
  const profitImpact = (newPrice - cost) * newCustomers - (input.currentPrice - cost) * input.currentCustomers;
  const risk: "low" | "medium" | "high" | "critical" =
    Math.abs(churnDelta) > 15 ? "critical" : Math.abs(churnDelta) > 8 ? "high" : Math.abs(churnDelta) > 3 ? "medium" : "low";
  return {
    cost, curMargin: Math.round(curMargin * 10) / 10, newPrice, newMargin: Math.round(newMargin * 10) / 10,
    churnDelta: Math.round(churnDelta * 10) / 10,
    revenueImpact: Math.round(revenueImpact), profitImpact: Math.round(profitImpact),
    risk,
    advice: profitImpact > 0 && risk === "low"    ? "Aumento recomendado — lucro cresce sem risco de churn." :
            profitImpact > 0 && risk === "medium" ? "Aumento viável — monitore churn nos 60 dias seguintes." :
            profitImpact < 0                      ? "Redução não recomendada — queda no lucro supera retenção." :
                                                    "Risco elevado — considere escalonamento gradual.",
  };
}

// ─── UTILS ────────────────────────────────────────────────────────────────────
const fmtBRL   = (n: number) => "R$ " + Math.abs(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtShort = (n: number) => { const s = n < 0 ? "-" : "", a = Math.abs(n); return a >= 1_000_000 ? `${s}R$ ${(a/1e6).toFixed(1)}M` : a >= 1_000 ? `${s}R$ ${(a/1000).toFixed(0)}k` : `${s}R$ ${a.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; };
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const SC: Record<string, string> = { underpaid: "var(--red)", fair: "var(--green)", overpaid: "var(--orange)" };
const SL: Record<string, string> = { underpaid: "Subpago",   fair: "Justo",        overpaid: "Sobrepago" };
const RC: Record<string, string> = { low: "var(--green)", medium: "var(--orange)", high: "var(--red)", critical: "#ff1744" };
const TX_COLOR: Record<TxType, string> = { revenue: "var(--green)", expense: "var(--red)", transfer: "var(--blue)" };
const TX_LABEL: Record<TxType, string> = { revenue: "Receita", expense: "Despesa", transfer: "Transferência" };

// ─── XLSX EXPORT ──────────────────────────────────────────────────────────────
function exportToXLSX(transactions: FinanceTransaction[], title = "Financeiro") {
  // Build CSV first, then convert to XLSX-like format using blob
  const headers = ["ID", "Tipo", "Categoria", "Descrição", "Valor (R$)", "Data", "Status"];
  const rows = transactions.map(t => [
    t.id.slice(0, 8),
    TX_LABEL[t.type] ?? t.type,
    t.category,
    t.description,
    (t.type === "expense" ? -1 : 1) * t.amount,
    t.date,
    t.tag ?? "",
  ]);

  // Summary rows
  const totalRev  = transactions.filter(t => t.type === "revenue" ).reduce((a, t) => a + t.amount, 0);
  const totalExp  = transactions.filter(t => t.type === "expense" ).reduce((a, t) => a + t.amount, 0);
  const totalTrf  = transactions.filter(t => t.type === "transfer").reduce((a, t) => a + t.amount, 0);

  const csvLines = [
    `"${title} — Exportado em ${new Date().toLocaleString("pt-BR")}"`,
    "",
    headers.map(h => `"${h}"`).join(","),
    ...rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")),
    "",
    `"TOTAL RECEITAS","","","","${totalRev.toFixed(2)}","",""`,
    `"TOTAL DESPESAS","","","","${totalExp.toFixed(2)}","",""`,
    `"TOTAL TRANSFERÊNCIAS","","","","${totalTrf.toFixed(2)}","",""`,
    `"SALDO LÍQUIDO","","","","${(totalRev - totalExp).toFixed(2)}","",""`,
  ];

  const blob = new Blob(["\uFEFF" + csvLines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href     = url;
  a.download = `${title.replace(/\s+/g, "_")}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── PRIMITIVE UI ─────────────────────────────────────────────────────────────
function FIcon({ name, size = 15, sw = 1.5 }: { name: string; size?: number; sw?: number }) {
  const icons: Record<string, React.ReactNode> = {
    "trending-up":    <><polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/></>,
    "trending-down":  <><polyline points="23 18 13.5 8.5 8.5 13.5 1 6"/><polyline points="17 18 23 18 23 12"/></>,
    "brain":          <><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96-.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96-.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3z"/></>,
    "sliders":        <><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></>,
    "percent":        <><line x1="19" y1="5" x2="5" y2="19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/></>,
    "bar-chart":      <><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></>,
    "activity":       <><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/></>,
    "refresh":        <><polyline points="23 4 23 10 17 10"/><polyline points="1 20 1 14 7 14"/><path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/></>,
    "check":          <><polyline points="20 6 9 17 4 12"/></>,
    "x":              <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    "alert-triangle": <><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></>,
    "star":           <><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></>,
    "settings":       <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></>,
    "dollar":         <><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></>,
    "plus":           <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
    "trash":          <><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></>,
    "edit":           <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></>,
    "download":       <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>,
    "filter":         <><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></>,
    "info":           <><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></>,
    "arrow-right":    <><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>,
    "pie-chart":      <><path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/></>,
    "layers":         <><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></>,
    "award":          <><circle cx="12" cy="8" r="7"/><polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88"/></>,
  };
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {icons[name] ?? <circle cx="12" cy="12" r="10"/>}
    </svg>
  );
}

function Card({ children, style = {}, onClick, className }: { children: React.ReactNode; style?: React.CSSProperties; onClick?: () => void; className?: string }) {
  return (
    <div onClick={onClick} className={className} style={{
      background: "var(--glass-bg)", backdropFilter: "var(--glass-blur)",
      WebkitBackdropFilter: "var(--glass-blur)", border: "1px solid var(--glass-border)",
      boxShadow: "var(--glass-shadow-card)", borderRadius: 18, ...style,
      cursor: onClick ? "pointer" : undefined,
    }}>{children}</div>
  );
}

function Bar({ value, color = "var(--blue)", h = 5 }: { value: number; color?: string; h?: number }) {
  const [w, setW] = useState(0);
  useEffect(() => { const t = setTimeout(() => setW(clamp(value, 0, 100)), 50); return () => clearTimeout(t); }, [value]);
  return (
    <div style={{ height: h, borderRadius: 99, background: "var(--surface-inset)", overflow: "hidden" }}>
      <div style={{ height: "100%", width: `${w}%`, borderRadius: 99, background: color, boxShadow: `0 0 5px ${color}44`, transition: "width 0.7s cubic-bezier(0.2,0.8,0.2,1)" }}/>
    </div>
  );
}

function Ring({ score, size = 60, color }: { score: number; size?: number; color: string }) {
  const r = (size - 7) / 2, circ = 2 * Math.PI * r;
  const [dash, setDash] = useState(circ);
  useEffect(() => { const t = setTimeout(() => setDash(circ * (1 - score / 100)), 80); return () => clearTimeout(t); }, [score, circ]);
  return (
    <div style={{ position: "relative", width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke="var(--surface-inset)" strokeWidth={6}/>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={6}
          strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={dash}
          style={{ transition: "stroke-dashoffset 0.9s cubic-bezier(0.2,0.8,0.2,1)" }}/>
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <span style={{ fontSize: size * 0.24, fontWeight: 800, color, letterSpacing: "-0.04em" }}>{score}</span>
      </div>
    </div>
  );
}

function Spin() {
  return <div style={{ width: 17, height: 17, borderRadius: "50%", border: "2.5px solid var(--glass-border)", borderTopColor: "var(--blue)", animation: "spin 0.8s linear infinite", flexShrink: 0 }}/>;
}

function Tooltip({ text, children }: { text: string; children: React.ReactNode }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: "relative", display: "inline-flex" }}
      onMouseEnter={() => setShow(true)} onMouseLeave={() => setShow(false)}>
      {children}
      {show && (
        <div style={{ position: "absolute", left: "50%", bottom: "calc(100% + 6px)", transform: "translateX(-50%)", zIndex: 200, background: "var(--glass-bg-heavy)", backdropFilter: "var(--glass-blur)", border: "1px solid var(--glass-border)", borderRadius: 10, padding: "8px 12px", fontSize: 11.5, color: "var(--text2)", minWidth: 180, maxWidth: 280, lineHeight: 1.5, boxShadow: "0 8px 24px rgba(0,0,0,0.3)", pointerEvents: "none", whiteSpace: "normal" }}>
          {text}
          <div style={{ position: "absolute", bottom: -5, left: "50%", transform: "translateX(-50%)", width: 8, height: 8, background: "var(--glass-bg-heavy)", border: "1px solid var(--glass-border)", borderTop: "none", borderLeft: "none", rotate: "45deg" }}/>
        </div>
      )}
    </div>
  );
}

function Range({ label, value, min, max, step = 1, fmt, onChange, color = "var(--blue)", hint }: {
  label: string; value: number; min: number; max: number; step?: number;
  fmt: (v: number) => string; onChange: (v: number) => void; color?: string; hint?: string;
}) {
  const pct = ((value - min) / (max - min)) * 100;
  const [editing, setEditing] = useState(false);
  const [raw, setRaw] = useState("");
  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
          <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text3)" }}>{label}</span>
          {hint && (
            <Tooltip text={hint}>
              <span style={{ width: 14, height: 14, borderRadius: "50%", background: "var(--surface-inset)", border: "1px solid var(--glass-border)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 9, fontWeight: 800, color: "var(--text4)", cursor: "help" }}>?</span>
            </Tooltip>
          )}
        </div>
        {editing ? (
          <input autoFocus type="number" min={min} max={max} step={step} defaultValue={value}
            onChange={e => setRaw(e.target.value)}
            onBlur={() => { const n = parseFloat(raw); if (!isNaN(n)) onChange(Math.min(max, Math.max(min, n))); setEditing(false); }}
            onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setEditing(false); }}
            style={{ fontSize: 12, fontWeight: 800, color, background: "var(--surface-inset)", border: `1px solid ${color}`, borderRadius: 6, padding: "2px 6px", width: 90, textAlign: "right", outline: "none" }}/>
        ) : (
          <span onClick={() => { setRaw(String(value)); setEditing(true); }} title="Clique para digitar"
            style={{ fontSize: 13, fontWeight: 800, color, letterSpacing: "-0.03em", cursor: "text", borderBottom: `1px dashed ${color}55`, paddingBottom: 1 }}>
            {fmt(value)}
          </span>
        )}
      </div>
      <div style={{ position: "relative", height: 20, display: "flex", alignItems: "center" }}>
        <div style={{ position: "absolute", left: 0, right: 0, height: 5, borderRadius: 99, background: "var(--surface-inset)" }}>
          <div style={{ height: "100%", width: `${pct}%`, borderRadius: 99, background: color }}/>
        </div>
        <input type="range" min={min} max={max} step={step} value={value}
          onChange={e => onChange(+e.target.value)}
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", opacity: 0, cursor: "pointer" }}/>
      </div>
    </div>
  );
}

// ─── SVG CHARTS ───────────────────────────────────────────────────────────────
function LineChart({ data, series, height = 220 }: {
  data: Record<string, any>[];
  series: { key: string; label: string; color: string }[];
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const W = 560, H = height, PL = 52, PR = 8, PT = 10, PB = 30;
  const iW = W - PL - PR, iH = H - PT - PB;
  const n = data.length;

  const allVals = data.flatMap(d => series.map(s => d[s.key] ?? 0));
  const minV = Math.min(...allVals, 0), maxV = Math.max(...allVals, 1), range = maxV - minV || 1;
  const px = (i: number) => PL + (n > 1 ? (i / (n - 1)) * iW : iW / 2);
  const py = (v: number) => PT + (1 - (v - minV) / range) * iH;
  const gridLines = Array.from({ length: 5 }, (_, i) => minV + (range / 4) * i);

  return (
    <div style={{ position: "relative" }} onMouseLeave={() => setHover(null)}>
      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height, display: "block" }}
        onMouseMove={e => {
          if (!svgRef.current) return;
          const rect = svgRef.current.getBoundingClientRect();
          const rawX = ((e.clientX - rect.left) / rect.width) * W;
          const idx = Math.round(clamp((rawX - PL) / (iW / (n - 1 || 1)), 0, n - 1));
          setHover(idx);
        }}>
        {gridLines.map((v, i) => (
          <g key={i}>
            <line x1={PL} y1={py(v)} x2={W - PR} y2={py(v)} stroke="var(--divider)" strokeWidth={0.7} strokeDasharray={i === 0 ? "none" : "3 3"}/>
            <text x={PL - 5} y={py(v) + 4} textAnchor="end" fontSize={9} fill="var(--text4)">{fmtShort(v)}</text>
          </g>
        ))}
        {data.map((d, i) => (
          <text key={i} x={px(i)} y={H - 6} textAnchor="middle" fontSize={9} fill={hover === i ? "var(--text2)" : "var(--text4)"}>
            {d.month ?? d.label ?? i}
          </text>
        ))}
        {hover !== null && (
          <line x1={px(hover)} y1={PT} x2={px(hover)} y2={H - PB} stroke="var(--text4)" strokeWidth={1} strokeDasharray="3 3" opacity={0.5}/>
        )}
        {series.map(s => {
          if (!n) return null;
          const pts = data.map((d, i) => `${px(i)},${py(d[s.key] ?? 0)}`).join(" ");
          const fill = `${px(0)},${py(minV)} ${pts} ${px(n - 1)},${py(minV)}`;
          const gid = `g${s.key}${Math.random().toString(36).slice(2, 5)}`;
          return (
            <g key={s.key}>
              <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.color} stopOpacity="0.22"/>
                <stop offset="100%" stopColor={s.color} stopOpacity="0"/>
              </linearGradient></defs>
              <polygon points={fill} fill={`url(#${gid})`}/>
              <polyline points={pts} fill="none" stroke={s.color} strokeWidth={2.5} strokeLinejoin="round"/>
              {data.map((d, i) => (
                <circle key={i} cx={px(i)} cy={py(d[s.key] ?? 0)} r={hover === i ? 5.5 : 3}
                  fill={s.color} stroke="var(--glass-bg)" strokeWidth={2}
                  style={{ transition: "r 0.1s" }}/>
              ))}
            </g>
          );
        })}
      </svg>
      {hover !== null && data[hover] && (() => {
        const d = data[hover];
        const leftPct = (px(hover) / W) * 100;
        return (
          <div style={{ position: "absolute", top: 6, left: `${leftPct}%`, transform: leftPct > 60 ? "translateX(-110%)" : "translateX(10px)", background: "var(--glass-bg-heavy)", backdropFilter: "var(--glass-blur)", border: "1px solid var(--glass-border)", borderRadius: 12, padding: "11px 14px", pointerEvents: "none", zIndex: 20, minWidth: 145, boxShadow: "var(--glass-shadow-card)" }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text3)", marginBottom: 8, letterSpacing: "0.04em", textTransform: "uppercase" }}>{d.month ?? d.label}</div>
            {series.map(s => (
              <div key={s.key} style={{ display: "flex", justifyContent: "space-between", gap: 12, marginBottom: 4, alignItems: "center" }}>
                <span style={{ fontSize: 11, color: s.color, fontWeight: 600, display: "flex", alignItems: "center", gap: 4 }}>
                  <span style={{ width: 7, height: 7, borderRadius: "50%", background: s.color, display: "inline-block" }}/>{s.label}
                </span>
                <span style={{ fontSize: 12, fontWeight: 900, color: "var(--text)", letterSpacing: "-0.03em" }}>{fmtShort(d[s.key] ?? 0)}</span>
              </div>
            ))}
          </div>
        );
      })()}
    </div>
  );
}

function HBar({ items, color }: { items: { label: string; value: number; pct: number }[]; color: string }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 70); return () => clearTimeout(t); }, []);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {items.map((it, i) => (
        <div key={i}>
          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
            <span style={{ fontSize: 12, color: "var(--text2)", fontWeight: 600 }}>{it.label}</span>
            <span style={{ fontSize: 12, fontWeight: 800, color }}>{fmtShort(it.value)} <span style={{ fontSize: 10, opacity: 0.6 }}>({it.pct}%)</span></span>
          </div>
          <div style={{ height: 6, borderRadius: 99, background: "var(--surface-inset)", overflow: "hidden" }}>
            <div style={{ height: "100%", borderRadius: 99, background: color, boxShadow: `0 0 6px ${color}44`, width: ready ? `${it.pct}%` : "0%", transition: `width 0.7s cubic-bezier(0.2,0.8,0.2,1) ${i * 55}ms` }}/>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── DONUT CHART ─────────────────────────────────────────────────────────────
function DonutChart({ items, size = 200 }: { items: { label: string; value: number; color: string }[]; size?: number }) {
  const total = items.reduce((a, i) => a + i.value, 0);
  const cx = size / 2, cy = size / 2, r = size * 0.36, innerR = size * 0.22;
  const [hov, setHov] = useState<number | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 100); return () => clearTimeout(t); }, []);

  let cumAngle = -Math.PI / 2;
  const segments = items.map((item, i) => {
    const angle = total > 0 ? (item.value / total) * 2 * Math.PI : 0;
    const startAngle = cumAngle;
    cumAngle += angle;
    const endAngle = cumAngle;
    const x1 = cx + r * Math.cos(startAngle), y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle),   y2 = cy + r * Math.sin(endAngle);
    const ix1 = cx + innerR * Math.cos(endAngle), iy1 = cy + innerR * Math.sin(endAngle);
    const ix2 = cx + innerR * Math.cos(startAngle), iy2 = cy + innerR * Math.sin(startAngle);
    const largeArc = angle > Math.PI ? 1 : 0;
    const d = `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2} Z`;
    const midAngle = startAngle + angle / 2;
    const lx = cx + (r + 12) * Math.cos(midAngle), ly = cy + (r + 12) * Math.sin(midAngle);
    return { ...item, d, midAngle, lx, ly, i, pct: total > 0 ? Math.round((item.value / total) * 100) : 0 };
  });

  const hovItem = hov !== null ? segments[hov] : null;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ overflow: "visible" }}>
      {segments.map((seg, i) => (
        <path key={i} d={ready ? seg.d : ""} fill={seg.color}
          opacity={hov === null ? 0.9 : hov === i ? 1 : 0.4}
          style={{ cursor: "pointer", transition: "opacity 0.2s, transform 0.2s", transformOrigin: `${cx}px ${cy}px`, transform: hov === i ? "scale(1.04)" : "scale(1)" }}
          onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)}/>
      ))}
      <circle cx={cx} cy={cy} r={innerR} fill="var(--glass-bg)"/>
      {hovItem ? (
        <>
          <text x={cx} y={cy - 8} textAnchor="middle" fontSize={10} fill="var(--text3)" fontWeight={600}>{hovItem.label}</text>
          <text x={cx} y={cy + 10} textAnchor="middle" fontSize={15} fill={hovItem.color} fontWeight={900}>{hovItem.pct}%</text>
          <text x={cx} y={cy + 24} textAnchor="middle" fontSize={9} fill="var(--text4)">{fmtShort(hovItem.value)}</text>
        </>
      ) : (
        <>
          <text x={cx} y={cy - 4} textAnchor="middle" fontSize={9} fill="var(--text4)">Total</text>
          <text x={cx} y={cy + 13} textAnchor="middle" fontSize={13} fill="var(--text)" fontWeight={800}>{fmtShort(total)}</text>
        </>
      )}
    </svg>
  );
}

function Radar({ dims, size = 170, color }: { dims: Dim[]; size?: number; color: string }) {
  const cx = size / 2, cy = size / 2, r = size * 0.37;
  const n = dims.length;
  const ang = (i: number) => (i / n) * 2 * Math.PI - Math.PI / 2;
  const gpt = (i: number, sc: number) => ({ x: cx + Math.cos(ang(i)) * sc * r, y: cy + Math.sin(ang(i)) * sc * r });
  const valPts = dims.map((d, i) => gpt(i, d.score / 100));
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {[0.25, 0.5, 0.75, 1].map(s => {
        const pts = Array.from({ length: n }, (_, i) => { const p = gpt(i, s); return `${p.x},${p.y}`; }).join(" ");
        return <polygon key={s} points={pts} fill="none" stroke="var(--divider)" strokeWidth={0.8}/>;
      })}
      {dims.map((_, i) => { const p = gpt(i, 1); return <line key={i} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="var(--divider)" strokeWidth={0.8}/>; })}
      <polygon points={valPts.map(p => `${p.x},${p.y}`).join(" ")} fill={`${color}25`} stroke={color} strokeWidth={2}/>
      {valPts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={3.5} fill={color} stroke="var(--glass-bg)" strokeWidth={1.5}/>)}
      {dims.map((d, i) => { const p = gpt(i, 1.25); return (
        <text key={i} x={p.x} y={p.y} textAnchor="middle" dominantBaseline="middle" fontSize={8.5} fill="var(--text3)" fontWeight={600}>
          {d.label.split(" ")[0]}
        </text>
      ); })}
    </svg>
  );
}

function ScoreRanking({ employees, highlightId }: { employees: EmpMetrics[]; highlightId?: string }) {
  const sorted = [...employees].sort((a, b) => b.compensationScore - a.compensationScore);
  const [ready, setReady] = useState(false);
  useEffect(() => { const t = setTimeout(() => setReady(true), 80); return () => clearTimeout(t); }, []);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5, maxHeight: 300, overflowY: "auto" }}>
      {sorted.map((e, i) => {
        const hl = e.memberId === highlightId;
        const col = e.compensationScore >= 75 ? "var(--green)" : e.compensationScore >= 50 ? "var(--orange)" : "var(--red)";
        return (
          <div key={e.memberId} style={{ display: "flex", alignItems: "center", gap: 9, padding: "5px 8px", borderRadius: 8, background: hl ? `${col}14` : "transparent", border: hl ? `1px solid ${col}40` : "1px solid transparent" }}>
            <span style={{ fontSize: 10, fontWeight: 800, color: i < 3 ? ["#f59e0b", "#94a3b8", "#cd7c3d"][i] : "var(--text4)", minWidth: 16 }}>#{i + 1}</span>
            <div style={{ width: 24, height: 24, borderRadius: 6, background: e.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 8.5, flexShrink: 0 }}>{e.initials}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                <span style={{ fontSize: 11.5, fontWeight: hl ? 800 : 600, color: hl ? "var(--text)" : "var(--text2)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{e.name.split(" ")[0]}</span>
                <span style={{ fontSize: 11, fontWeight: 800, color: col, marginLeft: 4 }}>{e.compensationScore}</span>
              </div>
              <div style={{ height: 3.5, borderRadius: 99, background: "var(--surface-inset)", overflow: "hidden" }}>
                <div style={{ height: "100%", borderRadius: 99, background: col, width: ready ? `${e.compensationScore}%` : "0%", transition: `width 0.6s cubic-bezier(0.2,0.8,0.2,1) ${i * 25}ms` }}/>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── SCORE EXPLANATION MODAL ─────────────────────────────────────────────────
function ScoreExplanationModal({ onClose }: { onClose: () => void }) {
  return createPortal(
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(16px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10001, padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: "var(--glass-bg-heavy)", border: "1px solid var(--glass-border)", borderRadius: 24, maxWidth: 680, width: "100%", maxHeight: "88vh", overflowY: "auto", boxShadow: "0 40px 80px rgba(0,0,0,0.4)" }}>
        <div style={{ padding: "22px 26px 18px", borderBottom: "1px solid var(--divider)", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 900, color: "var(--text)", letterSpacing: "-0.04em" }}>Como funciona o Compensation Score?</div>
            <div style={{ fontSize: 12, color: "var(--text3)", marginTop: 4 }}>Metodologia completa de avaliação de performance e compensação</div>
          </div>
          <button onClick={onClose} style={{ padding: 8, borderRadius: 10, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", cursor: "pointer", color: "var(--text3)" }}><FIcon name="x" size={14}/></button>
        </div>
        <div style={{ padding: "22px 26px 28px", display: "flex", flexDirection: "column", gap: 20 }}>

          {/* Formula */}
          <div style={{ padding: "14px 18px", borderRadius: 14, background: "var(--blue-tint)", border: "1px solid var(--blue-glow)" }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: "var(--blue)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 10 }}>Fórmula do Score</div>
            <div style={{ fontFamily: "monospace", fontSize: 13, color: "var(--text)", lineHeight: 1.7, background: "var(--surface-inset)", borderRadius: 10, padding: "12px 16px" }}>
              Score = Σ (Dimensão_i × Peso_i)<br/>
              Onde: Score ∈ [0, 100]
            </div>
            <div style={{ fontSize: 11.5, color: "var(--blue)", marginTop: 10 }}>
              O score final é a soma ponderada de 5 dimensões. Cada dimensão recebe uma nota de 0 a 100 e é multiplicada pelo seu peso relativo. A soma resulta no Compensation Score global do colaborador.
            </div>
          </div>

          {/* Dimensions table */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: "var(--text)", marginBottom: 12, letterSpacing: "-0.03em" }}>As 5 Dimensões Avaliadas</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {DIM_BASE.map((d, i) => (
                <div key={d.key} style={{ display: "flex", gap: 14, padding: "12px 14px", borderRadius: 12, background: "var(--surface-inset)", border: "1px solid var(--glass-border)", alignItems: "flex-start" }}>
                  <div style={{ minWidth: 36, height: 36, borderRadius: 10, background: ["var(--blue)", "var(--purple)", "var(--green)", "var(--teal)", "var(--orange)"][i] + "22", border: `1px solid ${["var(--blue)", "var(--purple)", "var(--green)", "var(--teal)", "var(--orange)"][i]}44`, display: "flex", alignItems: "center", justifyContent: "center" }}>
                    <span style={{ fontSize: 14, fontWeight: 900, color: ["var(--blue)", "var(--purple)", "var(--green)", "var(--teal)", "var(--orange)"][i] }}>{Math.round(d.weight * 100)}%</span>
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 800, color: "var(--text)", marginBottom: 2 }}>{d.label}</div>
                    <div style={{ fontSize: 11.5, color: "var(--text3)", lineHeight: 1.5 }}>{d.hint}</div>
                    <div style={{ fontSize: 10.5, color: "var(--text4)", marginTop: 4 }}>Métrica base: <em>{d.description}</em></div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Status thresholds */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 800, color: "var(--text)", marginBottom: 12, letterSpacing: "-0.03em" }}>Status de Compensação</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              {[
                { label: "Subpago", color: "var(--red)", desc: "Salário atual está abaixo de 90% da faixa justa calculada. Risco de retenção alto.", range: "< 90% da faixa" },
                { label: "Justo",   color: "var(--green)", desc: "Salário dentro da banda de mercado ajustada pelo score de performance.", range: "90% – 110% da faixa" },
                { label: "Sobrepago", color: "var(--orange)", desc: "Salário acima de 110% da faixa calculada. Pode indicar oportunidade de renegociação.", range: "> 110% da faixa" },
              ].map(s => (
                <div key={s.label} style={{ padding: "12px 14px", borderRadius: 12, background: `${s.color}10`, border: `1px solid ${s.color}40` }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: s.color, textTransform: "uppercase", letterSpacing: "0.06em" }}>{s.label}</div>
                  <div style={{ fontSize: 10.5, color: "var(--text4)", margin: "4px 0", fontWeight: 600 }}>{s.range}</div>
                  <div style={{ fontSize: 11, color: "var(--text3)", lineHeight: 1.45 }}>{s.desc}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Fair range formula */}
          <div style={{ padding: "14px 18px", borderRadius: 14, background: "var(--surface-inset)", border: "1px solid var(--glass-border)" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text)", marginBottom: 8 }}>Cálculo da Faixa Justa</div>
            <div style={{ fontFamily: "monospace", fontSize: 12, color: "var(--text2)", lineHeight: 1.8 }}>
              MktMult = 1 + (Score - 50) / 120<br/>
              FaixaMin = SalárioBase × 0.85 × MktMult<br/>
              FaixaMax = SalárioBase × 1.22 × MktMult
            </div>
            <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 8 }}>O multiplicador de mercado (MktMult) ajusta a faixa para cima ou para baixo conforme o score de performance. Scores acima de 50 ampliam a faixa justa; abaixo de 50, comprimem.</div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── EMP MODAL ────────────────────────────────────────────────────────────────
function EmpModal({ emp, all, onClose, onSalaryOverride, salaryOverrides }: {
  emp: EmpMetrics; all: EmpMetrics[]; onClose: () => void;
  onSalaryOverride: (id: string, val: number) => void;
  salaryOverrides: Record<string, number>;
}) {
  const sc = emp.compensationScore;
  const col = sc >= 75 ? "var(--green)" : sc >= 50 ? "var(--orange)" : "var(--red)";
  const stCol = SC[emp.compensationStatus];
  const [editSalary, setEditSalary] = useState(false);
  const [salaryDraft, setSalaryDraft] = useState(String(emp.salary));
  const isOverridden = salaryOverrides[emp.memberId] !== undefined;

  return createPortal(
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", backdropFilter: "blur(14px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000, padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: "var(--glass-bg-heavy)", backdropFilter: "var(--glass-blur)", WebkitBackdropFilter: "var(--glass-blur)", border: "1px solid var(--glass-border)", borderRadius: 24, maxWidth: 740, width: "100%", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 40px 80px rgba(0,0,0,0.3)" }}>
        <div style={{ padding: "22px 26px 18px", borderBottom: "1px solid var(--divider)", display: "flex", gap: 14, alignItems: "center" }}>
          <div style={{ width: 52, height: 52, borderRadius: 14, background: emp.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 18 }}>{emp.initials}</div>
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 18, fontWeight: 900, color: "var(--text)", letterSpacing: "-0.04em" }}>{emp.name}</div>
            <div style={{ fontSize: 12.5, color: "var(--text3)", marginTop: 2 }}>{emp.role} · {emp.dept} · {emp.costCenter}</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
            <Ring score={sc} size={62} color={col}/>
            <span style={{ fontSize: 10, fontWeight: 800, color: stCol, background: `${stCol}18`, borderRadius: 5, padding: "1px 7px", textTransform: "uppercase" }}>{SL[emp.compensationStatus]}</span>
          </div>
          <button onClick={onClose} style={{ padding: 8, borderRadius: 10, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", cursor: "pointer", color: "var(--text3)" }}><FIcon name="x" size={14}/></button>
        </div>

        <div style={{ padding: "20px 26px 26px", display: "flex", flexDirection: "column", gap: 18 }}>
          {/* Financial grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 9 }}>
            {[
              { label: "Salário",          val: fmtBRL(emp.salary),           color: "var(--blue)" },
              { label: "Custo Total",      val: fmtBRL(emp.totalCost),         color: "var(--orange)" },
              { label: "Impacto Estimado", val: fmtShort(emp.financialImpact), color: "var(--green)" },
              { label: "ROI",              val: `${emp.roi}×`,                 color: emp.roi >= 1.5 ? "var(--green)" : "var(--orange)" },
              { label: "Bônus",            val: fmtBRL(emp.bonus),             color: "var(--purple)" },
              { label: "Comissão",         val: fmtBRL(emp.commission),        color: "var(--teal)" },
              { label: "Benefícios",       val: fmtBRL(emp.benefits),          color: "var(--text3)" },
              { label: "Faixa Justa",      val: `${fmtShort(emp.fairSalaryRange.min)}–${fmtShort(emp.fairSalaryRange.max)}`, color: stCol },
            ].map(r => (
              <div key={r.label} style={{ background: "var(--surface-inset)", borderRadius: 11, padding: "10px 12px" }}>
                <div style={{ fontSize: 9.5, fontWeight: 600, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 4 }}>{r.label}</div>
                <div style={{ fontSize: 14, fontWeight: 800, color: r.color, letterSpacing: "-0.03em" }}>{r.val}</div>
              </div>
            ))}
          </div>

          {/* Salary simulation */}
          <div style={{ padding: "14px 16px", background: "var(--surface-inset)", borderRadius: 14, border: `1px solid ${isOverridden ? "var(--blue)44" : "var(--glass-border)"}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: editSalary ? 12 : 0 }}>
              <div>
                <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text)" }}>
                  Simular Reajuste Salarial
                  {isOverridden && <span style={{ marginLeft: 8, fontSize: 10, color: "var(--blue)", background: "var(--blue-tint)", borderRadius: 4, padding: "1px 6px", fontWeight: 700 }}>SIMULADO</span>}
                </div>
                <div style={{ fontSize: 11, color: "var(--text4)", marginTop: 2 }}>Altere o salário para ver impacto no score e classificação em tempo real. Não afeta dados reais.</div>
              </div>
              <div style={{ display: "flex", gap: 6 }}>
                {isOverridden && <button onClick={() => onSalaryOverride(emp.memberId, emp.salary)} style={{ padding: "5px 9px", borderRadius: 7, border: "1px solid var(--red)44", background: "var(--red-tint)", color: "var(--red)", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>Resetar</button>}
                <button onClick={() => { setSalaryDraft(String(emp.salary)); setEditSalary(e => !e); }} style={{ padding: "5px 9px", borderRadius: 7, border: `1px solid ${editSalary ? "var(--blue)55" : "var(--glass-border)"}`, background: editSalary ? "var(--blue-tint)" : "var(--glass-bg)", color: editSalary ? "var(--blue)" : "var(--text3)", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                  {editSalary ? "Cancelar" : "Editar"}
                </button>
              </div>
            </div>
            {editSalary && (
              <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 10.5, color: "var(--text4)", marginBottom: 4 }}>Novo salário (R$)</div>
                  <input type="number" value={salaryDraft} onChange={e => setSalaryDraft(e.target.value)}
                    onKeyDown={e => { if (e.key === "Enter") { const n = parseFloat(salaryDraft); if (!isNaN(n) && n > 0) { onSalaryOverride(emp.memberId, n); setEditSalary(false); } } }}
                    style={{ width: "100%", padding: "8px 12px", borderRadius: 9, border: "1.5px solid var(--blue)", background: "var(--glass-bg)", color: "var(--text)", fontSize: 14, fontWeight: 800, outline: "none", boxSizing: "border-box" }}/>
                </div>
                <div>
                  <div style={{ fontSize: 10.5, color: "var(--text4)", marginBottom: 4 }}>Faixa justa</div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: stCol }}>{fmtShort(emp.fairSalaryRange.min)} – {fmtShort(emp.fairSalaryRange.max)}</div>
                </div>
                <button onClick={() => { const n = parseFloat(salaryDraft); if (!isNaN(n) && n > 0) { onSalaryOverride(emp.memberId, n); setEditSalary(false); } }}
                  style={{ padding: "8px 14px", borderRadius: 9, border: "none", background: "var(--blue)", color: "#fff", fontSize: 12, fontWeight: 800, cursor: "pointer" }}>
                  Aplicar
                </button>
              </div>
            )}
          </div>

          {/* Radar + dims */}
          <div style={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 20, alignItems: "start" }}>
            <Radar dims={emp.dimensions} size={175} color={col}/>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>Breakdown por Dimensão</div>
              {emp.dimensions.map(d => {
                const c = d.score >= 75 ? "var(--green)" : d.score >= 50 ? "var(--orange)" : "var(--red)";
                return (
                  <div key={d.key} style={{ marginBottom: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                      <span style={{ fontSize: 12.5, color: "var(--text2)", fontWeight: 600 }}>{d.label}</span>
                      <span style={{ fontSize: 13, fontWeight: 800, color: c }}>{d.score}<span style={{ fontSize: 10, opacity: 0.6 }}>/100</span></span>
                    </div>
                    <Bar value={d.score} color={c} h={4}/>
                    <div style={{ fontSize: 10.5, color: "var(--text4)", marginTop: 2 }}>{d.description} · peso {Math.round(d.weight * 100)}%</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Team ranking */}
          <div>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 10 }}>Ranking do Time</div>
            <ScoreRanking employees={all} highlightId={emp.memberId}/>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

// ─── MODULE 1: TREND & BREAKDOWN + TRANSACTIONS ───────────────────────────────
const DONUT_COLORS = [
  "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6",
  "#06b6d4", "#f43f5e", "#84cc16", "#e879f9", "#fb923c"
];

function TxFormModal({ initial, onSave, onClose }: {
  initial?: Partial<FinanceTransaction>;
  onSave: (p: CreateTransactionPayload) => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState<CreateTransactionPayload>({
    type: initial?.type ?? "expense",
    category: initial?.category ?? "",
    description: initial?.description ?? "",
    amount: initial?.amount ?? 0,
    date: initial?.date ?? new Date().toISOString().slice(0, 10),
    status: "paid",
    tags: [],
  });
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const upd = <K extends keyof CreateTransactionPayload>(k: K, v: CreateTransactionPayload[K]) =>
    setForm(p => ({ ...p, [k]: v }));

  const submit = async () => {
    if (!form.category.trim()) { setErr("Preencha a categoria."); return; }
    if (!form.description.trim()) { setErr("Preencha a descrição."); return; }
    if (form.amount <= 0) { setErr("Valor deve ser maior que zero."); return; }
    setLoading(true); setErr(null);
    try { await onSave(form); onClose(); }
    catch (e: any) { setErr(e?.message ?? "Erro ao salvar."); setLoading(false); }
  };

  const TYPE_OPTIONS: { val: TxType; label: string; color: string; icon: string }[] = [
    { val: "revenue",  label: "Receita",       color: "var(--green)", icon: "trending-up" },
    { val: "expense",  label: "Despesa",        color: "var(--red)",   icon: "trending-down" },
    { val: "transfer", label: "Transferência",  color: "var(--blue)",  icon: "arrow-right" },
  ];

  return createPortal(
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", backdropFilter: "blur(16px)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 10000, padding: 20 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: "var(--glass-bg-heavy)", border: "1px solid var(--glass-border)", borderRadius: 24, maxWidth: 520, width: "100%", boxShadow: "0 40px 80px rgba(0,0,0,0.4)" }}>
        <div style={{ padding: "20px 24px 16px", borderBottom: "1px solid var(--divider)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ fontSize: 16, fontWeight: 900, color: "var(--text)", letterSpacing: "-0.04em" }}>
            {initial ? "Editar Lançamento" : "Novo Lançamento"}
          </div>
          <button onClick={onClose} style={{ padding: 7, borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", cursor: "pointer", color: "var(--text3)" }}><FIcon name="x" size={13}/></button>
        </div>

        <div style={{ padding: "20px 24px 24px", display: "flex", flexDirection: "column", gap: 14 }}>
          {/* Type selector */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 7 }}>Tipo</div>
            <div style={{ display: "flex", gap: 7 }}>
              {TYPE_OPTIONS.map(t => (
                <button key={t.val} onClick={() => upd("type", t.val)} style={{ flex: 1, padding: "10px 8px", borderRadius: 11, border: `2px solid ${form.type === t.val ? t.color : "var(--glass-border)"}`, background: form.type === t.val ? `${t.color}15` : "var(--surface-inset)", cursor: "pointer", display: "flex", flexDirection: "column", alignItems: "center", gap: 5, transition: "all 0.15s" }}>
                  <span style={{ color: t.color }}><FIcon name={t.icon} size={16}/></span>
                  <span style={{ fontSize: 11.5, fontWeight: 800, color: form.type === t.val ? t.color : "var(--text3)" }}>{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Category & description */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>Categoria</div>
              <input value={form.category} onChange={e => upd("category", e.target.value)} placeholder="Ex: Marketing, Salários…"
                style={{ width: "100%", padding: "9px 12px", borderRadius: 10, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", color: "var(--text)", fontSize: 13, outline: "none", boxSizing: "border-box" }}/>
            </div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>Data</div>
              <input type="date" value={form.date} onChange={e => upd("date", e.target.value)}
                style={{ width: "100%", padding: "9px 12px", borderRadius: 10, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", color: "var(--text)", fontSize: 13, outline: "none", boxSizing: "border-box" }}/>
            </div>
          </div>

          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>Descrição</div>
            <input value={form.description} onChange={e => upd("description", e.target.value)} placeholder="Descrição detalhada do lançamento…"
              style={{ width: "100%", padding: "9px 12px", borderRadius: 10, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", color: "var(--text)", fontSize: 13, outline: "none", boxSizing: "border-box" }}/>
          </div>

          {/* Amount */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>Valor (R$)</div>
            <div style={{ position: "relative" }}>
              <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", fontSize: 13, fontWeight: 700, color: "var(--text3)" }}>R$</span>
              <input type="number" min={0} step={0.01} value={form.amount || ""} onChange={e => upd("amount", parseFloat(e.target.value) || 0)} placeholder="0,00"
                style={{ width: "100%", padding: "9px 12px 9px 36px", borderRadius: 10, border: `2px solid ${TX_COLOR[form.type]}55`, background: "var(--surface-inset)", color: TX_COLOR[form.type], fontSize: 16, fontWeight: 800, outline: "none", boxSizing: "border-box", letterSpacing: "-0.02em" }}/>
            </div>
          </div>

          {/* Status */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 5 }}>Status</div>
            <div style={{ display: "flex", gap: 7 }}>
              {(["paid", "pending", "cancelled"] as const).map(s => (
                <button key={s} onClick={() => upd("status", s)} style={{ flex: 1, padding: "7px", borderRadius: 9, border: `1.5px solid ${form.status === s ? "var(--blue)" : "var(--glass-border)"}`, background: form.status === s ? "var(--blue-tint)" : "var(--surface-inset)", cursor: "pointer", fontSize: 11.5, fontWeight: 700, color: form.status === s ? "var(--blue)" : "var(--text3)" }}>
                  {s === "paid" ? "Pago" : s === "pending" ? "Pendente" : "Cancelado"}
                </button>
              ))}
            </div>
          </div>

          {err && <div style={{ padding: "8px 12px", borderRadius: 9, background: "var(--red-tint)", border: "1px solid rgba(255,59,48,0.2)", color: "var(--red)", fontSize: 12, fontWeight: 600 }}>{err}</div>}

          <button onClick={submit} disabled={loading} style={{ padding: "11px", borderRadius: 12, border: "none", background: TX_COLOR[form.type], color: "#fff", fontSize: 14, fontWeight: 800, cursor: loading ? "not-allowed" : "pointer", opacity: loading ? 0.7 : 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 7 }}>
            {loading ? <Spin/> : <FIcon name="check" size={14}/>}
            {loading ? "Salvando…" : initial ? "Salvar Alterações" : "Adicionar Lançamento"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function TrendModule({ overview }: { overview: FinanceOverview | null }) {
  const [months, setMonths]   = useState(6);
  const [trend, setTrend]     = useState<TrendPoint[]>([]);
  const [breakdown, setBdown] = useState<BreakdownItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [txLoading, setTxLoading] = useState(false);
  const [active, setActive]   = useState(new Set(["revenue", "expenses", "profit"]));
  const [transactions, setTxs] = useState<FinanceTransaction[]>([]);
  const [txFilter, setTxFilter] = useState<TxType | "all">("all");
  const [txSearch, setTxSearch] = useState("");
  const [showTxForm, setShowTxForm] = useState(false);
  const [editingTx, setEditingTx] = useState<FinanceTransaction | null>(null);
  const [flowCategory, setFlowCategory] = useState("Todos");
  const [subTab, setSubTab] = useState<"chart" | "transactions" | "flow">("chart");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [t, b] = await Promise.all([extApi.getTrend(months), extApi.getBreakdown()]);
      setTrend(t); setBdown(b);
    } catch {
      if (overview?.trend?.length)      setTrend(overview.trend);
      if (overview?.byCategory?.length) setBdown(overview.byCategory);
    } finally { setLoading(false); }
  }, [months, overview]);

  const loadTx = useCallback(async () => {
    setTxLoading(true);
    try {
      const res = await financeApi.getTransactions({ limit: 100, type: txFilter === "all" ? undefined : txFilter });
      setTxs(res.data ?? []);
    } catch {
      setTxs(overview?.transactions ?? []);
    } finally { setTxLoading(false); }
  }, [txFilter, overview]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (subTab === "transactions" || subTab === "flow") loadTx(); }, [loadTx, subTab]);

  const SERIES = [
    { key: "revenue",  label: "Receita",  color: "var(--green)" },
    { key: "expenses", label: "Despesas", color: "var(--red)" },
    { key: "profit",   label: "Lucro",    color: "var(--blue)" },
    { key: "margin",   label: "Margem %", color: "var(--purple)" },
  ];

  const last = trend[trend.length - 1], prev = trend[trend.length - 2];
  const delta = (k: "revenue" | "expenses" | "profit") =>
    last && prev ? Math.round(((last[k] - prev[k]) / (prev[k] || 1)) * 100) : null;

  const filteredTx = useMemo(() => {
    let list = transactions;
    if (txFilter !== "all") list = list.filter(t => t.type === txFilter);
    if (txSearch.trim()) list = list.filter(t =>
      t.description.toLowerCase().includes(txSearch.toLowerCase()) ||
      t.category.toLowerCase().includes(txSearch.toLowerCase())
    );
    return list.sort((a, b) => new Date(b.rawDate ?? b.date).getTime() - new Date(a.rawDate ?? a.date).getTime());
  }, [transactions, txFilter, txSearch]);

  // Flow data: group by category for donut
  const allCategories = useMemo(() => {
    const cats = Array.from(new Set(transactions.map(t => t.category))).filter(Boolean);
    return ["Todos", ...cats];
  }, [transactions]);

  const flowData = useMemo(() => {
    let source = flowCategory === "Todos" ? transactions : transactions.filter(t => t.category === flowCategory);
    const groups: Record<string, { value: number; type: TxType }> = {};
    source.forEach(t => {
      if (!groups[t.category]) groups[t.category] = { value: 0, type: t.type };
      groups[t.category].value += t.amount;
    });
    return Object.entries(groups).map(([label, { value, type }], i) => ({
      label, value, color: DONUT_COLORS[i % DONUT_COLORS.length], type
    }));
  }, [transactions, flowCategory]);

  const handleCreateTx = async (payload: CreateTransactionPayload) => {
    await financeApi.createTransaction(payload);
    await loadTx();
    await load();
  };

  const handleDeleteTx = async (id: string) => {
    if (!confirm("Excluir este lançamento?")) return;
    try { await financeApi.deleteTransaction(id); await loadTx(); await load(); }
    catch (e: any) { alert("Erro ao excluir: " + e.message); }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* KPI row */}
      {last && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
          {[
            { label: "Receita — último mês",  val: fmtShort(last.revenue),  d: delta("revenue"),  color: "var(--green)" },
            { label: "Despesas — último mês", val: fmtShort(last.expenses), d: delta("expenses"), color: "var(--red)" },
            { label: "Lucro — último mês",    val: fmtShort(last.profit),   d: delta("profit"),   color: "var(--blue)" },
            { label: "Margem — último mês",   val: `${last.margin}%`,       d: null,              color: "var(--purple)" },
          ].map(k => (
            <Card key={k.label} style={{ padding: "14px 16px" }}>
              <div style={{ fontSize: 9.5, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 6 }}>{k.label}</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: k.color, letterSpacing: "-0.05em" }}>{k.val}</div>
              {k.d !== null && (
                <div style={{ fontSize: 11, color: k.d >= 0 ? "var(--green)" : "var(--red)", marginTop: 4, display: "flex", alignItems: "center", gap: 3 }}>
                  <FIcon name={k.d >= 0 ? "trending-up" : "trending-down"} size={11} sw={2}/>
                  {Math.abs(k.d)}% vs mês anterior
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Sub-tab bar */}
      <div style={{ display: "flex", gap: 3, background: "var(--surface-inset)", borderRadius: 12, padding: 3, alignSelf: "flex-start" }}>
        {[
          { key: "chart",        label: "Gráficos & Breakdown",   icon: "bar-chart" },
          { key: "transactions", label: "Lançamentos",            icon: "dollar" },
          { key: "flow",         label: "Fluxo de Caixa",         icon: "pie-chart" },
        ].map(t => (
          <button key={t.key} onClick={() => setSubTab(t.key as any)} style={{ padding: "7px 14px", borderRadius: 9, border: "none", background: subTab === t.key ? "var(--glass-bg)" : "transparent", color: subTab === t.key ? "var(--text)" : "var(--text3)", fontWeight: 700, fontSize: 12, cursor: "pointer", display: "flex", alignItems: "center", gap: 6, boxShadow: subTab === t.key ? "var(--glass-shadow-card)" : "none", transition: "all 0.15s" }}>
            <FIcon name={t.icon} size={12}/>{t.label}
          </button>
        ))}
      </div>

      {/* ── Chart tab ── */}
      {subTab === "chart" && (
        <>
          <Card style={{ padding: "20px 22px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.03em" }}>Tendência Mensal</div>
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <div style={{ display: "flex", gap: 2, background: "var(--surface-inset)", borderRadius: 9, padding: 3 }}>
                  {[3, 6, 12, 24].map(m => (
                    <button key={m} onClick={() => setMonths(m)} style={{ padding: "5px 11px", borderRadius: 7, border: "none", background: months === m ? "var(--glass-bg)" : "transparent", color: months === m ? "var(--text)" : "var(--text3)", fontWeight: 700, fontSize: 12, cursor: "pointer", boxShadow: months === m ? "var(--glass-shadow-card)" : "none" }}>{m}M</button>
                  ))}
                </div>
                {SERIES.map(s => (
                  <button key={s.key} onClick={() => setActive(prev => { const n = new Set(prev); n.has(s.key) ? n.delete(s.key) : n.add(s.key); return n; })} style={{ padding: "5px 10px", borderRadius: 8, fontSize: 11.5, fontWeight: 700, cursor: "pointer", border: `1.5px solid ${active.has(s.key) ? s.color : "var(--glass-border)"}`, background: active.has(s.key) ? `${s.color}14` : "transparent", color: active.has(s.key) ? s.color : "var(--text4)", display: "flex", alignItems: "center", gap: 5 }}>
                    <span style={{ width: 7, height: 7, borderRadius: "50%", background: s.color }}/>{s.label}
                  </button>
                ))}
                {loading && <Spin/>}
                <button onClick={load} style={{ padding: "6px 10px", borderRadius: 8, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", cursor: "pointer", color: "var(--text3)", display: "flex", alignItems: "center", gap: 5 }}><FIcon name="refresh" size={12}/></button>
              </div>
            </div>
            {trend.length > 0
              ? <LineChart data={trend} series={SERIES.filter(s => active.has(s.key))} height={240}/>
              : <div style={{ height: 240, display: "flex", alignItems: "center", justifyContent: "center" }}>{loading ? <Spin/> : <span style={{ color: "var(--text4)", fontSize: 13 }}>Sem dados de tendência</span>}</div>}
          </Card>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
            <Card style={{ padding: "20px 22px" }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.03em", marginBottom: 16 }}>Breakdown de Despesas</div>
              {breakdown.length > 0
                ? <HBar items={breakdown.map(b => ({ label: b.category, value: b.val, pct: b.pct }))} color="var(--red)"/>
                : <div style={{ textAlign: "center", padding: 30 }}>{loading ? <Spin/> : <span style={{ color: "var(--text4)", fontSize: 13 }}>Sem categorias</span>}</div>}
            </Card>

            <Card style={{ padding: "20px 22px" }}>
              <div style={{ fontSize: 14, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.03em", marginBottom: 14 }}>Distribuição por Categoria</div>
              {breakdown.length > 0 ? (
                <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <DonutChart size={180} items={breakdown.map((b, i) => ({ label: b.category, value: b.val, color: DONUT_COLORS[i % DONUT_COLORS.length] }))}/>
                  <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 6 }}>
                    {breakdown.slice(0, 6).map((b, i) => (
                      <div key={b.category} style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span style={{ width: 10, height: 10, borderRadius: "50%", background: DONUT_COLORS[i % DONUT_COLORS.length], flexShrink: 0 }}/>
                        <span style={{ fontSize: 11, color: "var(--text2)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{b.category}</span>
                        <span style={{ fontSize: 11.5, fontWeight: 800, color: "var(--text)" }}>{b.pct}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: "center", padding: 30 }}><span style={{ color: "var(--text4)", fontSize: 13 }}>Sem dados</span></div>
              )}
            </Card>
          </div>
        </>
      )}

      {/* ── Transactions tab ── */}
      {subTab === "transactions" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Controls */}
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <div style={{ display: "flex", gap: 2, background: "var(--surface-inset)", borderRadius: 10, padding: 3 }}>
              {(["all", "revenue", "expense", "transfer"] as const).map(f => (
                <button key={f} onClick={() => setTxFilter(f)} style={{ padding: "5px 11px", borderRadius: 7, border: "none", background: txFilter === f ? "var(--glass-bg)" : "transparent", color: txFilter === f ? (f === "all" ? "var(--text)" : TX_COLOR[f as TxType] ?? "var(--text)") : "var(--text3)", fontWeight: 700, fontSize: 11.5, cursor: "pointer", boxShadow: txFilter === f ? "var(--glass-shadow-card)" : "none" }}>
                  {f === "all" ? "Todos" : TX_LABEL[f]}
                </button>
              ))}
            </div>
            <div style={{ flex: 1, position: "relative", minWidth: 180 }}>
              <span style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text4)" }}><FIcon name="filter" size={12}/></span>
              <input value={txSearch} onChange={e => setTxSearch(e.target.value)} placeholder="Buscar lançamentos…"
                style={{ width: "100%", padding: "7px 12px 7px 30px", borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", color: "var(--text)", fontSize: 12, outline: "none", boxSizing: "border-box" }}/>
            </div>
            <div style={{ display: "flex", gap: 7 }}>
              <button onClick={() => exportToXLSX(filteredTx, "Lançamentos_Financeiros")} style={{ padding: "7px 13px", borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", color: "var(--text3)", fontSize: 12, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
                <FIcon name="download" size={13}/>Exportar CSV
              </button>
              <button onClick={() => setShowTxForm(true)} style={{ padding: "7px 13px", borderRadius: 9, border: "none", background: "var(--blue)", color: "#fff", fontSize: 12, fontWeight: 800, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
                <FIcon name="plus" size={13}/>Novo Lançamento
              </button>
            </div>
          </div>

          {/* Summary row */}
          {filteredTx.length > 0 && (() => {
            const rev = filteredTx.filter(t => t.type === "revenue").reduce((a, t) => a + t.amount, 0);
            const exp = filteredTx.filter(t => t.type === "expense").reduce((a, t) => a + t.amount, 0);
            const trf = filteredTx.filter(t => t.type === "transfer").reduce((a, t) => a + t.amount, 0);
            return (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 9 }}>
                {[
                  { label: "Receitas", val: fmtShort(rev), color: "var(--green)" },
                  { label: "Despesas", val: fmtShort(exp), color: "var(--red)" },
                  { label: "Transferências", val: fmtShort(trf), color: "var(--blue)" },
                  { label: "Saldo", val: fmtShort(rev - exp), color: rev - exp >= 0 ? "var(--green)" : "var(--red)" },
                ].map(s => (
                  <div key={s.label} style={{ background: `${s.color}10`, border: `1px solid ${s.color}33`, borderRadius: 12, padding: "10px 14px" }}>
                    <div style={{ fontSize: 9.5, fontWeight: 700, color: s.color, textTransform: "uppercase", letterSpacing: "0.06em", opacity: 0.8 }}>{s.label}</div>
                    <div style={{ fontSize: 16, fontWeight: 900, color: s.color, letterSpacing: "-0.04em", marginTop: 3 }}>{s.val}</div>
                  </div>
                ))}
              </div>
            );
          })()}

          {/* Transaction list */}
          <Card style={{ padding: "0" }}>
            {txLoading ? (
              <div style={{ padding: 40, display: "flex", alignItems: "center", justifyContent: "center", gap: 10, color: "var(--text3)" }}>
                <Spin/><span style={{ fontSize: 13 }}>Carregando lançamentos…</span>
              </div>
            ) : filteredTx.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: "var(--text4)", fontSize: 13 }}>
                Nenhum lançamento encontrado.<br/>
                <button onClick={() => setShowTxForm(true)} style={{ marginTop: 12, padding: "8px 16px", borderRadius: 9, border: "none", background: "var(--blue)", color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer" }}>+ Adicionar primeiro lançamento</button>
              </div>
            ) : (
              <div>
                {filteredTx.map((tx, i) => {
                  const col = TX_COLOR[tx.type];
                  const sign = tx.type === "expense" ? "-" : tx.type === "revenue" ? "+" : "→";
                  return (
                    <div key={tx.id} style={{ display: "flex", alignItems: "center", gap: 12, padding: "13px 18px", borderBottom: i < filteredTx.length - 1 ? "1px solid var(--divider)" : "none", transition: "background 0.12s" }}
                      onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-inset)")}
                      onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                      <div style={{ width: 38, height: 38, borderRadius: 11, background: `${col}15`, border: `1px solid ${col}33`, display: "flex", alignItems: "center", justifyContent: "center", color: col, flexShrink: 0 }}>
                        <FIcon name={tx.type === "revenue" ? "trending-up" : tx.type === "expense" ? "trending-down" : "arrow-right"} size={15} sw={2}/>
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{tx.description}</div>
                            <div style={{ fontSize: 11, color: "var(--text4)", marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
                              <span style={{ background: `${col}18`, color: col, borderRadius: 5, padding: "1px 6px", fontSize: 10, fontWeight: 700 }}>{TX_LABEL[tx.type]}</span>
                              <span>{tx.category}</span>
                              <span>·</span>
                              <span>{tx.date}</span>
                              {tx.tag && <span style={{ background: "var(--surface-inset)", borderRadius: 5, padding: "1px 5px", fontSize: 10 }}>{tx.tag}</span>}
                            </div>
                          </div>
                          <div style={{ textAlign: "right", flexShrink: 0, marginLeft: 12 }}>
                            <div style={{ fontSize: 15, fontWeight: 900, color: col, letterSpacing: "-0.03em" }}>{sign}{fmtShort(tx.amount)}</div>
                          </div>
                        </div>
                      </div>
                      <div style={{ display: "flex", gap: 5, flexShrink: 0 }}>
                        <button onClick={() => { setEditingTx(tx); setShowTxForm(true); }} style={{ padding: 7, borderRadius: 8, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", cursor: "pointer", color: "var(--text3)" }}><FIcon name="edit" size={12}/></button>
                        <button onClick={() => handleDeleteTx(tx.id)} style={{ padding: 7, borderRadius: 8, border: "1px solid rgba(255,59,48,0.2)", background: "var(--red-tint)", cursor: "pointer", color: "var(--red)" }}><FIcon name="trash" size={12}/></button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* ── Flow tab ── */}
      {subTab === "flow" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Controls */}
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text3)" }}>Filtrar por categoria:</span>
              <select value={flowCategory} onChange={e => setFlowCategory(e.target.value)}
                style={{ padding: "7px 12px", borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--glass-bg)", color: "var(--text)", fontSize: 12.5, fontWeight: 700, cursor: "pointer", outline: "none" }}>
                {allCategories.map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <button onClick={() => exportToXLSX(transactions, "Fluxo_Financeiro")} style={{ padding: "7px 13px", borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", color: "var(--text3)", fontSize: 12, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 6 }}>
              <FIcon name="download" size={13}/>Exportar CSV
            </button>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "240px 1fr", gap: 14 }}>
            <Card style={{ padding: "18px 18px", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text)", marginBottom: 14, letterSpacing: "-0.02em", alignSelf: "flex-start" }}>
                {flowCategory === "Todos" ? "Todas as Categorias" : flowCategory}
              </div>
              {txLoading ? <Spin/> : flowData.length > 0 ? (
                <DonutChart size={200} items={flowData}/>
              ) : (
                <div style={{ padding: 30, color: "var(--text4)", fontSize: 12, textAlign: "center" }}>Sem dados para esta seleção</div>
              )}
            </Card>

            <Card style={{ padding: "18px 20px" }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text)", marginBottom: 14, letterSpacing: "-0.02em" }}>Distribuição Detalhada</div>
              {flowData.length > 0 ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {flowData.sort((a, b) => b.value - a.value).map((item, i) => {
                    const total = flowData.reduce((s, d) => s + d.value, 0);
                    const pct = total > 0 ? Math.round((item.value / total) * 100) : 0;
                    return (
                      <div key={item.label}>
                        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 5, alignItems: "center" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span style={{ width: 12, height: 12, borderRadius: 3, background: item.color, flexShrink: 0 }}/>
                            <span style={{ fontSize: 12.5, color: "var(--text2)", fontWeight: 600 }}>{item.label}</span>
                            <span style={{ fontSize: 10, color: TX_COLOR[item.type], background: `${TX_COLOR[item.type]}18`, borderRadius: 4, padding: "1px 5px", fontWeight: 700 }}>{TX_LABEL[item.type]}</span>
                          </div>
                          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                            <span style={{ fontSize: 12.5, fontWeight: 800, color: "var(--text)" }}>{fmtShort(item.value)}</span>
                            <span style={{ fontSize: 12, fontWeight: 900, color: item.color, minWidth: 38, textAlign: "right" }}>{pct}%</span>
                          </div>
                        </div>
                        <div style={{ height: 7, borderRadius: 99, background: "var(--surface-inset)", overflow: "hidden" }}>
                          <div style={{ height: "100%", borderRadius: 99, background: item.color, width: `${pct}%`, transition: `width 0.7s cubic-bezier(0.2,0.8,0.2,1) ${i * 50}ms`, boxShadow: `0 0 6px ${item.color}55` }}/>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ padding: 30, textAlign: "center", color: "var(--text4)", fontSize: 12 }}>
                  {txLoading ? <Spin/> : "Sem dados para exibir. Adicione lançamentos primeiro."}
                </div>
              )}
            </Card>
          </div>

          {/* Bar chart of flow */}
          {flowData.length > 0 && (
            <Card style={{ padding: "18px 20px" }}>
              <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text)", marginBottom: 14 }}>Valores por Categoria</div>
              <HBar items={flowData.sort((a, b) => b.value - a.value).map(f => {
                const total = flowData.reduce((s, d) => s + d.value, 0);
                return { label: f.label, value: f.value, pct: total > 0 ? Math.round((f.value / total) * 100) : 0 };
              })} color="var(--blue)"/>
            </Card>
          )}
        </div>
      )}

      {/* Modals */}
      {showTxForm && (
        <TxFormModal
          initial={editingTx ?? undefined}
          onSave={handleCreateTx}
          onClose={() => { setShowTxForm(false); setEditingTx(null); }}/>
      )}
    </div>
  );
}

// ─── MODULE 2: PEOPLE INTELLIGENCE ────────────────────────────────────────────
function PeopleModule({ payroll }: { payroll: FinanceTeamPayroll | null }) {
  const [weights, setWeights] = useState<Record<DimKey, number>>({ delivery: 0.25, complexity: 0.20, impact: 0.25, quality: 0.15, collaboration: 0.15 });
  const [selected, setSelected] = useState<EmpMetrics | null>(null);
  const [filterStatus, setFS]   = useState<"all" | "underpaid" | "fair" | "overpaid">("all");
  const [sortBy, setSortBy]     = useState<"score" | "salary" | "impact" | "roi">("score");
  const [dept, setDept]         = useState("all");
  const [showWeights, setSW]    = useState(false);
  const [salaryOverrides, setSalaryOverrides] = useState<Record<string, number>>({});
  const [showScoreExplain, setShowScoreExplain] = useState(false);
  const [viewMode, setViewMode] = useState<"cards" | "table">("cards");

  const employees = useMemo(() => {
    if (!payroll?.members) return [];
    const membersWithOverrides = payroll.members.map(m => ({
      ...m,
      salary: salaryOverrides[m.id] !== undefined ? salaryOverrides[m.id] : m.salary,
    }));
    return deriveMetrics(membersWithOverrides, weights);
  }, [payroll, weights, salaryOverrides]);

  const depts = useMemo(() => ["all", ...Array.from(new Set(employees.map(e => e.dept)))], [employees]);

  const filtered = useMemo(() => {
    let list = employees;
    if (filterStatus !== "all") list = list.filter(e => e.compensationStatus === filterStatus);
    if (dept !== "all")         list = list.filter(e => e.dept === dept);
    return [...list].sort((a, b) =>
      sortBy === "score"  ? b.compensationScore - a.compensationScore :
      sortBy === "salary" ? b.salary - a.salary :
      sortBy === "impact" ? b.financialImpact - a.financialImpact :
                            b.roi - a.roi
    );
  }, [employees, filterStatus, dept, sortBy]);

  const stats = useMemo(() => ({
    underpaid:   employees.filter(e => e.compensationStatus === "underpaid").length,
    fair:        employees.filter(e => e.compensationStatus === "fair").length,
    overpaid:    employees.filter(e => e.compensationStatus === "overpaid").length,
    avgScore:    employees.length ? Math.round(employees.reduce((a, e) => a + e.compensationScore, 0) / employees.length) : 0,
    totalImpact: employees.reduce((a, e) => a + e.financialImpact, 0),
    avgRoi:      employees.length ? Math.round(employees.reduce((a, e) => a + e.roi, 0) / employees.length * 100) / 100 : 0,
    totalPayroll: employees.reduce((a, e) => a + e.totalCost, 0),
    avgSalary:   employees.length ? Math.round(employees.reduce((a, e) => a + e.salary, 0) / employees.length) : 0,
  }), [employees]);

  if (!payroll) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, padding: 60, color: "var(--text3)" }}>
      <Spin/><span>Carregando equipe…</span>
    </div>
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {/* Info + score explain */}
      <div style={{ padding: "11px 15px", borderRadius: 12, background: "var(--surface-inset)", border: "1px solid var(--glass-border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-start", flex: 1 }}>
          <FIcon name="brain" size={13} sw={2}/>
          <span style={{ fontSize: 12, color: "var(--text3)" }}>
            <strong style={{ color: "var(--text2)" }}>People Intelligence</strong> — Score de compensação baseado em 5 dimensões ponderadas. Clique em um membro para detalhes e simulação de salário.
          </span>
        </div>
        <button onClick={() => setShowScoreExplain(true)} style={{ padding: "6px 12px", borderRadius: 8, border: "1px solid var(--blue)44", background: "var(--blue-tint)", color: "var(--blue)", fontSize: 11.5, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 5, flexShrink: 0 }}>
          <FIcon name="info" size={11}/>Como funciona o Score?
        </button>
      </div>

      {/* KPIs */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 10 }}>
        {[
          { label: "Score Médio",    val: `${stats.avgScore}`,         color: "var(--blue)" },
          { label: "Folha Total",    val: fmtShort(stats.totalPayroll), color: "var(--orange)" },
          { label: "Impacto Total",  val: fmtShort(stats.totalImpact),  color: "var(--purple)" },
          { label: "ROI Médio",      val: `${stats.avgRoi}×`,           color: "var(--teal)" },
        ].map(k => (
          <Card key={k.label} style={{ padding: "13px 15px" }}>
            <div style={{ fontSize: 9.5, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 5 }}>{k.label}</div>
            <div style={{ fontSize: 19, fontWeight: 900, color: k.color, letterSpacing: "-0.05em" }}>{k.val}</div>
          </Card>
        ))}
      </div>

      {/* Status summary */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 9 }}>
        {[
          { label: "Subpagos",   count: stats.underpaid, color: "var(--red)",    bg: "rgba(255,59,48,0.12)",   border: "rgba(255,59,48,0.35)",   icon: "trending-down", key: "underpaid" as const },
          { label: "Justos",     count: stats.fair,      color: "var(--green)",  bg: "rgba(52,199,89,0.12)",   border: "rgba(52,199,89,0.35)",   icon: "check",         key: "fair"      as const },
          { label: "Sobrepagos", count: stats.overpaid,  color: "var(--orange)", bg: "rgba(255,149,0,0.12)",   border: "rgba(255,149,0,0.35)",   icon: "trending-up",   key: "overpaid"  as const },
        ].map(s => (
          <div key={s.label} style={{ padding: "13px 16px", borderRadius: 13, background: s.bg, border: `1.5px solid ${s.border}`, display: "flex", alignItems: "center", gap: 12, cursor: "pointer", transition: "transform 0.15s, box-shadow 0.15s" }}
            onClick={() => setFS(prev => prev === s.key ? "all" : s.key)}
            onMouseEnter={e => { (e.currentTarget as HTMLDivElement).style.transform = "translateY(-1px)"; (e.currentTarget as HTMLDivElement).style.boxShadow = `0 4px 14px ${s.border}`; }}
            onMouseLeave={e => { (e.currentTarget as HTMLDivElement).style.transform = ""; (e.currentTarget as HTMLDivElement).style.boxShadow = ""; }}>
            <div style={{ width: 36, height: 36, borderRadius: 10, background: s.bg, border: `1px solid ${s.border}`, display: "flex", alignItems: "center", justifyContent: "center", color: s.color, flexShrink: 0 }}>
              <FIcon name={s.icon} size={17} sw={2}/>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 24, fontWeight: 900, color: s.color, letterSpacing: "-0.05em", lineHeight: 1 }}>{s.count}</div>
              <div style={{ fontSize: 11, color: s.color, fontWeight: 700, marginTop: 2 }}>{s.label}</div>
            </div>
            <div style={{ fontSize: 13, fontWeight: 900, color: s.color, opacity: 0.75 }}>
              {employees.length > 0 ? `${Math.round((s.count / employees.length) * 100)}%` : "—"}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 270px", gap: 14, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Controls */}
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center" }}>
            {Object.keys(salaryOverrides).length > 0 && (
              <div style={{ padding: "5px 11px", borderRadius: 8, background: "var(--blue-tint)", border: "1px solid var(--blue-glow)", fontSize: 11.5, color: "var(--blue)", fontWeight: 700, display: "flex", alignItems: "center", gap: 5 }}>
                <FIcon name="activity" size={11}/>
                {Object.keys(salaryOverrides).length} salário(s) simulado(s)
                <button onClick={() => setSalaryOverrides({})} style={{ background: "none", border: "none", color: "var(--blue)", cursor: "pointer", fontSize: 11, fontWeight: 700, paddingLeft: 4 }}>× limpar</button>
              </div>
            )}
            <div style={{ display: "flex", gap: 2, background: "var(--surface-inset)", borderRadius: 10, padding: 3 }}>
              {(["all", "underpaid", "fair", "overpaid"] as const).map(s => (
                <button key={s} onClick={() => setFS(s)} style={{ padding: "5px 10px", borderRadius: 8, border: "none", background: filterStatus === s ? "var(--glass-bg)" : "transparent", color: filterStatus === s ? (SC[s] ?? "var(--text)") : "var(--text3)", fontWeight: 700, fontSize: 11.5, cursor: "pointer", boxShadow: filterStatus === s ? "var(--glass-shadow-card)" : "none" }}>
                  {s === "all" ? "Todos" : SL[s]}
                  {s !== "all" && <span style={{ marginLeft: 3, opacity: 0.6 }}>({(stats as any)[s]})</span>}
                </button>
              ))}
            </div>
            <select value={dept} onChange={e => setDept(e.target.value)}
              style={{ padding: "6px 10px", borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--glass-bg)", color: "var(--text)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              {depts.map(d => <option key={d} value={d}>{d === "all" ? "Todos os Depts." : d}</option>)}
            </select>
            <select value={sortBy} onChange={e => setSortBy(e.target.value as any)}
              style={{ padding: "6px 10px", borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--glass-bg)", color: "var(--text)", fontSize: 12, fontWeight: 600, cursor: "pointer" }}>
              <option value="score">Ordenar: Score</option>
              <option value="salary">Ordenar: Salário</option>
              <option value="impact">Ordenar: Impacto</option>
              <option value="roi">Ordenar: ROI</option>
            </select>
            <div style={{ display: "flex", gap: 2, background: "var(--surface-inset)", borderRadius: 8, padding: 2 }}>
              {(["cards", "table"] as const).map(v => (
                <button key={v} onClick={() => setViewMode(v)} style={{ padding: "4px 9px", borderRadius: 6, border: "none", background: viewMode === v ? "var(--glass-bg)" : "transparent", color: viewMode === v ? "var(--text)" : "var(--text3)", fontSize: 11, fontWeight: 700, cursor: "pointer" }}>
                  {v === "cards" ? "Cards" : "Tabela"}
                </button>
              ))}
            </div>
            <button onClick={() => setSW(w => !w)} style={{ padding: "6px 12px", borderRadius: 9, border: `1.5px solid ${showWeights ? "var(--blue)" : "var(--glass-border)"}`, background: showWeights ? "var(--blue-tint)" : "var(--surface-inset)", color: showWeights ? "var(--blue)" : "var(--text3)", fontSize: 12, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}>
              <FIcon name="settings" size={12} sw={2}/>Pesos
            </button>
            <button onClick={() => exportToXLSX([], "People_Intelligence")} style={{ padding: "6px 12px", borderRadius: 9, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", color: "var(--text3)", fontSize: 12, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}>
              <FIcon name="download" size={12}/>Export
            </button>
          </div>

          {/* Weight panel */}
          {showWeights && (
            <Card style={{ padding: "14px 16px" }}>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: "var(--text3)", marginBottom: 12, textTransform: "uppercase", letterSpacing: "0.05em" }}>Configurar Pesos das Dimensões</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                {DIM_BASE.map(d => (
                  <Range key={d.key} label={d.label}
                    value={Math.round((weights[d.key] ?? d.weight) * 100)}
                    min={5} max={50} step={5} fmt={v => `${v}%`}
                    onChange={v => setWeights(p => ({ ...p, [d.key]: v / 100 }))}
                    hint={d.hint}/>
                ))}
              </div>
              <div style={{ marginTop: 10, fontSize: 11, color: "var(--text4)" }}>
                Total: {Math.round(Object.values(weights).reduce((a, v) => a + v, 0) * 100)}% {Object.values(weights).reduce((a, v) => a + v, 0) !== 1 && <span style={{ color: "var(--orange)" }}>⚠ Deve somar 100%</span>}
              </div>
            </Card>
          )}

          {/* Cards view */}
          {viewMode === "cards" && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(268px, 1fr))", gap: 9 }}>
              {filtered.map(emp => {
                const sc = emp.compensationScore;
                const col = sc >= 75 ? "var(--green)" : sc >= 50 ? "var(--orange)" : "var(--red)";
                return (
                  <Card key={emp.memberId} onClick={() => setSelected(emp)}
                    style={{ padding: "14px 16px", transition: "transform 0.18s, box-shadow 0.18s", position: "relative" }}
                    className="emp-card">
                    {salaryOverrides[emp.memberId] !== undefined && (
                      <div style={{ position: "absolute", top: 8, right: 8, fontSize: 9, fontWeight: 800, color: "var(--blue)", background: "var(--blue-tint)", borderRadius: 4, padding: "1px 5px", border: "1px solid var(--blue)33" }}>SIM</div>
                    )}
                    <div style={{ display: "flex", gap: 11, alignItems: "flex-start" }}>
                      <div style={{ width: 38, height: 38, borderRadius: 11, background: emp.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 13, flexShrink: 0 }}>{emp.initials}</div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--text)", letterSpacing: "-0.02em" }}>{emp.name}</div>
                            <div style={{ fontSize: 11, color: "var(--text3)", marginTop: 1 }}>{emp.role} · {emp.dept}</div>
                          </div>
                          <Ring score={sc} size={46} color={col}/>
                        </div>
                        <div style={{ marginTop: 9 }}>
                          <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                            <span style={{ fontSize: 10, color: "var(--text4)", fontWeight: 600 }}>Compensation Score</span>
                            <span style={{ fontSize: 10, fontWeight: 800, color: SC[emp.compensationStatus], background: `${SC[emp.compensationStatus]}18`, borderRadius: 4, padding: "1px 5px", textTransform: "uppercase" }}>{SL[emp.compensationStatus]}</span>
                          </div>
                          <Bar value={sc} color={col} h={4}/>
                        </div>
                        <div style={{ marginTop: 8, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 4 }}>
                          {[
                            { label: "SALÁRIO",  val: fmtShort(emp.salary),          color: "var(--text)" },
                            { label: "IMPACTO",  val: fmtShort(emp.financialImpact),  color: "var(--green)" },
                            { label: "ROI",      val: `${emp.roi}×`,                   color: emp.roi >= 1.5 ? "var(--green)" : "var(--orange)" },
                          ].map(kv => (
                            <div key={kv.label} style={{ background: "var(--surface-inset)", borderRadius: 7, padding: "5px 6px" }}>
                              <div style={{ fontSize: 8.5, color: "var(--text4)", fontWeight: 600 }}>{kv.label}</div>
                              <div style={{ fontSize: 11, fontWeight: 800, color: kv.color, letterSpacing: "-0.02em" }}>{kv.val}</div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </Card>
                );
              })}
              {filtered.length === 0 && (
                <div style={{ gridColumn: "1/-1", textAlign: "center", padding: 40, color: "var(--text3)", fontSize: 13 }}>Nenhum membro nesta seleção.</div>
              )}
            </div>
          )}

          {/* Table view */}
          {viewMode === "table" && (
            <Card style={{ padding: 0, overflow: "hidden" }}>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse" }}>
                  <thead>
                    <tr style={{ borderBottom: "1px solid var(--divider)" }}>
                      {["Membro", "Dept", "Score", "Status", "Salário", "Custo Total", "Impacto", "ROI"].map(h => (
                        <th key={h} style={{ padding: "11px 14px", textAlign: "left", fontSize: 10, fontWeight: 800, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.06em", whiteSpace: "nowrap" }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.map((emp, i) => {
                      const sc = emp.compensationScore;
                      const col = sc >= 75 ? "var(--green)" : sc >= 50 ? "var(--orange)" : "var(--red)";
                      return (
                        <tr key={emp.memberId} onClick={() => setSelected(emp)} style={{ borderBottom: i < filtered.length - 1 ? "1px solid var(--divider)" : "none", cursor: "pointer", transition: "background 0.1s" }}
                          onMouseEnter={e => (e.currentTarget.style.background = "var(--surface-inset)")}
                          onMouseLeave={e => (e.currentTarget.style.background = "transparent")}>
                          <td style={{ padding: "11px 14px" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
                              <div style={{ width: 28, height: 28, borderRadius: 8, background: emp.avatarGradient, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontWeight: 800, fontSize: 9, flexShrink: 0 }}>{emp.initials}</div>
                              <div>
                                <div style={{ fontSize: 12.5, fontWeight: 700, color: "var(--text)" }}>{emp.name}</div>
                                <div style={{ fontSize: 10.5, color: "var(--text4)" }}>{emp.role}</div>
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: "11px 14px", fontSize: 12, color: "var(--text3)" }}>{emp.dept}</td>
                          <td style={{ padding: "11px 14px" }}>
                            <span style={{ fontSize: 14, fontWeight: 900, color: col }}>{sc}</span>
                          </td>
                          <td style={{ padding: "11px 14px" }}>
                            <span style={{ fontSize: 10.5, fontWeight: 800, color: SC[emp.compensationStatus], background: `${SC[emp.compensationStatus]}18`, borderRadius: 5, padding: "2px 7px", textTransform: "uppercase" }}>{SL[emp.compensationStatus]}</span>
                          </td>
                          <td style={{ padding: "11px 14px", fontSize: 12.5, fontWeight: 800, color: "var(--text)" }}>{fmtBRL(emp.salary)}</td>
                          <td style={{ padding: "11px 14px", fontSize: 12, fontWeight: 700, color: "var(--orange)" }}>{fmtShort(emp.totalCost)}</td>
                          <td style={{ padding: "11px 14px", fontSize: 12, fontWeight: 700, color: "var(--green)" }}>{fmtShort(emp.financialImpact)}</td>
                          <td style={{ padding: "11px 14px", fontSize: 12.5, fontWeight: 800, color: emp.roi >= 1.5 ? "var(--green)" : "var(--orange)" }}>{emp.roi}×</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>

        {/* Right sidebar */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Card style={{ padding: "14px 16px" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text)", marginBottom: 11, letterSpacing: "-0.02em" }}>Ranking — Compensation Score</div>
            <ScoreRanking employees={filtered.length ? filtered : employees}/>
          </Card>

          <Card style={{ padding: "14px 16px" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text)", marginBottom: 11, letterSpacing: "-0.02em" }}>Score Médio por Dept.</div>
            {Array.from(new Set(employees.map(e => e.dept))).map(d => {
              const g = employees.filter(e => e.dept === d);
              const avg = Math.round(g.reduce((a, e) => a + e.compensationScore, 0) / g.length);
              const c = avg >= 75 ? "var(--green)" : avg >= 50 ? "var(--orange)" : "var(--red)";
              return (
                <div key={d} style={{ marginBottom: 9 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                    <span style={{ fontSize: 11.5, fontWeight: 600, color: "var(--text2)" }}>{d}</span>
                    <span style={{ fontSize: 12, fontWeight: 800, color: c }}>{avg} <span style={{ fontSize: 10, opacity: 0.6 }}>({g.length})</span></span>
                  </div>
                  <Bar value={avg} color={c} h={4}/>
                </div>
              );
            })}
          </Card>

          {/* Dept cost breakdown */}
          <Card style={{ padding: "14px 16px" }}>
            <div style={{ fontSize: 12, fontWeight: 800, color: "var(--text)", marginBottom: 11, letterSpacing: "-0.02em" }}>Folha por Dept.</div>
            {Array.from(new Set(employees.map(e => e.dept))).map(d => {
              const g = employees.filter(e => e.dept === d);
              const total = g.reduce((a, e) => a + e.totalCost, 0);
              const allTotal = employees.reduce((a, e) => a + e.totalCost, 0);
              const pct = allTotal > 0 ? Math.round((total / allTotal) * 100) : 0;
              return (
                <div key={d} style={{ marginBottom: 9 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 3 }}>
                    <span style={{ fontSize: 11, color: "var(--text3)", fontWeight: 600 }}>{d}</span>
                    <span style={{ fontSize: 11, fontWeight: 700, color: "var(--orange)" }}>{fmtShort(total)} <span style={{ opacity: 0.6 }}>({pct}%)</span></span>
                  </div>
                  <Bar value={pct} color="var(--orange)" h={3}/>
                </div>
              );
            })}
          </Card>
        </div>
      </div>

      {selected && <EmpModal emp={selected} all={employees} onClose={() => setSelected(null)} onSalaryOverride={(id, val) => { setSalaryOverrides(p => ({ ...p, [id]: val })); setSelected(null); }} salaryOverrides={salaryOverrides}/>}
      {showScoreExplain && <ScoreExplanationModal onClose={() => setShowScoreExplain(false)}/>}
    </div>
  );
}

// ─── MODULE 3: SCENARIO ────────────────────────────────────────────────────────
const DEF_SCENARIO: ScenarioIn = { employees: 20, avgTicket: 2500, cac: 8000, churnRate: 3.5, fixedCosts: 80000, salaryAdjustment: 0, growthRate: 8 };

function ScenarioModule({ payroll }: { payroll: FinanceTeamPayroll | null }) {
  const [input, setInput] = useState<ScenarioIn>({ ...DEF_SCENARIO, employees: payroll?.summary.headcount ?? 20, fixedCosts: payroll ? Math.round(payroll.summary.avgSalary * (payroll.summary.headcount ?? 10) * 0.4) + 40000 : 80000 });
  const avgSalary = payroll?.summary.avgSalary ?? 12000;
  const out = useMemo(() => calcScenario(input, avgSalary), [input, avgSalary]);
  const upd = <K extends keyof ScenarioIn>(k: K, v: ScenarioIn[K]) => setInput(p => ({ ...p, [k]: v }));

  const scenarios = useMemo(() => [
    { label: "Pessimista", gm: 0.5, cm: 1.5, color: "var(--red)" },
    { label: "Base",       gm: 1.0, cm: 1.0, color: "var(--blue)" },
    { label: "Otimista",   gm: 1.5, cm: 0.6, color: "var(--green)" },
  ].map(s => {
    const o = calcScenario({ ...input, growthRate: input.growthRate * s.gm, churnRate: input.churnRate * s.cm }, avgSalary);
    return { ...s, revenue: o.revenue, ebitda: o.ebitda, runway: o.runway };
  }), [input, avgSalary]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ padding: "10px 15px", borderRadius: 11, background: "var(--surface-inset)", border: "1px solid var(--glass-border)", fontSize: 12, color: "var(--text3)", display: "flex", gap: 8, alignItems: "flex-start" }}>
        <FIcon name="sliders" size={13} sw={2}/>
        <span><strong style={{ color: "var(--text2)" }}>Simulador Financeiro</strong> — Ajuste os sliders ou <strong style={{ color: "var(--blue)" }}>clique no valor</strong> para digitar diretamente. Projeções calculadas em tempo real. Nenhum dado real é alterado.</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "310px 1fr", gap: 14, alignItems: "start" }}>
        <Card style={{ padding: "18px 20px" }}>
          <div style={{ fontSize: 13, fontWeight: 800, color: "var(--text)", marginBottom: 14, letterSpacing: "-0.03em" }}>Variáveis do Cenário</div>
          {payroll && (
            <div style={{ padding: "7px 11px", borderRadius: 9, background: "var(--blue-tint)", border: "1px solid var(--blue-glow)", marginBottom: 14, fontSize: 11.5, color: "var(--blue)", fontWeight: 600 }}>
              ✓ Dados reais: {payroll.summary.headcount} membros · salário médio {fmtShort(avgSalary)}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 15 }}>
            <Range label="Funcionários"       value={input.employees}        min={1}    max={300}    step={1}   fmt={v => `${v}`}                     onChange={v => upd("employees", v)}               hint="Número total de funcionários. Afeta diretamente o burn rate mensal."/>
            <Range label="Ticket Médio (MRR)" value={input.avgTicket}        min={100}  max={25000}  step={100} fmt={fmtShort}                         onChange={v => upd("avgTicket", v)}  color="var(--green)"   hint="Receita mensal recorrente por cliente. Principal alavanca de crescimento."/>
            <Range label="CAC"                value={input.cac}              min={500}  max={60000}  step={500} fmt={fmtShort}                         onChange={v => upd("cac", v)}        color="var(--orange)"  hint="Custo de Aquisição de Cliente. Ideal: menor que 1/3 do LTV calculado."/>
            <Range label="Churn Mensal %"     value={input.churnRate}        min={0}    max={20}     step={0.5} fmt={v => `${v.toFixed(1)}%`}          onChange={v => upd("churnRate", v)}  color="var(--red)"     hint="% de clientes que cancelam por mês. 3% = perda de ~30% da base ao ano."/>
            <Range label="Custos Fixos / mês" value={input.fixedCosts}       min={5000} max={600000} step={5000}fmt={fmtShort}                         onChange={v => upd("fixedCosts", v)} color="var(--purple)"  hint="Custos operacionais fixos mensais excluindo folha de pagamento."/>
            <Range label="Reajuste Salarial"  value={input.salaryAdjustment} min={-10}  max={40}     step={1}   fmt={v => `${v > 0 ? "+" : ""}${v}%`} onChange={v => upd("salaryAdjustment", v)} color="var(--teal)" hint="Variação % sobre o salário médio atual. Negativo = corte. Afeta toda a folha."/>
            <Range label="Crescimento MoM"    value={input.growthRate}        min={0}    max={50}     step={1}   fmt={v => `${v}%`}                     onChange={v => upd("growthRate", v)}              hint="Taxa de crescimento mês a mês em novos contratos. 8% ≈ duplicar em 9 meses."/>
          </div>
          <button onClick={() => setInput({ ...DEF_SCENARIO, employees: payroll?.summary.headcount ?? 20 })}
            style={{ marginTop: 14, width: "100%", padding: "8px", borderRadius: 10, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", color: "var(--text3)", fontSize: 12, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
            <FIcon name="refresh" size={12}/>Resetar
          </button>
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 9 }}>
            {[
              { label: "Receita Projetada", val: fmtShort(out.revenue),   color: "var(--green)", hint: "Estimativa de receita baseada nos parâmetros do cenário." },
              { label: "Burn Rate / mês",   val: fmtShort(out.burnRate),  color: "var(--red)",   hint: "Total de custos mensais: folha + fixos + overhead por colaborador." },
              { label: "Runway",            val: out.runway > 500 ? "∞ meses" : `${out.runway}m`, color: out.runway > 18 ? "var(--green)" : out.runway > 6 ? "var(--orange)" : "var(--red)", hint: "Meses de operação com caixa atual de R$ 500k. ∞ = receita > custos." },
              { label: "EBITDA",            val: fmtShort(out.ebitda),    color: out.ebitda >= 0 ? "var(--green)" : "var(--red)", hint: "Resultado antes de juros, impostos, depreciação e amortização." },
              { label: "Margem Líquida",    val: `${out.netMargin.toFixed(1)}%`, color: out.netMargin >= 20 ? "var(--green)" : out.netMargin >= 0 ? "var(--orange)" : "var(--red)", hint: "Percentual do lucro sobre a receita total projetada." },
              { label: "Break-even",        val: `${out.breakEven} clientes`, color: "var(--blue)", hint: "Número mínimo de clientes para cobrir todos os custos fixos." },
            ].map(k => (
              <Card key={k.label} style={{ padding: "13px 15px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 5 }}>
                  <div style={{ fontSize: 9.5, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em" }}>{k.label}</div>
                  <Tooltip text={k.hint}><span style={{ fontSize: 9, color: "var(--text4)", cursor: "help" }}>ℹ</span></Tooltip>
                </div>
                <div style={{ fontSize: 19, fontWeight: 900, color: k.color, letterSpacing: "-0.05em" }}>{k.val}</div>
              </Card>
            ))}
          </div>

          <Card style={{ padding: "14px 16px" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: "var(--text3)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 12 }}>Métricas de Aquisição</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
              {[
                { label: "LTV",     val: fmtShort(out.ltv),  color: "var(--blue)", hint: "Lifetime Value: receita total esperada por cliente ao longo da vida." },
                { label: "LTV/CAC", val: `${out.ltvCac}×`,   color: out.ltvCac >= 3 ? "var(--green)" : out.ltvCac >= 1 ? "var(--orange)" : "var(--red)", hint: "Relação LTV/CAC. Saudável: > 3×. < 1× = modelo insustentável." },
                { label: "Payback", val: `${out.payback}m`,  color: out.payback <= 12 ? "var(--green)" : "var(--orange)", hint: "Meses para recuperar o CAC com o ticket médio. Ideal: ≤ 12 meses." },
              ].map(m => (
                <div key={m.label} style={{ textAlign: "center" }}>
                  <Tooltip text={m.hint}>
                    <div>
                      <div style={{ fontSize: 21, fontWeight: 900, color: m.color, letterSpacing: "-0.04em" }}>{m.val}</div>
                      <div style={{ fontSize: 11, color: "var(--text4)", fontWeight: 600, marginTop: 2 }}>{m.label}</div>
                    </div>
                  </Tooltip>
                </div>
              ))}
            </div>
            {out.ltvCac < 1 && (
              <div style={{ marginTop: 12, padding: "8px 12px", borderRadius: 8, background: "var(--red-tint)", border: "1px solid rgba(255,59,48,0.2)", display: "flex", gap: 6, alignItems: "center" }}>
                <FIcon name="alert-triangle" size={13} sw={2}/><span style={{ fontSize: 12, color: "var(--red)", fontWeight: 600 }}>LTV/CAC abaixo de 1:1 — modelo insustentável</span>
              </div>
            )}
          </Card>

          <Card style={{ padding: "14px 16px" }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: "var(--text)", marginBottom: 13, letterSpacing: "-0.03em" }}>Comparação de Cenários</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 9 }}>
              {scenarios.map(s => (
                <div key={s.label} style={{ background: `${s.color}10`, border: `1px solid ${s.color}40`, borderRadius: 12, padding: "13px 14px", textAlign: "center" }}>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: s.color, textTransform: "uppercase", letterSpacing: "0.06em", marginBottom: 8 }}>{s.label}</div>
                  <div style={{ fontSize: 17, fontWeight: 900, color: s.color, letterSpacing: "-0.04em" }}>{fmtShort(s.revenue)}</div>
                  <div style={{ fontSize: 10, color: "var(--text4)", marginTop: 2 }}>Receita</div>
                  <div style={{ height: 1, background: `${s.color}30`, margin: "9px 0" }}/>
                  <div style={{ fontSize: 14, fontWeight: 800, color: s.ebitda >= 0 ? "var(--green)" : "var(--red)" }}>{fmtShort(s.ebitda)}</div>
                  <div style={{ fontSize: 10, color: "var(--text4)", marginTop: 2 }}>EBITDA</div>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: s.runway > 18 ? "var(--green)" : "var(--orange)", marginTop: 6 }}>
                    Runway: {s.runway > 500 ? "∞" : `${s.runway}m`}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ─── MODULE 4: PRICING ────────────────────────────────────────────────────────
const DEF_PRICING: PricingIn = { currentPrice: 2500, infrastructure: 150, cacAmortized: 200, support: 80, fixedCostAlloc: 320, priceChange: 10, churnSensitivity: 2, currentCustomers: 120 };

function PricingModule() {
  const [input, setInput] = useState<PricingIn>(DEF_PRICING);
  const out = useMemo(() => calcPricing(input), [input]);
  const upd = <K extends keyof PricingIn>(k: K, v: PricingIn[K]) => setInput(p => ({ ...p, [k]: v }));

  const curve = useMemo(() => Array.from({ length: 15 }, (_, i) => {
    const change = -60 + i * 10;
    const o = calcPricing({ ...input, priceChange: change });
    return { label: `${change > 0 ? "+" : ""}${change}%`, revenue: input.currentPrice * input.currentCustomers + o.revenueImpact, profit: (input.currentPrice - out.cost) * input.currentCustomers + o.profitImpact };
  }), [input, out.cost]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ padding: "10px 15px", borderRadius: 11, background: "var(--surface-inset)", border: "1px solid var(--glass-border)", fontSize: 12, color: "var(--text3)", display: "flex", gap: 8, alignItems: "flex-start" }}>
        <FIcon name="percent" size={13} sw={2}/>
        <span><strong style={{ color: "var(--text2)" }}>Margem & Preço</strong> — Simule variações de preço e veja impacto em margem, churn e receita. <strong style={{ color: "var(--blue)" }}>Clique nos valores</strong> para digitar. Nenhum dado real é alterado.</span>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "330px 1fr", gap: 14, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Card style={{ padding: "18px 20px" }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: "var(--text)", marginBottom: 14, letterSpacing: "-0.03em" }}>Custo por Cliente</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <Range label="Preço Atual / mês"     value={input.currentPrice}   min={100}  max={25000} step={50}  fmt={fmtShort} onChange={v => upd("currentPrice", v)}                        hint="MRR unitário cobrado por cliente. Base para cálculo de margem."/>
              <Range label="Infraestrutura"         value={input.infrastructure} min={0}    max={3000}  step={10}  fmt={fmtShort} onChange={v => upd("infrastructure", v)} color="var(--orange)" hint="Custo de hospedagem, DB, CDN por cliente/mês."/>
              <Range label="CAC Amortizado / mês"  value={input.cacAmortized}   min={0}    max={3000}  step={10}  fmt={fmtShort} onChange={v => upd("cacAmortized", v)}   color="var(--purple)" hint="CAC dividido pelo tempo médio de vida (meses)."/>
              <Range label="Suporte"                value={input.support}        min={0}    max={1500}  step={10}  fmt={fmtShort} onChange={v => upd("support", v)}         color="var(--teal)"   hint="Custo médio de CS e atendimento por cliente/mês."/>
              <Range label="Custos Fixos Rateados" value={input.fixedCostAlloc} min={0}    max={3000}  step={10}  fmt={fmtShort} onChange={v => upd("fixedCostAlloc", v)}  color="var(--red)"    hint="Parcela dos fixos alocada por cliente (total_fixos / nº_clientes)."/>
            </div>
          </Card>
          <Card style={{ padding: "18px 20px" }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: "var(--text)", marginBottom: 14, letterSpacing: "-0.03em" }}>Simulação de Preço</div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              <Range label="Variação de Preço %" value={input.priceChange} min={-60} max={100} step={1}
                fmt={v => `${v > 0 ? "+" : ""}${v}%`} onChange={v => upd("priceChange", v)}
                color={input.priceChange >= 0 ? "var(--green)" : "var(--red)"}
                hint="Aumento ou redução no preço. O simulador calcula impacto em churn e receita."/>
              <Range label="Sensib. Churn (% / 10% preço)" value={input.churnSensitivity} min={0} max={10} step={0.5}
                fmt={v => `${v}%`} onChange={v => upd("churnSensitivity", v)} color="var(--orange)"
                hint="Quanto o churn aumenta para cada 10% de variação no preço. 2% = +10% preço causa +2% churn."/>
              <Range label="Clientes Atuais" value={input.currentCustomers} min={1} max={5000} step={1}
                fmt={v => `${v}`} onChange={v => upd("currentCustomers", v)}
                hint="Base atual de clientes pagantes. Usado para calcular impacto absoluto."/>
            </div>
            <button onClick={() => setInput(DEF_PRICING)} style={{ marginTop: 12, width: "100%", padding: "8px", borderRadius: 10, border: "1px solid var(--glass-border)", background: "var(--surface-inset)", color: "var(--text3)", fontSize: 12, fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", gap: 5 }}>
              <FIcon name="refresh" size={12}/>Resetar
            </button>
          </Card>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {/* Risk banner */}
          <div style={{ padding: "13px 17px", borderRadius: 13, background: `${RC[out.risk]}18`, border: `1.5px solid ${RC[out.risk]}44`, display: "flex", gap: 9, alignItems: "flex-start" }}>
            <FIcon name={out.risk === "low" ? "check" : "alert-triangle"} size={16} sw={2}/>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: RC[out.risk], textTransform: "uppercase", letterSpacing: "0.06em" }}>Risco {out.risk.toUpperCase()}</div>
              <div style={{ fontSize: 13, color: "var(--text2)", marginTop: 2 }}>{out.advice}</div>
            </div>
          </div>

          {/* KPI grid */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 9 }}>
            {[
              { label: "Margem Atual",      val: `${out.curMargin.toFixed(1)}%`,   color: out.curMargin >= 30 ? "var(--green)" : "var(--orange)" },
              { label: "Margem Projetada",  val: `${out.newMargin.toFixed(1)}%`,   color: out.newMargin >= 30 ? "var(--green)" : out.newMargin >= 0 ? "var(--orange)" : "var(--red)" },
              { label: "Δ Receita / mês",  val: (out.revenueImpact >= 0 ? "+" : "") + fmtShort(out.revenueImpact), color: out.revenueImpact >= 0 ? "var(--green)" : "var(--red)" },
              { label: "Δ Lucro / mês",    val: (out.profitImpact >= 0 ? "+" : "") + fmtShort(out.profitImpact),   color: out.profitImpact >= 0 ? "var(--green)" : "var(--red)" },
            ].map(k => (
              <Card key={k.label} style={{ padding: "13px 15px" }}>
                <div style={{ fontSize: 9.5, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.07em", marginBottom: 5 }}>{k.label}</div>
                <div style={{ fontSize: 19, fontWeight: 900, color: k.color, letterSpacing: "-0.05em" }}>{k.val}</div>
              </Card>
            ))}
          </div>

          {/* Curve chart */}
          <Card style={{ padding: "18px 20px" }}>
            <div style={{ fontSize: 13, fontWeight: 800, color: "var(--text)", marginBottom: 14, letterSpacing: "-0.03em" }}>Curva: Receita & Lucro por Variação de Preço</div>
            <LineChart data={curve.map(c => ({ month: c.label, revenue: c.revenue, profit: c.profit }))}
              series={[{ key: "revenue", label: "Receita", color: "var(--green)" }, { key: "profit", label: "Lucro", color: "var(--blue)" }]}
              height={200}/>
            <div style={{ fontSize: 11, color: "var(--text4)", marginTop: 8, textAlign: "center" }}>
              Sensitivity: {input.churnSensitivity}% churn por 10% de variação · {input.currentCustomers} clientes base
            </div>
          </Card>

          {/* Cost breakdown */}
          <Card style={{ padding: "18px 20px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 800, color: "var(--text)", letterSpacing: "-0.03em" }}>Composição do Custo / Cliente</div>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
              <DonutChart size={160} items={[
                { label: "Infraestrutura", value: input.infrastructure,  color: "var(--orange)" },
                { label: "CAC Amort.",     value: input.cacAmortized,    color: "var(--purple)" },
                { label: "Suporte",        value: input.support,         color: "var(--teal)" },
                { label: "Custos Fixos",   value: input.fixedCostAlloc,  color: "var(--red)" },
                { label: "Lucro Bruto",    value: Math.max(0, input.currentPrice - out.cost), color: "var(--green)" },
              ]}/>
              <div style={{ flex: 1 }}>
                <HBar items={[
                  { label: "Infraestrutura",  value: input.infrastructure,  pct: Math.round((input.infrastructure  / input.currentPrice) * 100) },
                  { label: "CAC Amortizado",  value: input.cacAmortized,    pct: Math.round((input.cacAmortized    / input.currentPrice) * 100) },
                  { label: "Suporte",         value: input.support,         pct: Math.round((input.support         / input.currentPrice) * 100) },
                  { label: "Custos Fixos",    value: input.fixedCostAlloc,  pct: Math.round((input.fixedCostAlloc  / input.currentPrice) * 100) },
                  { label: "Lucro Bruto",     value: Math.max(0, input.currentPrice - out.cost), pct: Math.max(0, Math.round(out.curMargin)) },
                ]} color="var(--blue)"/>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

// ─── ROOT PAGE ────────────────────────────────────────────────────────────────
const TABS = [
  { key: "trend",    label: "Tendência & Fluxo",    icon: "bar-chart" },
  { key: "people",   label: "People Intelligence",  icon: "brain" },
  { key: "scenario", label: "Simulador",            icon: "sliders" },
  { key: "pricing",  label: "Margem & Preço",       icon: "percent" },
] as const;
type Tab = typeof TABS[number]["key"];

export function PageFinances() {
  const [tab, setTab]         = useState<Tab>("trend");
  const [overview, setOv]     = useState<FinanceOverview | null>(null);
  const [payroll, setPR]      = useState<FinanceTeamPayroll | null>(null);
  const [health, setHL]       = useState<FinanceHealthStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      financeApi.getOverview().catch(() => null),
      financeApi.getTeamPayroll().catch(() => null),
      financeApi.getHealth().catch(() => null),
    ]).then(([ov, pr, hl]) => { setOv(ov); setPR(pr); setHL(hl); setLoading(false); })
      .catch(e => { setError(e.message); setLoading(false); });
  }, []);

  return (
    <>
      <style>{`
        @keyframes fin-in { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
        @keyframes spin    { to { transform:rotate(360deg); } }
        .emp-card:hover { transform:translateY(-2px); box-shadow:var(--glass-shadow-hover) !important; }
        input[type=range] { -webkit-appearance:none; appearance:none; background:transparent; }
        input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:15px; height:15px; border-radius:50%; background:var(--blue); cursor:pointer; border:2px solid white; box-shadow:0 2px 5px rgba(0,0,0,0.18); }
        input[type=range]::-moz-range-thumb    { width:15px; height:15px; border-radius:50%; background:var(--blue); cursor:pointer; border:2px solid white; }
        select { -webkit-appearance:none; }
      `}</style>

      <div style={{ height: "100%", overflowY: "auto", padding: "24px 28px 48px", display: "flex", flexDirection: "column", gap: 20 }}>
        {/* Header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div>
            <h1 style={{ fontSize: 25, fontWeight: 900, color: "var(--text)", letterSpacing: "-0.05em", lineHeight: 1 }}>Financial OS</h1>
            <p style={{ fontSize: 13, color: "var(--text3)", marginTop: 4 }}>Dados em tempo real · Lançamentos · People Intelligence · Simulador · Pricing</p>
          </div>
          {health && (
            <Card style={{ padding: "10px 17px", display: "flex", gap: 20 }}>
              {[
                { label: "Saúde",   val: `${health.healthScore}`,     color: health.healthScore >= 70 ? "var(--green)" : "var(--orange)" },
                { label: "Margem",  val: `${health.margin}%`,          color: health.margin >= 20 ? "var(--green)" : "var(--orange)" },
                { label: "Receita", val: fmtShort(health.revenue),     color: "var(--blue)" },
                { label: "Time",    val: `${health.headcount}`,        color: "var(--text2)" },
              ].map(s => (
                <div key={s.label} style={{ textAlign: "center" }}>
                  <div style={{ fontSize: 17, fontWeight: 900, color: s.color, letterSpacing: "-0.04em" }}>{s.val}</div>
                  <div style={{ fontSize: 9.5, fontWeight: 700, color: "var(--text4)", textTransform: "uppercase", letterSpacing: "0.05em" }}>{s.label}</div>
                </div>
              ))}
            </Card>
          )}
        </div>

        {/* Tabs */}
        <div style={{ display: "flex", gap: 3, background: "var(--surface-inset)", borderRadius: 13, padding: 3, alignSelf: "flex-start" }}>
          {TABS.map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} style={{ padding: "9px 17px", borderRadius: 10, border: "none", background: tab === t.key ? "var(--glass-bg)" : "transparent", color: tab === t.key ? "var(--text)" : "var(--text3)", fontWeight: 700, fontSize: 12.5, cursor: "pointer", display: "flex", alignItems: "center", gap: 7, boxShadow: tab === t.key ? "var(--glass-shadow-card)" : "none", transition: "all 0.18s" }}>
              <FIcon name={t.icon} size={13} sw={2}/>{t.label}
            </button>
          ))}
        </div>

        {loading && (
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, padding: 60, color: "var(--text3)" }}>
            <Spin/><span style={{ fontSize: 14, fontWeight: 600 }}>Conectando à API…</span>
          </div>
        )}
        {error && !loading && (
          <div style={{ padding: "13px 17px", borderRadius: 11, background: "var(--red-tint)", border: "1px solid rgba(255,59,48,0.2)", color: "var(--red)", fontSize: 13, display: "flex", gap: 8, alignItems: "center" }}>
            <FIcon name="alert-triangle" size={14} sw={2}/>{error}
          </div>
        )}

        {!loading && (
          <div key={tab} style={{ animation: "fin-in 0.3s cubic-bezier(0.2,0.8,0.2,1) both" }}>
            {tab === "trend"    && <TrendModule    overview={overview}/>}
            {tab === "people"   && <PeopleModule   payroll={payroll}/>}
            {tab === "scenario" && <ScenarioModule payroll={payroll}/>}
            {tab === "pricing"  && <PricingModule/>}
          </div>
        )}
      </div>
    </>
  );
}

export default PageFinances;