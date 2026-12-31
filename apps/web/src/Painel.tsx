import { Button, CabecalhoFaixa, CartaoNumero, IconButton, cartaoPainel, grade } from "@monitorboard/ui-kit";
import { useState } from "react";
import { CalendarDays, Users, Filter } from "lucide-react";
import { CardTitulo, ListaComBarra, TabelaGrade } from "@monitorboard/ui-kit";
import { IconeMais, IconeAtualizar } from "./ui/icones";
import { texto } from "@monitorboard/i18n";
import { formatarComFormato, formatarIntervalo } from "./lib/format";
import { ConteudoDaTela } from "./components/conteudo-da-tela";
import { mocksAtivos } from "./mocks";

// glifos miúdos do cabeçalho
function Icon({ nome }: { nome: "calendario" | "pessoas" | "filtro" }) {
  // Os mesmos três ícones, agora do lucide — que já é a fonte do resto do app.
  // O phosphor vinha só por causa deles (e custava 10 kB no chunk principal).
  const props = { size: 13, color: "var(--p-suave, #6e6e73)", "aria-hidden": true };
  if (nome === "calendario") return <CalendarDays {...props} />;
  if (nome === "pessoas") return <Users {...props} />;
  return <Filter {...props} />;
}

/**
 * Painel (Visão geral) — desenhado em cima do mockup aprovado.
 *
 * A estrutura é a do mockup: cabeçalho com período e filtros, quatro cartões de
 * número com faísca, o gráfico de tarefas concluídas com o resumo da semana ao
 * lado, a linha de projetos/prazos/equipe e, embaixo, as tarefas recentes com a
 * carga da equipe.
 *
 * O que a API entrega chega por prop e é o que a tela mostra. O que ela ainda
 * não entrega — horas da semana, série do gráfico, carga por pessoa, prazos e a
 * lista de projetos com progresso — continua com o número do desenho e está
 * marcado com TODO: número de exemplo só fica onde ainda não há dado, nunca no
 * lugar de um dado que existe.
 */

// tipo que o App usa para montar a lista de tarefas do painel
/** Concluídas por dia nas duas últimas semanas, da mais antiga para a mais nova (#1034). */
export type PainelSerie = { atual: number[]; anterior: number[] };

/** Progresso de um projeto, do `GET /projects` (#1034). */
export type PainelProjeto = { nome: string; pct: number; feitas: number; total: number };

/** Um prazo da lista do painel, tirado das tarefas com `dueDate` (#1034). */
export type PainelPrazo = { dia: string; mes: string; titulo: string; dono: string };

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

const rotulo: React.CSSProperties = {
  fontSize: 15,
  fontWeight: 600,
  color: T.texto,
  letterSpacing: "-0.01em",
};


// As quatro faíscas foram desenhadas à mão com a forma do mockup: pequenas
// oscilações, sem eixo nem marcador, só o traço.
function Etiqueta({ children, icone, contorno, seta }: {
  children: React.ReactNode; icone?: React.ReactNode; contorno?: boolean; seta?: boolean;
}) {
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 7, height: 32, padding: "0 14px",
      borderRadius: 999, fontSize: 14, color: T.texto,
      background: contorno ? "var(--p-btn, #fff)" : "var(--p-inset, #f1f1f1)",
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

// 2024-01-01 foi segunda: a semana do gráfico sai do Intl, no idioma ativo.
const dias = Array.from({ length: 7 }, (_, i) =>
  formatarComFormato(new Date(2024, 0, 1 + i), { weekday: "short" }),
);
const estaSemana = [5, 8, 7, 11, 9, 6, 16];
const semanaPassada = [4, 6, 6, 8, 7, 5, 11];

function Grafico({ serie }: { serie?: PainelSerie }) {
  const atual = serie?.atual ?? estaSemana;
  const anterior = serie?.anterior ?? semanaPassada;
  const larg = 825, alt = 187, max = Math.max(20, ...atual, ...anterior);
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
          <line x1="46" y1={py(v)} x2={larg - 12} y2={py(v)} stroke={T.texto} opacity={v === 0 ? 0.22 : 0.22} strokeDasharray={v === 0 ? "0" : "2 4"} />
          <text x="37" y={py(v) + 3} fontSize="10.5" fill={T.fraco} textAnchor="end">{v}</text>
        </g>
      ))}
      <path d={linha(anterior)} fill="none" stroke="var(--p-passada, #a1a1aa)" strokeWidth="1.8" strokeDasharray="4 3" strokeLinecap="round" />
      <path d={linha(atual)} fill="none" stroke={T.verde} strokeWidth="2.2" strokeLinecap="round" />
      {atual.map((v, i) => <circle key={i} cx={px(i)} cy={py(v)} r="2.6" fill="var(--p-ponto, #fff)" stroke={T.verde} strokeWidth="1.6" />)}
      {dias.map((d, i) => <text key={d} x={px(i)} y={alt + 11} fontSize="10.5" fill={T.fraco} textAnchor="middle">{d}</text>)}
    </svg>
  );
}


