import { useMemo, useState } from "react";
import { Badge, Button, CabecalhoPagina, CartaoNumero, CartaoPainel, IconButton, ListaComBarra, Menu, PilulaFiltro, Segmentado, Table, grade } from "@monitorboard/ui-kit";
import { useExportarCsv } from "./use-exportar";
import { ConteudoDaTela } from "./components/conteudo-da-tela";
import "./feedback.css";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { mocksAtivos } from "./mocks";
import { IconeTresPontosPequeno as IconeTresPontos } from "./components/icones";
import { formatarNumero } from "./lib/format";

/**
 * Feedback — a tela de bugs e sugestões refeita com os primitivos do kit.
 *
 * A tela antiga tinha duas abas (bugs, sugestões), uma lista de cartões e dois
 * modais: um para enviar o relato e outro para decidir quem enxerga o módulo.
 * A lógica continua igual; o que muda é que tipo vira filtro, o relato novo sai
 * do modal para o botão do topo, e o acesso fica visível num cartão em vez de
 * escondido atrás de um botão.
 *
 * Os dados vêm por prop; a ligação com a API entra na #286.
 */

/** Funil do chip "Tipo", como na referência. */
function IconeFunil() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 5h16l-6.2 7.3v6.4L10.2 21v-8.7L4 5Z" />
    </svg>
  );
}

export type TipoRelato = "bug" | "sugestao";
export type EstadoRelato = "aberto" | "analise" | "resolvido";
export type Prioridade = "alta" | "media" | "baixa";

export type Relato = {
  id: string;
  titulo: string;
  tipo: TipoRelato;
  estado: EstadoRelato;
  prioridade: Prioridade;
  autor: string;
  quando: string;
  /** Data como o mockup escreve ("26 dez"). Sem ela, a coluna mostra `quando`. */
  data?: string;
  /** Votos da equipe. Sem votos, a coluna e o cartão "Mais votados" não aparecem. */
  votos?: number;
  /**
   * Quando o relato foi aberto e quando foi resolvido. É da diferença dos dois
   * que sai o KPI de tempo médio de resposta: sem as datas, ele fica "—" em vez
   * de um número inventado.
   */
  criadoEm?: string;
  resolvidoEm?: string;
};

export type AcessoFeedback = {
  id: string;
  nome: string;
  temAcesso: boolean;
};

export type FeedbackProps = {
  relatos?: Relato[];
  acessos?: AcessoFeedback[];
  /** A busca da tela falhou: o aviso entra no lugar do conteúdo, com o cabeçalho de pé (#169). */
  falha?: boolean;
  aoTentarDeNovo?: () => void;
  resolvidosNoMes?: number;
  aoNovoRelato?: () => void;
  aoGerenciarAcesso?: () => void;
};





const CHAVE_TIPO: Record<TipoRelato, ChaveSemVariaveis> = {
  bug: "feedback.tipo.bug",
  sugestao: "feedback.tipo.sugestao",
};

const CHAVE_PRIORIDADE: Record<Prioridade, ChaveSemVariaveis> = {
  alta: "feedback.prioridade.alta",
  media: "feedback.prioridade.media",
  baixa: "feedback.prioridade.baixa",
};

const CHAVE_ESTADO: Record<EstadoRelato, ChaveSemVariaveis> = {
  aberto: "feedback.estado.aberto",
  analise: "feedback.estado.analise",
  resolvido: "feedback.estado.resolvido",
};

function IconeMais() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}



/**
 * Conteúdo de demonstração, copiado da referência (`feedback.html`), no mesmo
 * padrão das outras telas: sem API e com `VITE_MOCKS=1`, a tela mostra o desenho
 * cheio e diz "dados de demonstração". Com API real, ou vem dado de verdade, ou
 * a lista fica vazia. Os votos são da referência (somam 48, como o cartão).
 */
