import { useState } from "react";
import { CalendarDots, UsersThree, Funnel } from "@phosphor-icons/react";
import { Button, IconeMais, IconeAtualizar } from "./ui/Button";

// glifos miúdos do cabeçalho
function Icon({ nome }: { nome: "calendario" | "pessoas" | "filtro" }) {
  const props = { size: 13, weight: "regular" as const, color: "var(--p-suave, #6e6e73)" };
  if (nome === "calendario") return <CalendarDots {...props} />;
  if (nome === "pessoas") return <UsersThree {...props} />;
  if (nome === "filtro") return <Funnel {...props} />;
  return <Funnel {...props} />;
}

/**
 * Painel (Visão geral) — desenhado em cima do mockup aprovado.
 *
 * A estrutura é a do mockup: cabeçalho com período e filtros, quatro cartões de
 * número com faísca, o gráfico de tarefas concluídas com o resumo da semana ao
 * lado, a linha de projetos/prazos/equipe e, embaixo, as tarefas recentes com a
 * carga da equipe.
 *
 * Os números são de demonstração enquanto a tela não é ligada na API.
 */

// tipo que o App usa para montar a lista de tarefas do painel
export type PainelTarefa = {
  id: string;
  titulo: string;
  projeto?: string;
  responsavel?: string;
  iniciais?: string;
  prazo?: string;
  status: string;
};

const T = {
  texto: "var(--p-texto, #1d1d1f)",
  suave: "var(--p-suave, #6e6e73)",
  fraco: "var(--p-fraco, #9a9aa0)",
  linha: "var(--p-linha, #ececef)",
  verde: "var(--p-verde, #0f7a4f)",
  verdeClaro: "var(--p-verde-claro, #e8f3ee)",
  fundo: "var(--p-painel, #fbfbfc)",
};

const cartao: React.CSSProperties = {
  background: "var(--p-painel, #fff)",
  border: `1px solid ${T.linha}`,
  borderRadius: 12,
  padding: "18px 18px",
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
};

const rotulo: React.CSSProperties = {
  fontSize: 15,
  fontWeight: 600,
  color: T.texto,
  letterSpacing: "-0.01em",
};


// As quatro faíscas foram desenhadas à mão com a forma do mockup: pequenas
// oscilações, sem eixo nem marcador, só o traço.
const FAISCAS = {
  abertas: "M2 22 C6 20 7 13 11 13 C15 13 15 18 19 18 C23 18 24 11 28 11 C32 11 32 17 36 17 C40 17 41 9 45 9 C49 9 49 15 53 15 C57 15 58 7 62 7 C66 7 67 11 71 10 C76 9 81 4 90 3",
  concluidas: "M2 18 C8 16 10 11 16 12 C22 13 24 18 30 17 C36 16 38 10 44 11 C50 12 52 17 58 16 C64 15 68 9 74 10 C80 11 84 8 90 7",
  projetos: "M2 21 L26 21 L26 15 L50 15 L50 9 L74 9 L74 4 L90 4",
  horas: "M2 15 C5 15 6 5 10 5 C14 5 14 21 18 21 C22 21 23 6 27 6 C31 6 31 20 35 20 C39 20 40 7 44 7 C48 7 48 19 52 19 C56 19 57 5 61 5 C65 5 66 13 71 13 C76 13 79 8 88 8",
} as const;