// TODO(#169): a lista de projetos com progresso não vem da API (o App manda só a
// contagem de projetos abertos, que já alimenta o cartão de número).
const projetos = [
  { nome: "Redesign do app", pct: 82, feitas: 24, total: 29 },
  { nome: "API em Rust", pct: 46, feitas: 11, total: 24 },
  { nome: "Onboarding", pct: 91, feitas: 20, total: 22 },
  { nome: "Financeiro 2.0", pct: 34, feitas: 7, total: 21 },
];

// TODO(#169): prazos e donos não vêm da API.
const prazos = [
  { dia: "28", mes: "DEZ", titulo: "Entrega do redesign", dono: "Redesign do app · Ana Ribeiro" },
  { dia: "30", mes: "DEZ", titulo: "Revisão de arquitetura", dono: "API em Rust · Diego Prado" },
  { dia: "02", mes: "JAN", titulo: "Fechamento financeiro", dono: "Financeiro 2.0 · Carla Nunes" },
  { dia: "05", mes: "JAN", titulo: "Kickoff do trimestre", dono: "OKR · Rafael Lima" },
];

// TODO(#169): pessoas, papel e presença não vêm da API para esta tela.
const equipe = [
  { ini: "AR", nome: "Ana Ribeiro", papel: "Design", estado: "online" },
  { ini: "BS", nome: "Bruno Salles", papel: "Engenharia", estado: "online" },
  { ini: "CN", nome: "Carla Nunes", papel: "Financeiro", estado: "ausente" },
  { ini: "DP", nome: "Diego Prado", papel: "Engenharia", estado: "online" },
  { ini: "MA", nome: "Marina Alves", papel: "Produto", estado: "online" },
];

// Os quatro status que os dados de demonstração usam, pelo dicionário.
const rotuloStatus = (status: string): string => {
  if (status === "Concluída") return texto("painel.status.concluida");
  if (status === "Atrasada") return texto("painel.status.atrasada");
  if (status === "A fazer") return texto("painel.status.aFazer");
  return texto("painel.status.emAndamento");
};

// O prazo é data ISO, não "28 dez": a string pronta ficava em português com o
// app em inglês. Quem formata é o format.ts, no idioma ativo.
const recentes = [
  { feito: false, titulo: "Revisar tokens do ui-kit", projeto: "Redesign do app", ini: "AR", dono: "Ana Ribeiro", prazo: "2026-12-28", status: "Em andamento" },
  { feito: false, titulo: "Migrar auth para Rust", projeto: "API em Rust", ini: "DP", dono: "Diego Prado", prazo: "2026-12-30", status: "Em andamento" },
  { feito: false, titulo: "Fechar folha de dezembro", projeto: "Financeiro 2.0", ini: "CN", dono: "Carla Nunes", prazo: "2026-12-29", status: "Atrasada" },
  { feito: true, titulo: "Escrever ADR do monorepo", projeto: "API em Rust", ini: "RL", dono: "Rafael Lima", prazo: "2026-12-27", status: "Concluída" },
  { feito: false, titulo: "Testar i18n em espanhol", projeto: "Redesign do app", ini: "MA", dono: "Marina Alves", prazo: "2027-01-02", status: "A fazer" },
];