const DEMO_RELATOS: Relato[] = [
  { id: "d1", titulo: "Filtro de tarefas por pessoa", tipo: "sugestao", estado: "aberto", prioridade: "media", autor: "Ana Ribeiro", quando: "há 3 dias", data: "26 dez", votos: 12 },
  { id: "d2", titulo: "Calendário cortando evento de 30 min", tipo: "bug", estado: "analise", prioridade: "alta", autor: "Diego Prado", quando: "há 4 dias", data: "25 dez", votos: 9 },
  { id: "d3", titulo: "Exportar relatório em CSV", tipo: "sugestao", estado: "resolvido", prioridade: "baixa", autor: "Carla Nunes", quando: "há 1 semana", data: "22 dez", votos: 7 },
  { id: "d4", titulo: "Tema escuro no login", tipo: "bug", estado: "resolvido", prioridade: "media", autor: "Bruno Salles", quando: "há 1 semana", data: "20 dez", votos: 5 },
  { id: "d5", titulo: "Atalho para criar tarefa em qualquer tela", tipo: "sugestao", estado: "aberto", prioridade: "media", autor: "Marina Alves", quando: "há 1 semana", data: "19 dez", votos: 11 },
  { id: "d6", titulo: "Notificação duplicada ao mencionar duas pessoas", tipo: "bug", estado: "aberto", prioridade: "alta", autor: "Rafael Lima", quando: "há 2 semanas", data: "18 dez", votos: 4 },
];