function Faisca({ forma, cor = "var(--p-faisca, #8f8f95)" }: { forma: keyof typeof FAISCAS; cor?: string }) {
  return (
    <svg width="64" height="27" viewBox="0 0 92 26" preserveAspectRatio="none" fill="none" style={{ flex: "0 0 auto", position: "relative", top: 13 }}>
      <path d={FAISCAS[forma]} stroke={cor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function CartaoNumero({ titulo, valor, forma }: { titulo: string; valor: string; forma: keyof typeof FAISCAS }) {
  return (
    <div style={{ ...cartao, padding: "0 18px 0 23px", height: 79, flexDirection: "row", alignItems: "center", gap: 12 }}>
      <div style={{ minWidth: 0, flex: 1, position: "relative", top: -2 }}>
        <div style={{
          width: "fit-content", fontSize: 18.6, fontWeight: 500, color: T.texto, letterSpacing: "-0.005em",
          borderBottom: "1px dotted var(--p-pontilhado, #cfcfd4)", paddingBottom: 0, whiteSpace: "nowrap",
        }}>{titulo}</div>
        <div style={{ fontSize: 17, fontWeight: 500, color: T.texto, marginTop: 4 }}>{valor}</div>
      </div>
      <Faisca forma={forma} />
    </div>
  );
}

function Etiqueta({ children, icone, contorno, seta }: {
  children: React.ReactNode; icone?: React.ReactNode; contorno?: boolean; seta?: boolean;
}) {
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 7, height: 34, padding: "0 12px",
      borderRadius: 9, fontSize: 13, color: T.texto,
      background: contorno ? "var(--p-btn, #fff)" : "var(--p-inset, #f4f4f5)",
      border: contorno ? `1px solid ${T.linha}` : "none",
      boxShadow: contorno ? "0 1px 2px rgba(0,0,0,0.05), inset 0 1px 0 rgba(255,255,255,0.9)" : "none",
    }}>
      {icone}{children}
      {seta && (
        <svg width="10" height="10" viewBox="0 0 10 10" fill="none" style={{ marginLeft: 1 }}>
          <path d="M2.2 4l2.8 2.8L7.8 4" stroke="var(--p-seta, #8b8b90)" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </span>
  );
}

const dias = ["seg", "ter", "qua", "qui", "sex", "sáb", "dom"];
const estaSemana = [5, 8, 7, 11, 9, 6, 16];
const semanaPassada = [4, 6, 6, 8, 7, 5, 11];

function Grafico() {
  const larg = 825, alt = 187, max = 20;
  const px = (i: number) => 46 + (i / (dias.length - 1)) * (larg - 60);
  const py = (v: number) => alt - 8 - (v / max) * (alt - 26);
  // curva suave (Catmull-Rom -> Bézier): o mockup não tem quinas
  const linha = (serie: number[]) => {
    const pts = serie.map((v, i) => [px(i), py(v)] as [number, number]);
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C${c1x} ${c1y} ${c2x} ${c2y} ${p2[0]} ${p2[1]}`;
    }
    return d;
  };
  return (
    <svg width="100%" height={alt + 26} viewBox={`0 0 ${larg} ${alt + 26}`} preserveAspectRatio="none" style={{ marginTop: 6 }}>
      {[0, 5, 10, 15, 20].map(v => (
        <g key={v}>
          <line x1="46" y1={py(v)} x2={larg - 12} y2={py(v)} stroke={T.linha} strokeDasharray={v === 0 ? "0" : "3.5 3.5"} />
          <text x="37" y={py(v) + 3} fontSize="10.5" fill={T.fraco} textAnchor="end">{v}</text>
        </g>
      ))}
      <path d={linha(semanaPassada)} fill="none" stroke="var(--p-passada, #c4c4c9)" strokeWidth="1.6" strokeDasharray="4 4" />
      <path d={linha(estaSemana)} fill="none" stroke={T.verde} strokeWidth="2" />
      {estaSemana.map((v, i) => <circle key={i} cx={px(i)} cy={py(v)} r="2.6" fill="var(--p-ponto, #fff)" stroke={T.verde} strokeWidth="1.6" />)}
      {dias.map((d, i) => <text key={d} x={px(i)} y={alt + 11} fontSize="10.5" fill={T.fraco} textAnchor="middle">{d}</text>)}
    </svg>
  );
}

function Barra({ pct, mt = 6, cor, altura = 6 }: { pct: number; mt?: number; cor?: string; altura?: number }) {
  return (
    <div style={{ height: altura, borderRadius: 999, background: "var(--p-trilho, #eceef0)", overflow: "hidden", marginTop: mt }}>
      <div style={{ width: `${pct}%`, height: "100%", background: cor ?? T.verde, borderRadius: 999 }} />
    </div>
  );
}

const projetos = [
  { nome: "Redesign do app", pct: 82, feitas: 24, total: 29 },
  { nome: "API em Rust", pct: 46, feitas: 11, total: 24 },
  { nome: "Onboarding", pct: 91, feitas: 20, total: 22 },
  { nome: "Financeiro 2.0", pct: 34, feitas: 7, total: 21 },
];

const prazos = [
  { dia: "28", mes: "DEZ", titulo: "Entrega do redesign", dono: "Redesign do app · Ana Ribeiro" },
  { dia: "30", mes: "DEZ", titulo: "Revisão de arquitetura", dono: "API em Rust · Diego Prado" },
  { dia: "02", mes: "JAN", titulo: "Fechamento financeiro", dono: "Financeiro 2.0 · Carla Nunes" },
  { dia: "05", mes: "JAN", titulo: "Kickoff do trimestre", dono: "OKR · Rafael Lima" },
];

const equipe = [
  { ini: "AR", nome: "Ana Ribeiro", papel: "Design", estado: "online" },
  { ini: "BS", nome: "Bruno Salles", papel: "Engenharia", estado: "online" },
  { ini: "CN", nome: "Carla Nunes", papel: "Financeiro", estado: "ausente" },
  { ini: "DP", nome: "Diego Prado", papel: "Engenharia", estado: "online" },
  { ini: "MA", nome: "Marina Alves", papel: "Produto", estado: "online" },
];

const recentes = [
  { feito: false, titulo: "Revisar tokens do ui-kit", projeto: "Redesign do app", ini: "AR", dono: "Ana Ribeiro", prazo: "28 dez", status: "Em andamento" },
  { feito: false, titulo: "Migrar auth para Rust", projeto: "API em Rust", ini: "DP", dono: "Diego Prado", prazo: "30 dez", status: "Em andamento" },
  { feito: false, titulo: "Fechar folha de dezembro", projeto: "Financeiro 2.0", ini: "CN", dono: "Carla Nunes", prazo: "29 dez", status: "Atrasada" },
  { feito: true, titulo: "Escrever ADR do monorepo", projeto: "API em Rust", ini: "RL", dono: "Rafael Lima", prazo: "27 dez", status: "Concluída" },
  { feito: false, titulo: "Testar i18n em espanhol", projeto: "Redesign do app", ini: "MA", dono: "Marina Alves", prazo: "02 jan", status: "A fazer" },
];

const carga = [
  { nome: "Ana Ribeiro", pct: 88, tarefas: 9 },
  { nome: "Diego Prado", pct: 72, tarefas: 7 },
  { nome: "Marina Alves", pct: 54, tarefas: 5 },
  { nome: "Bruno Salles", pct: 31, tarefas: 3, cor: "#a1a0a8" },
];

const resumo = [
  ["Tarefas criadas", "74"], ["Concluídas", "62"], ["Reabertas", "3"],
  ["Atrasadas", "9"], ["Horas registradas", "1.284 h"], ["Reuniões", "6"], ["Em aberto", "148"],
];

export function Painel(_props: Record<string, unknown>) {
  const [periodo] = useState("Dez 21–27, 2026");
  return (
    <div style={{ margin: "0", padding: "0 0 12px 0", display: "flex", flexDirection: "column", gap: 13 }}>
      {/* cabeçalho: no mockup ele é separado do resto por uma linha de ponta a ponta */}
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12,
        margin: "0 -19px 0 -5px", padding: "4px 22px 16px 22px", borderBottom: `1px solid ${T.linha}`,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ flex: "0 0 auto", marginRight: 2 }}>
            <rect x="1" y="1" width="5.6" height="5.6" rx="1.4" stroke={T.fraco} strokeWidth="1.2" />
            <rect x="9.4" y="1" width="5.6" height="5.6" rx="1.4" stroke={T.fraco} strokeWidth="1.2" />
            <rect x="1" y="9.4" width="5.6" height="5.6" rx="1.4" stroke={T.fraco} strokeWidth="1.2" />
            <rect x="9.4" y="9.4" width="5.6" height="5.6" rx="1.4" stroke={T.fraco} strokeWidth="1.2" />
          </svg>
          <span style={{ fontSize: 17, fontWeight: 600, color: T.texto, letterSpacing: "-0.01em" }}>Visão geral</span>
          <span style={{ fontSize: 12.5, color: T.fraco }}>Atualizado hoje às 07:55 · dados de demonstração</span>
        </div>
        <span style={{ color: T.fraco, fontSize: 16, letterSpacing: 2 }}>···</span>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, paddingLeft: 18, paddingRight: 0 }}>
        <Etiqueta icone={<Icon nome="calendario" />} seta>{periodo}</Etiqueta>
        <Etiqueta icone={<Icon nome="pessoas" />} seta>Toda a empresa</Etiqueta>
        <Etiqueta icone={<Icon nome="filtro" />}>Filtros</Etiqueta>
        <div style={{ flex: 1 }} />
        <Button variante="secundario" icone={<IconeAtualizar cor="var(--p-suave, #6e6e73)" />}>Atualizar</Button>
        <Button variante="primario" icone={<IconeMais />}>Nova tarefa</Button>
      </div>

      {/* quatro números */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 12 }}>
        <CartaoNumero titulo="Tarefas abertas" valor="148" forma="abertas" />
        <CartaoNumero titulo="Concluídas na semana" valor="62" forma="concluidas" />
        <CartaoNumero titulo="Projetos ativos" valor="12" forma="projetos" />
        <CartaoNumero titulo="Horas registradas" valor="1.284 h" forma="horas" />
      </div>

      {/* gráfico + resumo */}
      <div style={{ display: "grid", gridTemplateColumns: "2.05fr 1fr", gap: 12, minHeight: 312 }}>
        <div style={cartao}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
            <div>
              <div style={{ ...rotulo, fontSize: 16.6 }}>Tarefas concluídas ao longo do tempo</div>
              <div style={{ fontSize: 30, fontWeight: 600, color: T.texto, marginTop: 8, letterSpacing: "-0.02em" }}>62</div>
              <div style={{ fontSize: 11.5, color: T.fraco }}>esta semana · média de 8,9 por dia</div>
            </div>
            <span style={{ fontSize: 12, color: T.verde }}>Ver relatório</span>
          </div>
          <Grafico />
          <div style={{ display: "flex", gap: 16, marginTop: 0, fontSize: 11.5, color: T.suave, justifyContent: "center" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <i style={{ width: 8, height: 8, borderRadius: 999, background: T.verde }} /> Esta semana
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <i style={{ width: 8, height: 8, borderRadius: 999, background: "var(--p-passada, #c4c4c9)" }} /> Semana passada
            </span>
          </div>
        </div>

        <div style={{ ...cartao, paddingTop: 15 }}>
          <div style={{ ...rotulo, fontSize: 14 }}>Resumo da semana</div>
          <div style={{ marginTop: 14, display: "flex", flexDirection: "column" }}>
            {resumo.map(([k, v], i) => (
              <div key={k} style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                height: 34, padding: "0 8px", margin: "0 -8px 1px", borderRadius: 6, fontSize: 12.5,
                background: i % 2 === 0 ? "var(--p-inset, #f6f6f7)" : "transparent",
              }}>
                <span style={{ color: i === resumo.length - 1 ? T.texto : T.suave, fontWeight: i === resumo.length - 1 ? 600 : 400 }}>{k}</span>
                <span style={{ color: T.texto, fontWeight: i === resumo.length - 1 ? 600 : 500 }}>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* projetos + prazos + equipe */}
      <div style={{ display: "grid", gridTemplateColumns: "1.02fr 1fr 1fr", gap: 13, minHeight: 326 }}>
        <div style={cartao}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={rotulo}>Tarefas por projeto</span>
            <span style={{ fontSize: 12, color: T.verde }}>Ver todos</span>
          </div>
          <div style={{ marginTop: 15, display: "flex", flexDirection: "column", gap: 26 }}>
            {projetos.map(p => (
              <div key={p.nome}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, color: T.texto }}>
                  <span>{p.nome}</span><span style={{ color: T.suave }}>{p.pct}%</span>
                </div>
                <Barra pct={p.pct} />
                <div style={{ fontSize: 11, color: T.fraco, marginTop: 3 }}>{p.feitas} de {p.total} tarefas</div>
              </div>
            ))}
          </div>
        </div>

        <div style={cartao}>
          <div style={rotulo}>Próximos prazos</div>
          <div style={{ marginTop: 15, display: "flex", flexDirection: "column", gap: 10 }}>
            {prazos.map(p => (
              <div key={p.titulo} style={{ display: "flex", gap: 10 }}>
                <div style={{ width: 30, textAlign: "center", flex: "0 0 auto" }}>
                  <div style={{ fontSize: 8.5, color: T.fraco, letterSpacing: "0.06em" }}>{p.mes}</div>
                  <div style={{ fontSize: 15, fontWeight: 600, color: T.texto, lineHeight: 1.1 }}>{p.dia}</div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, color: T.texto }}>{p.titulo}</div>
                  <div style={{ fontSize: 10.5, color: T.fraco }}>{p.dono}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={cartao}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={rotulo}>Equipe</span>
            <span style={{ fontSize: 12, color: T.fraco }}>5 de 8 online</span>
          </div>
          <div style={{ marginTop: 15, display: "flex", flexDirection: "column", gap: 21 }}>
            {equipe.map(p => (
              <div key={p.nome} style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <div style={{
                  width: 26, height: 26, borderRadius: 999, background: "var(--p-avatar, #f0f0f2)", color: T.suave,
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 600, flex: "0 0 auto",
                }}>{p.ini}</div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 12, color: T.texto }}>{p.nome}</div>
                  <div style={{ fontSize: 10.5, color: T.fraco }}>{p.papel}</div>
                </div>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 10.5, color: T.suave }}>
                  <i style={{ width: 5, height: 5, borderRadius: 999, background: p.estado === "online" ? T.verde : "var(--p-passada, #c4c4c9)" }} />
                  {p.estado}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* recentes + carga */}
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 13, alignItems: "start" }}>
        <div style={{ ...cartao, paddingTop: 10, paddingBottom: 27 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span style={{ ...rotulo, fontSize: 14 }}>Tarefas recentes</span>
            <span style={{ fontSize: 12, color: T.verde }}>Ver todas</span>
          </div>
          <div style={{ marginTop: 16 }}>
            <div style={{ display: "grid", gridTemplateColumns: "1.95fr 1.14fr 1.18fr 0.52fr 1.18fr 18px", gap: 8, fontSize: 13, color: "var(--p-cabecalho-texto, #4a4a52)", fontWeight: 450, padding: "8px 14px 11px", margin: "0 -18px 0", borderBottom: "1px solid var(--p-linha, #ececef)", borderRadius: 0, background: "var(--p-inset, #f7f7f7)" }}>
              <span>Tarefa</span><span>Projeto</span><span>Responsável</span><span>Prazo</span><span>Status</span><span />
            </div>
            {recentes.map((t, i) => (
              <div key={t.titulo} style={{
                display: "grid", gridTemplateColumns: "1.95fr 1.14fr 1.18fr 0.52fr 1.18fr 18px", gap: 8,
                alignItems: "center", fontSize: 13.4, marginLeft: -3,
                padding: "10px 0", borderTop: i === 0 ? "none" : `1px solid ${T.linha}`,
                color: t.feito ? T.fraco : T.texto,
              }}>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, textDecoration: t.feito ? "line-through" : "none" }}>
                  <i style={{
                    width: 15, height: 15, borderRadius: 4.5, flex: "0 0 auto",
                    border: `1px solid ${t.feito ? T.verde : "var(--p-check-borda, #d6d6da)"}`,
                    background: t.feito ? T.verde : "transparent",
                    display: "flex", alignItems: "center", justifyContent: "center",
                  }}>
                    {t.feito && (
                      <svg width="9" height="9" viewBox="0 0 10 10" fill="none">
                        <path d="M1.6 5.2 3.9 7.5 8.4 2.6" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </i>
                  {t.titulo}
                </span>
                <span style={{ justifySelf: "start", color: "var(--p-chip-texto, #4b4b53)", fontSize: 11.5, padding: "2px 7px", borderRadius: 6, border: "1px solid var(--p-chip-borda, #e2e2e6)", background: "var(--p-chip-fundo, #f7f7f7)" }}>{t.projeto}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--p-dono-texto, #3a3a41)", fontSize: 12.5 }}>
                  <i style={{ width: 22, height: 22, borderRadius: 999, background: "var(--p-avatar, #f4f4f5)", color: "var(--p-avatar-texto, #55555b)", fontSize: 10, fontStyle: "normal", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600 }}>{t.ini}</i>
                  {t.dono}
                </span>
                <span style={{ color: T.suave, fontSize: 12.5 }}>{t.prazo}</span>
                <span style={{
                  display: "inline-flex", alignItems: "center", gap: 5,
                  fontSize: 13, fontWeight: 500, padding: "3px 9px", borderRadius: 999, justifySelf: "start",
                  background: "var(--p-pill, #f2f2f4)", color: "var(--p-pill-texto, #3f3f46)",
                }}>
                  <i style={{
                    width: 7, height: 7, borderRadius: 999,
                    background: t.status === "Concluída" ? T.verde : t.status === "Atrasada" ? "#a8524a" : "#9a9a9f",
                  }} />
                  {t.status}
                </span>
                <span style={{ color: T.fraco, textAlign: "right" }}>···</span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ ...cartao, paddingTop: 18, paddingBottom: 27 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
            <span style={rotulo}>Carga da equipe</span>
            <span style={{ fontSize: 11, color: T.fraco }}>esta semana</span>
          </div>
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 16 }}>
            {carga.map(c => (
              <div key={c.nome}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "var(--p-carga-nome, #141418)", fontWeight: 500 }}>
                  <span>{c.nome}</span><span style={{ color: T.suave }}>{c.pct}%</span>
                </div>
                <Barra pct={c.pct} mt={9} cor={c.cor} />
                <div style={{ fontSize: 12, color: "var(--p-carga-sub, #6e6e75)", marginTop: 8 }}>{c.tarefas} tarefas</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