// TODO(#169): carga por pessoa não vem da API.
const carga = [
  { nome: "Ana Ribeiro", pct: 88, tarefas: 9 },
  { nome: "Diego Prado", pct: 72, tarefas: 7 },
  { nome: "Marina Alves", pct: 54, tarefas: 5 },
  { nome: "Bruno Salles", pct: 31, tarefas: 3, cor: "#a1a0a8" },
];



/** O que o App entrega ao painel: as buscas do boot e as duas ações do cabeçalho. */
export type PainelProps = {
  aoAtualizar?: () => void | Promise<unknown>;
  aoNovaTarefa?: () => void;
  /** Primeiro nome de quem está logado. */
  nome?: string;
  /** Tarefas abertas e pendentes (`stats.todoPending`). */
  pendentes?: number;
  /** Mensagens não lidas (`stats.inboxUnread`). */
  naoLidas?: number;
  /** Reuniões do dia (`stats.meetings`). */
  reunioes?: number;
  /** Projetos abertos (`stats.openProjects`). */
  projetos?: number;
  /** As tarefas abertas que a tabela de recentes mostra. */
  tarefas?: PainelTarefa[];
  /**
   * Feed de atividade do time. O desenho aprovado não tem bloco de atividade,
   * então a prop é aceita e não renderizada — TODO(#169): usar quando a tela
   * ganhar o bloco, em vez de deixar o App passando dado que ninguém lê.
   */
  atividade?: unknown[];
  /** A busca do painel falhou: o aviso entra no lugar do conteúdo (#169). */
  /** Concluídas por dia: a linha cheia é a semana, a tracejada é a anterior (#1034). */
  serieConcluidas?: PainelSerie;
  /** Projetos com progresso (#1034). Sem eles, o bloco diz que não há fonte. */
  projetosProgresso?: PainelProjeto[];
  /** Próximos prazos (#1034). */
  prazosDaApi?: PainelPrazo[];
  /** Concluídas e atrasadas da semana, calculadas das tarefas carregadas (#1034). */
  resumoSemana?: { concluidas: number; atrasadas: number };
  falha?: boolean;
  /** Refaz a busca do painel. */
  aoTentarDeNovo?: () => void;
};

/** Iniciais de um nome, para o avatar redondo da tabela. */
function iniciaisDe(nome: string): string {
  return nome
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * O prazo como a tabela mostra: data ISO vira "28 dez" no idioma ativo; o que
 * já vem pronto da API ("hoje", "amanhã") é mostrado como veio.
 */
function prazoDaTarefa(prazo?: string): string {
  if (!prazo) return "—";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(prazo)) return prazo;
  return formatarComFormato(`${prazo}T12:00:00`, { day: "2-digit", month: "short" });
}