export function Feedback({
  relatos,
  acessos = [],
  resolvidosNoMes = 0,
  aoNovoRelato,
  aoGerenciarAcesso,
  falha = false,
  aoTentarDeNovo,
}: FeedbackProps) {
  // Demonstração só no modo de demonstração do dev server: sem relato nenhum
  // (prop ausente ou lista vazia) e sem `VITE_MOCKS`, a tela nasce vazia.
  // Produção não abre com relato de exemplo, e dado de verdade sempre vence.
  const semRelatos = relatos === undefined || relatos.length === 0;
  const demonstracao = semRelatos && mocksAtivos();
  const lista = useMemo(() => (demonstracao ? DEMO_RELATOS : (relatos ?? [])), [demonstracao, relatos]);

  const [tipo, setTipo] = useState<TipoRelato | "todos">("todos");
  const [aba, setAba] = useState<"abertos" | "todos" | "resolvidos">("abertos");

  const visiveis = useMemo(() => {
    return lista
      .filter((r) => (tipo === "todos" ? true : r.tipo === tipo))
      .filter((r) => {
        if (aba === "abertos") return r.estado !== "resolvido";
        if (aba === "resolvidos") return r.estado === "resolvido";
        return true;
      });
  }, [lista, tipo, aba]);

  const bugs = lista.filter((r) => r.tipo === "bug").length;
  const sugestoes = lista.filter((r) => r.tipo === "sugestao").length;
  const abertos = lista.filter((r) => r.estado !== "resolvido").length;
  // Tempo médio de resposta: a média dos dias entre abrir e resolver, só dos
  // que têm as duas datas. Sem nenhum resolvido com data, o KPI fica "—".
  const tempoMedioDias = useMemo(() => {
    const dias = lista
      .filter((r) => r.criadoEm && r.resolvidoEm)
      .map((r) => (new Date(r.resolvidoEm as string).getTime() - new Date(r.criadoEm as string).getTime()) / 86_400_000)
      .filter((d) => Number.isFinite(d) && d >= 0);
    if (!dias.length) return null;
    // Arredondado para uma casa, que é o que a tela mostra: é este número que
    // decide o singular, não o cru. "1,5 dia" estava errado porque a conta era
    // `dias < 2`; o singular só vale quando o que aparece é exatamente 1.
    return Math.round((dias.reduce((soma, d) => soma + d, 0) / dias.length) * 10) / 10;
  }, [lista]);

  const votos = lista.reduce((soma, r) => soma + (r.votos ?? 0), 0);
  const temVotos = lista.some((r) => typeof r.votos === "number");
  const maisVotados = lista
    .filter((r) => typeof r.votos === "number")
    .slice()
    .sort((a, b) => (b.votos ?? 0) - (a.votos ?? 0))
    .slice(0, 3);
  const maiorVoto = maisVotados[0]?.votos ?? 0;

  const colunas: Coluna<Relato>[] = [
    {
      chave: "titulo",
      titulo: texto("feedback.coluna.relato"),
      largura: "38.5%",
      render: (r) => <span style={{ fontWeight: 500 }}>{r.titulo}</span>,
    },
    {
      chave: "tipo",
      titulo: texto("feedback.coluna.tipo"),
      largura: "15%",
      // A referência mostra o tipo como `.tag`: retângulo de 6px de raio, fundo
      // `--surface-2` e borda, e não a pílula do kit.
      render: (r) => (
        <span
          style={{
            display: "inline-block",
            fontSize: 12.5,
            color: "var(--mb-text-2)",
            background: "var(--mb-surface-2)",
            border: "1px solid var(--mb-border)",
            borderRadius: 6,
            padding: "1px 6px",
            whiteSpace: "nowrap",
          }}
        >
          {texto(CHAVE_TIPO[r.tipo])}
        </span>
      ),
    },
    {
      chave: "estado",
      titulo: texto("feedback.coluna.estado"),
      largura: "15%",
      // A referência mostra o estado como selo: "Resolvido" tingido
      // (`.pill.acc`) e os outros neutros, com a cor na bolinha.
      render: (r) => (
        <Badge tamanho="sm" tom={r.estado === "resolvido" ? "success" : r.estado === "analise" ? "warn" : "neutral"} variante={r.estado === "resolvido" ? "tingida" : "neutra"} bolinha>
          {texto(CHAVE_ESTADO[r.estado])}
        </Badge>
      ),
    },
    {
      chave: "autor",
      titulo: texto("feedback.coluna.autor"),
      largura: "14%",
      render: (r) => <span style={{ fontSize: 12.5, color: "var(--mb-text-2)" }}>{r.autor}</span>,
    },
    {
      chave: "data",
      titulo: texto("feedback.coluna.data"),
      largura: "9%",
      render: (r) => (
        <span style={{ fontSize: 12.5, color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>{r.data ?? r.quando}</span>
      ),
    },
    ...(temVotos
      ? [
          {
            chave: "votos",
            titulo: texto("feedback.coluna.votos"),
            largura: "8.5%",
            alinhar: "direita" as const,
            comparar: (a: Relato, b: Relato) => (a.votos ?? 0) - (b.votos ?? 0),
            render: (r: Relato) => (
              <span style={{ fontSize: 12.5, fontVariantNumeric: "tabular-nums" }}>{r.votos ?? 0}</span>
            ),
          },
        ]
      : []),
  ];

  const exportar = useExportarCsv();

  // O arquivo leva o recorte da tela: aba, tipo e busca valem aqui também.
  function exportarRelatos() {
    void exportar(
      texto("feedback.titulo"),
      [
        { titulo: texto("feedback.coluna.relato"), valor: (r: Relato) => r.titulo },
        { titulo: texto("feedback.coluna.tipo"), valor: (r: Relato) => texto(CHAVE_TIPO[r.tipo]) },
        { titulo: texto("feedback.coluna.estado"), valor: (r: Relato) => texto(CHAVE_ESTADO[r.estado]) },
        { titulo: texto("feedback.coluna.prioridade"), valor: (r: Relato) => texto(CHAVE_PRIORIDADE[r.prioridade]) },
        { titulo: texto("feedback.coluna.autor"), valor: (r: Relato) => r.autor },
        { titulo: texto("feedback.coluna.data"), valor: (r: Relato) => r.data ?? r.quando },
        { titulo: texto("feedback.coluna.votos"), valor: (r: Relato) => r.votos },
      ],
      visiveis,
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("feedback.titulo")}
        subtitulo={
          <>
            {texto("feedback.resumoMes", undefined, {
              abertos,
              resolvidos: resolvidosNoMes,
              // O rótulo vai já flexionado: com um item só, "1 itens abertos"
              // era o mesmo erro que "1 agendados" nos Comunicados.
              rotulo: texto(abertos === 1 ? "feedback.rotulo.itemAberto" : "feedback.rotulo.itensAbertos"),
            })}
            {demonstracao ? ` · ${texto("feedback.demo")}` : ""}
          </>
        }
        acoes={
          <>
            <Menu
              rotulo={texto("feedback.acoes")}
              itens={[
                { rotulo: texto("feedback.acesso"), onSelect: aoGerenciarAcesso ?? (() => undefined) },
                { rotulo: texto("feedback.exportar"), onSelect: exportarRelatos },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("feedback.acoes")} icone={<IconeTresPontos />} />}
            />
            <Button variante="primaria" icone={<IconeMais />} onClick={aoNovoRelato ?? (() => undefined)}>
              {texto("feedback.novoItem")}
            </Button>
          </>
        }
        filtros={
          <>
            {/* A referência mostra as três abas no `.seg` e o tipo num único
                menu "Tipo", não em dois botões soltos. */}
            <Segmentado
              rotulo={texto("feedback.abas")}
              opcoes={[
                { valor: "abertos" as const, rotulo: texto("feedback.aba.abertos") },
                { valor: "todos" as const, rotulo: texto("feedback.filtro.todos") },
                { valor: "resolvidos" as const, rotulo: texto("feedback.aba.resolvidos") },
              ]}
              valor={aba}
              aoMudar={setAba}
            />
            <Menu
              rotulo={texto("feedback.filtro.tipo")}
              itens={[
                { rotulo: texto("feedback.filtro.todos"), onSelect: () => setTipo("todos") },
                ...(["bug", "sugestao"] as TipoRelato[]).map((t) => ({ rotulo: texto(CHAVE_TIPO[t]), onSelect: () => setTipo(t) })),
              ]}
              gatilho={(props) => (
                <PilulaFiltro {...props} icone={<IconeFunil />}>
                  {tipo === "todos" ? texto("feedback.filtro.tipo") : texto(CHAVE_TIPO[tipo])}
                </PilulaFiltro>
              )}
            />
          </>
        }
      />

      <ConteudoDaTela falha={falha} vazio aoTentarDeNovo={aoTentarDeNovo}>

      <div style={grade("k4")}>
        <CartaoNumero titulo={texto("feedback.kpi.abertos")} valor={String(abertos)} forma="feedback-abertos" variacao="compacto" />
        <CartaoNumero titulo={texto("feedback.kpi.resolvidos")} valor={String(demonstracao ? 9 : resolvidosNoMes)} forma="feedback-resolvidos" variacao="compacto" />
        <CartaoNumero
          titulo={texto("feedback.kpi.resposta")}
          valor={
            tempoMedioDias === null
              ? "—"
              : `${formatarNumero(tempoMedioDias, undefined, { maximumFractionDigits: 1, minimumFractionDigits: 1 })} ${
                  tempoMedioDias === 1 ? texto("feedback.dia") : texto("feedback.dias")
                }`
          }
          nota={tempoMedioDias === null ? texto("feedback.indisponivel") : undefined}
          forma="feedback-resposta"
          variacao="compacto"
        />
        <CartaoNumero
          titulo={texto("feedback.kpi.votos")}
          valor={temVotos ? String(votos) : "—"}
          nota={temVotos ? undefined : texto("feedback.indisponivel")}
          forma="feedback-votos"
          variacao="compacto"
        />
      </div>

      <div style={grade("split", "start")}>
        <CartaoPainel
          titulo={texto("feedback.lista.titulo")}
          acoes={
            <button
              type="button"
              onClick={aoNovoRelato ?? (() => undefined)}
              style={{
                marginLeft: "auto",
                fontSize: 13,
                fontWeight: 500,
                color: "var(--mb-accent)",
                background: "none",
                border: 0,
                padding: 0,
                cursor: "pointer",
                fontFamily: "inherit",
              }}
            >
              {texto("feedback.verTodos")}
            </button>
          }
        >
          <div className="mb-feedback-lista" style={{ marginTop: 8 }}>
            {visiveis.length === 0 ? (
              <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                {texto("feedback.vazio")}
              </div>
            ) : (
              <Table larguraMinima={834} rotulo={texto("feedback.lista.titulo")} colunas={colunas} linhas={visiveis} chave={(r) => r.id} alturaLinha={40} />
            )}
          </div>
        </CartaoPainel>

        <aside aria-label={texto("feedback.lateral")} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* A referência põe "Por tipo" antes de "Mais votados" e desenha as
              linhas como `.rl`, com fundo nas ímpares e no total. */}
          <CartaoPainel titulo={texto("feedback.tipo.titulo")}>
            <div style={{ display: "flex", flexDirection: "column", gap: 1, marginTop: 10, fontSize: 13.5 }}>
              {[
                { rotulo: texto("feedback.tipo.sugestao"), valor: sugestoes },
                { rotulo: texto("feedback.tipo.bug"), valor: bugs },
              ].map((linha, i) => (
                <div
                  key={linha.rotulo}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 8,
                    padding: "7px 8px",
                    borderRadius: 6,
                    background: i % 2 === 0 ? "var(--mb-surface-2)" : undefined,
                  }}
                >
                  <span style={{ color: "var(--mb-text-2)" }}>{linha.rotulo}</span>
                  <span style={{ fontVariantNumeric: "tabular-nums", fontWeight: 500 }}>{linha.valor}</span>
                </div>
              ))}
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 8,
                  padding: "7px 8px",
                  borderRadius: 6,
                  background: "var(--mb-surface-2)",
                  fontWeight: 600,
                }}
              >
                <span>{texto("feedback.tipo.total")}</span>
                <span style={{ fontVariantNumeric: "tabular-nums" }}>{lista.length}</span>
              </div>
            </div>
          </CartaoPainel>

          {maisVotados.length > 0 && (
            <CartaoPainel titulo={texto("feedback.maisVotados")}>
              <ListaComBarra
                itens={maisVotados.map((r) => ({
                  nome: r.titulo,
                  pct: maiorVoto > 0 ? Math.round(((r.votos ?? 0) / maiorVoto) * 100) : 0,
                  valor: String(r.votos ?? 0),
                }))}
              />
            </CartaoPainel>
          )}

          <CartaoPainel titulo={texto("feedback.acesso.titulo")} subtitulo={texto("feedback.acesso.nota")}>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 6 }}>
              {acessos.map((a, i) => (
                <div
                  key={a.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                    padding: "9px 0",
                    borderTop: i === 0 ? "none" : "1px solid var(--mb-border)",
                    fontSize: 12.5,
                  }}
                >
                  <span>{a.nome}</span>
                  <span style={{ color: a.temAcesso ? "var(--mb-text-2)" : "var(--mb-text-3)" }}>
                    {a.temAcesso ? texto("feedback.acesso.tem") : texto("feedback.acesso.sem")}
                  </span>
                </div>
              ))}
            </div>
            <div style={{ paddingTop: 10 }}>
              <Button tamanho="sm" variante="secundaria" onClick={aoGerenciarAcesso ?? (() => undefined)}>
                {texto("feedback.acesso.gerenciar")}
              </Button>
            </div>
          </CartaoPainel>
        </aside>
      </div>
      </ConteudoDaTela>
    </div>
  );
}