export function Painel({
  aoAtualizar,
  aoNovaTarefa,
  pendentes,
  reunioes,
  projetos: projetosAbertos,
  tarefas,
  falha = false,
  aoTentarDeNovo,
  serieConcluidas,
  projetosProgresso,
  prazosDaApi,
  resumoSemana,
}: PainelProps) {
  const [atualizando, setAtualizando] = useState(false);
  /**
   * No modo de demonstração os números do desenho continuam, porque é o que vai
   * para print. Fora dele, o que a API não entrega aparece como indisponível:
   * número de exemplo com cara de dado real é pior do que um traço (#169, #1034).
   */
  const demonstrando = mocksAtivos();
  const comFonte = (valorDemo: string) => (demonstrando ? valorDemo : "—");
  /** O bloco que só tem dado do desenho: no modo real, diz que não há fonte. */
  const semFonte = (listaDemo: React.ReactNode) =>
    demonstrando ? listaDemo : (
      <div style={{ fontSize: 12.5, color: "var(--mb-text-3)", padding: "10px 0" }}>{texto("painel.semFonte")}</div>
    );

  // O botão mostra o que está acontecendo: desabilita enquanto a busca roda e
  // volta ao normal mesmo se ela falhar (o aviso de falha é da tela).
  const atualizar = async () => {
    if (!aoAtualizar || atualizando) return;
    setAtualizando(true);
    try {
      await aoAtualizar();
    } finally {
      setAtualizando(false);
    }
  };
  // A semana da referência, em data de verdade: o literal "Dez 21 – 27, 2026"
  // aparecia assim também em inglês e espanhol.
  const [periodo] = useState(() => formatarIntervalo("2026-12-21T12:00:00", "2026-12-27T12:00:00"));
  // TODO(#1034): criadas, concluídas, reabertas e atrasadas da semana ainda não
  // vêm da API. No modo de demonstração fica o número do desenho; fora dele, "—".
  const resumo = [
    // Criadas e reabertas não têm fonte: a tarefa não guarda data de criação e
    // o sistema não registra reabertura (#1034). Concluídas e atrasadas saem
    // das tarefas carregadas.
    [texto("painel.resumo.criadas"), comFonte("74")],
    [texto("painel.resumo.concluidas"), resumoSemana ? String(resumoSemana.concluidas) : comFonte("62")],
    [texto("painel.resumo.reabertas"), comFonte("3")],
    [texto("painel.resumo.atrasadas"), resumoSemana ? String(resumoSemana.atrasadas) : comFonte("9")],
    [texto("painel.resumo.horas"), comFonte("1.284 h")],
    [texto("painel.resumo.reunioes"), reunioes === undefined ? comFonte("6") : String(reunioes)],
    [texto("painel.resumo.emAberto"), pendentes === undefined ? comFonte("148") : String(pendentes)],
  ];

  /**
   * As tarefas da tabela de recentes: as da API quando existem, as do desenho
   * enquanto não existirem. `feito` sai do status, e o prazo aceita os dois
   * formatos (ISO da API e "hoje"/"amanhã").
   */
  const recentesDaApi = (tarefas ?? []).map((t) => ({
    feito: t.status === "Concluída",
    titulo: t.titulo,
    projeto: t.projeto ?? "—",
    ini: t.iniciais ?? iniciaisDe(t.responsavel ?? ""),
    dono: t.responsavel ?? "—",
    prazo: t.prazo ?? "",
    status: t.status,
  }));
  const linhasRecentes = recentesDaApi.length > 0 ? recentesDaApi : recentes;

  /**
   * Nada chegou da API: é o caso em que a falha vira o conteúdo da tela. Com
   * qualquer número na mão, a tela continua mostrando o que tem e a faixa do
   * topo avisa (#169).
   */
  const semDado = (tarefas?.length ?? 0) === 0 && (projetosAbertos ?? 0) === 0 && (pendentes ?? 0) === 0;
  return (
    <div style={{ margin: "0", padding: "0 22px 12px 21px", display: "flex", flexDirection: "column", gap: 13 }}>
      {/* cabeçalho: no mockup ele é separado do resto por uma linha de ponta a ponta */}
      {/* O divisor do cabeçalho vai de ponta a ponta do painel, como no mockup;
          por isso a linha fica no invólucro e o conteúdo mantém o recuo. */}
      <CabecalhoFaixa
        titulo={texto("nav.visaoGeral")}
        meta={texto("painel.atualizado", undefined, { hora: "07:55" })}
        acoes={
          <>
            {/* No mockup o ⋯ é um botão redondo de 32px com borda: é o IconButton
                do kit, com o glifo de 18px. */}
            <IconButton
              rotulo={texto("painel.maisOpcoes")}
              aria-haspopup="menu"
              tamanhoIcone={18}
              icone={
                <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="5" cy="12" r="1.7" />
                  <circle cx="12" cy="12" r="1.7" />
                  <circle cx="19" cy="12" r="1.7" />
                </svg>
              }
            />
            {aoAtualizar ? (
              <Button
                variante="secundaria"
                icone={<IconeAtualizar cor="var(--p-suave, #6e6e73)" />}
                onClick={() => void atualizar()}
                carregando={atualizando}
              >
                {texto("painel.atualizar")}
              </Button>
            ) : null}
            {aoNovaTarefa ? (
              <Button variante="primaria" icone={<IconeMais />} onClick={() => aoNovaTarefa()}>
                {texto("painel.novaTarefa")}
              </Button>
            ) : null}
          </>
        }
        filtros={
          <>
            <Etiqueta icone={<Icon nome="calendario" />} seta>{periodo}</Etiqueta>
            <Etiqueta icone={<Icon nome="pessoas" />} seta>{texto("painel.todaEmpresa")}</Etiqueta>
            <Etiqueta icone={<Icon nome="filtro" />}>{texto("painel.filtros")}</Etiqueta>
          </>
        }
      />

      {/* O aviso de falha entra no lugar do conteúdo: título, período e as duas
          ações do cabeçalho continuam na tela (#169). */}
      <ConteudoDaTela falha={falha} vazio={semDado} aoTentarDeNovo={aoTentarDeNovo}>
      {/* quatro números */}
      <div style={grade("k4")}>
        <CartaoNumero titulo={texto("painel.kpi.abertas")} valor={pendentes === undefined ? comFonte("148") : String(pendentes)} forma="abertas" />
        {/* Sem fonte na API: no modo de demonstração fica o número do desenho,
            fora dele o cartão diz que não há dado (#169, #1034). */}
        <CartaoNumero titulo={texto("painel.kpi.concluidasSemana")} valor={comFonte("62")} forma="concluidas" />
        <CartaoNumero
          titulo={texto("painel.kpi.projetos")}
          valor={projetosAbertos === undefined ? comFonte("12") : String(projetosAbertos)}
          forma="projetos"
        />
        <CartaoNumero titulo={texto("painel.kpi.horas")} valor={comFonte("1.284 h")} forma="horas" />
      </div>

      {/* gráfico + resumo */}
      <div style={{ ...grade("split"), minHeight: 312 }}>
        <div style={cartaoPainel}>
          <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
            <div>
              <div style={{ ...rotulo, fontSize: 14 }}>{texto("painel.grafico.titulo")}</div>
              <div style={{ fontSize: 30, fontWeight: 600, color: T.texto, marginTop: 8, letterSpacing: "-0.02em" }}>
                {resumoSemana ? String(resumoSemana.concluidas) : comFonte("62")}
              </div>
              <div style={{ fontSize: 12.5, color: T.fraco }}>{texto("painel.grafico.nota", undefined, { media: comFonte("8,9") })}</div>
            </div>
            <span style={{ fontSize: 13, color: T.verde }}>{texto("painel.verRelatorio")}</span>
          </div>
          {serieConcluidas ? <Grafico serie={serieConcluidas} /> : semFonte(<Grafico />)}
          <div style={{ display: "flex", gap: 16, marginTop: 0, fontSize: 12.5, color: T.suave, justifyContent: "center" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <i style={{ width: 8, height: 8, borderRadius: 999, background: T.verde }} /> {texto("painel.legenda.esta")}
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <i style={{ width: 8, height: 8, borderRadius: 999, background: "var(--p-passada, #c4c4c9)" }} /> {texto("painel.legenda.passada")}
            </span>
          </div>
        </div>

        <aside aria-label={texto("painel.resumo.titulo")} style={{ ...cartaoPainel, paddingTop: 15 }}>
          <CardTitulo tamanho={14}>{texto("painel.resumo.titulo")}</CardTitulo>
          <div style={{ marginTop: 14, display: "flex", flexDirection: "column" }}>
            {resumo.map(([k, v], i) => (
              <div key={k} style={{
                display: "flex", alignItems: "center", justifyContent: "space-between",
                height: 34, padding: "0 8px", margin: "0 0 1px", borderRadius: 6, fontSize: 13.5,
                background: i % 2 === 0 ? "var(--p-inset, #f6f6f7)" : "transparent",
              }}>
                <span style={{ color: i === resumo.length - 1 ? T.texto : T.suave, fontWeight: i === resumo.length - 1 ? 600 : 400 }}>{k}</span>
                <span style={{ color: T.texto, fontWeight: i === resumo.length - 1 ? 600 : 500 }}>{v}</span>
              </div>
            ))}
          </div>
        </aside>
      </div>

      {/* projetos + prazos + equipe */}
      <div style={{ ...grade("k3"), minHeight: 326 }}>
        <div style={cartaoPainel}>
          <CardTitulo acao={<span style={{ fontSize: 13, fontWeight: 500, color: T.verde }}>{texto("painel.verTodos")}</span>}>{texto("painel.porProjeto")}</CardTitulo>
          {projetosProgresso && projetosProgresso.length > 0 ? (
            <ListaComBarra
              variante="projetos"
              itens={projetosProgresso.map((p) => ({ nome: p.nome, pct: p.pct, legenda: texto("painel.projeto.legenda", undefined, { feitas: p.feitas, total: p.total }) }))}
            />
          ) : (
            semFonte(
              <ListaComBarra
                variante="projetos"
                itens={projetos.map((p) => ({ nome: p.nome, pct: p.pct, legenda: texto("painel.projeto.legenda", undefined, { feitas: p.feitas, total: p.total }) }))}
              />,
            )
          )}
        </div>

        <div style={cartaoPainel}>
          <CardTitulo>{texto("painel.prazos.titulo")}</CardTitulo>
          <div style={{ marginTop: 15, display: "flex", flexDirection: "column", gap: 11 }}>
            {!demonstrando && !(prazosDaApi && prazosDaApi.length > 0) ? (
              <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>{texto("painel.semFonte")}</span>
            ) : null}
            {(prazosDaApi && prazosDaApi.length > 0 ? prazosDaApi : demonstrando ? prazos : []).map(p => (
              <div key={p.titulo} style={{ display: "flex", gap: 10 }}>
                <div style={{
                  width: 34, height: 34, flex: "0 0 34px", border: `1px solid ${T.linha}`, borderRadius: 8,
                  display: "grid", placeItems: "center", lineHeight: 1, textAlign: "center",
                  background: "var(--p-btn, #fff)",
                }}>
                  <div style={{ fontSize: 11, color: T.fraco, textTransform: "uppercase", letterSpacing: "0.04em" }}>{p.mes}</div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: T.texto, marginTop: 1 }}>{p.dia}</div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: T.texto }}>{p.titulo}</div>
                  <div style={{ fontSize: 12.5, lineHeight: 1.45, color: T.fraco }}>{p.dono}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={cartaoPainel}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: T.texto, letterSpacing: "-0.005em" }}>{texto("painel.equipe.titulo")}</span>
            <span style={{ fontSize: 12, color: T.fraco }}>
              {demonstrando ? texto("painel.equipe.online", undefined, { n: 5, total: 8 }) : "—"}
            </span>
          </div>
          <div style={{ marginTop: 15, display: "flex", flexDirection: "column", gap: 10 }}>
            {!demonstrando ? <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>{texto("painel.semFonte")}</span> : null}
            {demonstrando && equipe.map(p => (
              <div key={p.nome} style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <div style={{
                  width: 26, height: 26, borderRadius: 999, background: "var(--p-avatar, #f0f0f2)", color: T.suave,
                  display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 600, flex: "0 0 auto",
                }}>{p.ini}</div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 500, lineHeight: 1.45, color: T.texto }}>{p.nome}</div>
                  <div style={{ fontSize: 12, lineHeight: 1.45, color: T.fraco }}>{p.papel}</div>
                </div>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, lineHeight: 1.45, color: T.suave }}>
                  <i style={{ width: 6, height: 6, borderRadius: 999, background: p.estado === "online" ? T.verde : "#d4d4d8" }} />
                  {p.estado}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* recentes + carga */}
      <div style={grade("split3", "start")}>
        <div style={{ ...cartaoPainel, paddingTop: 10, paddingBottom: 27 }}>
          <CardTitulo tamanho={14} acao={<span style={{ fontSize: 13, fontWeight: 500, color: T.verde }}>{texto("painel.verTodas")}</span>}>{texto("painel.recentes.titulo")}</CardTitulo>
          <div style={{ marginTop: 16 }}>
            <TabelaGrade
              larguras="1.95fr 1.14fr 1.18fr 0.52fr 1.18fr 18px"
              colunas={[texto("painel.coluna.tarefa"), texto("painel.coluna.projeto"), texto("painel.coluna.responsavel"), texto("painel.coluna.prazo"), texto("painel.coluna.status"), ""]}
              corLinha={(i) => (linhasRecentes[i].feito ? T.fraco : T.texto)}
              linhas={linhasRecentes.map((t) => (<>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8, textDecoration: t.feito ? "line-through" : "none" }}>
                  <i style={{
                    width: 15, height: 15, borderRadius: 4, flex: "0 0 auto",
                    border: `1.5px solid ${t.feito ? T.verde : "var(--p-check-borda, #d4d4d8)"}`,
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
                <span style={{ justifySelf: "start", color: "var(--p-tag-texto, #616161)", fontSize: 12.5, padding: "1px 6px", borderRadius: "var(--p-chip-raio, 6px)", border: "1px solid var(--p-tag-borda, #e3e3e3)", background: "var(--p-tag-fundo, #f7f7f7)" }}>{t.projeto}</span>
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6, color: "var(--p-dono-texto, #3a3a41)", fontSize: 13.5 }}>
                  <i style={{ width: 22, height: 22, borderRadius: 999, background: "var(--p-avatar, #f4f4f5)", color: "var(--p-avatar-texto, #55555b)", fontSize: 10, fontStyle: "normal", display: "flex", alignItems: "center", justifyContent: "center", fontWeight: 600 }}>{t.ini}</i>
                  {t.dono}
                </span>
                <span style={{ color: T.suave, fontSize: 13.5 }}>{prazoDaTarefa(t.prazo)}</span>
                <span style={{
                  display: "inline-flex", alignItems: "center", gap: 6, height: 20,
                  fontSize: 13, fontWeight: 500, padding: "0 8px", borderRadius: 8, justifySelf: "start",
                  background: "var(--p-pill, #f1f1f1)", color: "var(--p-pill-texto, #303030)",
                }}>
                  <i style={{
                    width: 6, height: 6, borderRadius: 999,
                    background: t.status === "Concluída" ? T.verde : t.status === "Atrasada" ? "var(--p-bolinha-atrasada, #a8524a)" : "var(--p-bolinha-neutra, #9a9aa0)",
                  }} />
                  {rotuloStatus(t.status)}
                </span>
                <span style={{ color: "var(--p-fraco, #8e8e93)", textAlign: "right", display: "flex", justifyContent: "flex-end" }}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <circle cx="5" cy="12" r="1.4" />
                    <circle cx="12" cy="12" r="1.4" />
                    <circle cx="19" cy="12" r="1.4" />
                  </svg>
                </span>
              </>))}
            />
          </div>
        </div>

        <aside aria-label={texto("painel.carga.titulo")} style={{ ...cartaoPainel, paddingTop: 16, paddingBottom: 16 }}>
          <CardTitulo acao={<span style={{ fontSize: 12.5, color: T.fraco }}>{texto("painel.carga.nota")}</span>} style={{ alignItems: "baseline", gap: 8, justifyContent: "flex-start" }}>{texto("painel.carga.titulo")}</CardTitulo>
          {semFonte(
            <ListaComBarra
              variante="carga"
              itens={carga.map(c => ({ nome: c.nome, pct: c.pct, cor: c.cor, legenda: texto("painel.carga.legenda", undefined, { n: c.tarefas }) }))}
            />,
          )}
        </aside>
      </div>
      </ConteudoDaTela>
    </div>
  );
}
