import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, CabecalhoFaixa, CartaoPainel, IconButton, Menu, Segmentado, grade } from "@monitorboard/ui-kit";
import { useExportarCsv } from "./use-exportar";
import { idiomaEmUso, texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { ConteudoDaTela } from "./components/conteudo-da-tela";
import { textoPlural } from "./lib/i18n-plural";
import { formatarComFormato } from "./lib/format";
import { IconeTresPontos } from "./components/icones";
import { IconeMais } from "./components/icones";

/**
 * Texto que só o leitor de tela lê.
 *
 * A célula do dia não leva `aria-label` montado à mão: o nome acessível sai do
 * próprio conteúdo (o número do dia e os títulos dos eventos). Um rótulo como
 * "12 · 3 eventos" não contém o texto visível e reprova a regra de rótulo
 * (WCAG 2.5.3) assim que o mês fica cheio — foi o que o E2E pegou no #824.
 */
const SO_LEITOR = {
  position: "absolute",
  width: 1,
  height: 1,
  padding: 0,
  margin: -1,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  whiteSpace: "nowrap",
  border: 0,
} as const;

/**
 * Calendário — a tela de calendário refeita com os primitivos do kit.
 *
 * Antes: três visões empilhadas com cartões de vidro, cor solta por tipo e um
 * modal de evento com 14 campos. Agora: uma grade de mês limpa, o dia
 * selecionado ao lado com os eventos em ordem de hora, e as visões de semana e
 * agenda com a mesma linguagem.
 *
 * O calendário não conhece a API: recebe os eventos por prop. Quem busca é o
 * App, e é por isso que a tela abre sem login e sem servidor.
 */

export type TipoEvento = "reuniao" | "tarefa" | "prazo" | "evento";

const TIPOS: TipoEvento[] = ["reuniao", "tarefa", "prazo", "evento"];

export type EventoCalendario = {
  id: string;
  titulo: string;
  /** Data no formato AAAA-MM-DD. */
  data: string;
  hora?: string;
  tipo: TipoEvento;
  pessoas?: string[];
};

export type CalendarioProps = {
  /** Mês exibido, no formato AAAA-MM. */
  mes?: string;
  eventos?: EventoCalendario[];
  hoje?: string;
  aoCriar?: () => void;
  /** A busca da tela falhou: o aviso entra no lugar do conteúdo (#169). */
  falha?: boolean;
  aoTentarDeNovo?: () => void;
  /**
   * Busca os eventos de um mês (AAAA-MM) quando a pessoa anda com as setas.
   *
   * Sem isso a tela desenha só o que veio na prop `eventos` — é o caso dos
   * testes e do modo de demonstração. Com isso, cada mês visitado pede a janela
   * dele à API, que passou a filtrar por data (auditoria P5): sem esse pedido,
   * a navegação ficaria presa ao que o servidor manda por padrão.
   */
  aoPedirMes?: (mes: string) => Promise<EventoCalendario[]>;
};



// Cores do tema, não soltas: no escuro o ponto do evento sumiria no fundo.
const COR_TIPO: Record<TipoEvento, string> = {
  reuniao: "var(--mb-text-3)",
  tarefa: "var(--mb-accent)",
  prazo: "#b54708",
  evento: "var(--mb-text)",
};

const CHAVE_TIPO: Record<TipoEvento, ChaveSemVariaveis> = {
  reuniao: "calendario.tipo.reuniao",
  tarefa: "calendario.tipo.tarefa",
  prazo: "calendario.tipo.prazo",
  evento: "calendario.tipo.evento",
};

/** Horas de reunião, foco e tempo livre do mês, como na referência. Sem API. */
const OCUPACAO_DEMO = [
  { chave: "calendario.ocupacao.reunioes", horas: 42, pct: 62, destaque: true },
  { chave: "calendario.ocupacao.foco", horas: 118, pct: 88, destaque: false },
  { chave: "calendario.ocupacao.livre", horas: 36, pct: 26, destaque: false },
] as const;

const MESES = [
  "calendario.mes.1",
  "calendario.mes.2",
  "calendario.mes.3",
  "calendario.mes.4",
  "calendario.mes.5",
  "calendario.mes.6",
  "calendario.mes.7",
  "calendario.mes.8",
  "calendario.mes.9",
  "calendario.mes.10",
  "calendario.mes.11",
  "calendario.mes.12",
] as const;

const DIAS = [
  "calendario.dia.dom",
  "calendario.dia.seg",
  "calendario.dia.ter",
  "calendario.dia.qua",
  "calendario.dia.qui",
  "calendario.dia.sex",
  "calendario.dia.sab",
] as const;

const DIAS_LONGOS = [
  "calendario.diaLongo.dom",
  "calendario.diaLongo.seg",
  "calendario.diaLongo.ter",
  "calendario.diaLongo.qua",
  "calendario.diaLongo.qui",
  "calendario.diaLongo.sex",
  "calendario.diaLongo.sab",
] as const;

const IconeAnterior = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M10 3.5 5.5 8 10 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

const IconeProximo = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none" />
  </svg>
);

const IconeFiltro = () => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d="M14 2.5H2l4.7 5.6v4.6l2.6 1.3V8.1L14 2.5Z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" fill="none" />
  </svg>
);



/** AAAA-MM-DD a partir de uma data local, sem passar por UTC. */
const chaveDia = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Segunda-feira da semana que contém a data. */
const segundaDa = (d: Date) => {
  const copia = new Date(d);
  const diaSemana = copia.getDay();
  copia.setDate(copia.getDate() - diaSemana);
  return copia;
};

const somarDias = (d: Date, n: number) => {
  const copia = new Date(d);
  copia.setDate(copia.getDate() + n);
  return copia;
};

type Visao = "mes" | "semana" | "agenda";

const CHAVE_VISAO: Record<Visao, ChaveSemVariaveis> = {
  mes: "calendario.visao.mes",
  semana: "calendario.visao.semana",
  agenda: "calendario.visao.agenda",
};

export function Calendario({
  mes = "2026-12",
  eventos = [],
  hoje = "2026-12-28",
  aoCriar,
  falha = false,
  aoTentarDeNovo,
  aoPedirMes,
}: CalendarioProps) {
  const exportar = useExportarCsv();
  const [visao, setVisao] = useState<Visao>("mes");
  const [diaSelecionado, setDiaSelecionado] = useState(hoje);
  /** Mes na tela. Comeca no mes dos dados e anda com as setas da barra. */
  const [mesVisivel, setMesVisivel] = useState(mes);
  /**
   * Os eventos do mês que está na tela.
   *
   * Começa com o que veio na prop (o mês atual, buscado pelo app no boot) e é
   * trocado a cada mês visitado, quando há `aoPedirMes`. Antes a tela recebia a
   * lista inteira uma vez e filtrava o mês em memória — o que só funcionava
   * porque a API devolvia todo o histórico.
   */
  const [eventosDaJanela, setEventosDaJanela] = useState<EventoCalendario[]>(eventos);
  /** Tipos que o filtro da barra esconde. Vazio mostra tudo. */
  const [tiposOcultos, setTiposOcultos] = useState<TipoEvento[]>([]);
  const gradeRef = useRef<HTMLDivElement>(null);
  const semanaRef = useRef<HTMLDivElement>(null);

  /**
   * Pede à API a janela do mês visível.
   *
   * O `atual` evita que a resposta de um mês que já saiu da tela sobrescreva a
   * do mês que está nela: andar rápido com a seta dispara mais de um pedido, e
   * o último a responder venceria sem essa guarda.
   */
  useEffect(() => {
    if (!aoPedirMes) return;
    let atual = true;
    aoPedirMes(mesVisivel)
      .then((doMes) => {
        if (atual) setEventosDaJanela(doMes);
      })
      .catch(() => {
        // Falha ao trocar de mês não apaga o que está na tela: o aviso da tela
        // (`falha`) é da busca de fundo, e apagar os eventos seria pior do que
        // mostrar o mês anterior até a próxima tentativa.
      });
    return () => {
      atual = false;
    };
  }, [aoPedirMes, mesVisivel]);

  /** Leva o foco para o dia na posição `indice` de uma grade, sem sair dela. */
  function focarCelula(ref: React.RefObject<HTMLDivElement | null>, indice: number) {
    const celulas = ref.current?.querySelectorAll<HTMLElement>("[data-dia]");
    if (!celulas || celulas.length === 0) return;
    const alvo = celulas[Math.max(0, Math.min(celulas.length - 1, indice))];
    alvo?.focus();
  }

  function focarDia(indice: number) {
    focarCelula(gradeRef, indice);
  }

  /** Foca a célula de uma data específica (a semana muda de lugar ao andar). */
  function focarPorChave(ref: React.RefObject<HTMLDivElement | null>, chave: string) {
    ref.current?.querySelector<HTMLElement>(`[data-dia="${chave}"]`)?.focus();
  }

  /**
   * Teclado na grade do mês (#170): setas andam um dia (esquerda/direita) ou
   * uma semana (cima/baixo), Home e End vão ao começo e ao fim da semana,
   * Enter e Espaço escolhem o dia. O foco anda junto com o dia, então quem usa
   * teclado vê onde está.
   */
  function aoTeclarNaGrade(evento: React.KeyboardEvent<HTMLDivElement>, indice: number, chave: string) {
    const passo: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    const salto = passo[evento.key];
    if (salto !== undefined) {
      evento.preventDefault();
      focarDia(indice + salto);
      return;
    }
    if (evento.key === "Home" || evento.key === "End") {
      evento.preventDefault();
      const inicioDaSemana = indice - (indice % 7);
      focarDia(evento.key === "Home" ? inicioDaSemana : inicioDaSemana + 6);
      return;
    }
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      setDiaSelecionado(chave);
    }
  }

  /**
   * Teclado na visão de semana (#170): a semana é uma grade de sete colunas, e
   * as setas para os lados andam um dia, Home e End vão ao primeiro e ao último
   * dia da semana, Enter e Espaço escolhem. Antes, os sete dias eram `<div
   * onClick>`: o teclado não chegava em nenhum e a semana inteira ficava só no
   * mouse, enquanto o mês já era navegável.
   */
  function aoTeclarNaSemana(evento: React.KeyboardEvent<HTMLDivElement>, indice: number, chave: string) {
    if (evento.key === "ArrowLeft" || evento.key === "ArrowRight") {
      evento.preventDefault();
      focarCelula(semanaRef, indice + (evento.key === "ArrowLeft" ? -1 : 1));
      return;
    }
    // Para cima e para baixo andam uma semana, como na grade do mês: a semana
    // visível é a do dia escolhido, então trocar o dia troca a semana.
    if (evento.key === "ArrowUp" || evento.key === "ArrowDown") {
      evento.preventDefault();
      const d = semanaSelecionada[indice];
      if (!d) return;
      const destino = chaveDia(somarDias(d, evento.key === "ArrowUp" ? -7 : 7));
      setDiaSelecionado(destino);
      // A semana nova só existe depois do render.
      setTimeout(() => focarPorChave(semanaRef, destino), 0);
      return;
    }
    if (evento.key === "Home" || evento.key === "End") {
      evento.preventDefault();
      focarCelula(semanaRef, evento.key === "Home" ? 0 : 6);
      return;
    }
    if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      setDiaSelecionado(chave);
    }
  }

  const eventosVisiveis = useMemo(
    () => eventosDaJanela.filter((e) => !tiposOcultos.includes(e.tipo)),
    [eventosDaJanela, tiposOcultos],
  );

  const porDia = useMemo(() => {
    const mapa = new Map<string, EventoCalendario[]>();
    for (const e of eventosVisiveis) {
      const lista = mapa.get(e.data) ?? [];
      lista.push(e);
      mapa.set(e.data, lista);
    }
    for (const lista of mapa.values()) {
      lista.sort((a, b) => (a.hora ?? "99:99").localeCompare(b.hora ?? "99:99"));
    }
    return mapa;
  }, [eventosVisiveis]);

  const primeiroDia = useMemo(() => new Date(`${mesVisivel}-01T12:00:00`), [mesVisivel]);
  const inicioGrade = useMemo(() => segundaDa(primeiroDia), [primeiroDia]);
  /**
   * Só as semanas que têm dia do mês: dezembro de 2026 cabe em cinco, e a
   * referência não desenha a sexta. Antes eram 42 células fixas, o que deixava
   * uma semana inteira do mês seguinte na grade.
   */
  const diasDaGrade = useMemo(() => {
    const diasNoMes = new Date(primeiroDia.getFullYear(), primeiroDia.getMonth() + 1, 0).getDate();
    const recuo = Math.round((primeiroDia.getTime() - inicioGrade.getTime()) / 86_400_000);
    const semanas = Math.ceil((recuo + diasNoMes) / 7);
    return Array.from({ length: semanas * 7 }, (_, i) => somarDias(inicioGrade, i));
  }, [inicioGrade, primeiroDia]);

  const doDia = porDia.get(diaSelecionado) ?? [];
  const eventosDoMes = eventosVisiveis.filter((e) => e.data.startsWith(mesVisivel));
  const semanaSelecionada = useMemo(() => {
    const inicio = segundaDa(new Date(`${diaSelecionado}T12:00:00`));
    return Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
  }, [diaSelecionado]);

  const agenda = useMemo(
    () => [...eventosVisiveis].sort((a, b) => (a.data + (a.hora ?? "")).localeCompare(b.data + (b.hora ?? ""))).slice(0, 12),
    [eventosVisiveis],
  );

  /** A agenda mostra os eventos agrupados pelo dia, nao uma lista solta. */
  const agendaPorDia = useMemo(() => {
    const mapa = new Map<string, EventoCalendario[]>();
    for (const e of agenda) {
      const lista = mapa.get(e.data) ?? [];
      lista.push(e);
      mapa.set(e.data, lista);
    }
    return [...mapa.entries()];
  }, [agenda]);

  const rotuloMes = texto(MESES[primeiroDia.getMonth()] as ChaveSemVariaveis);

  /** "Hoje · 29 de dezembro" quando o dia e hoje; senao "Quarta · 30 de dezembro". */
  const rotuloDia = (chave: string) => {
    const d = new Date(`${chave}T12:00:00`);
    const dia = texto(DIAS_LONGOS[d.getDay()] as ChaveSemVariaveis);
    // Dentro da frase o mes vai em minuscula: "29 de dezembro", como na referencia.
    const mes = texto(MESES[d.getMonth()] as ChaveSemVariaveis).toLowerCase();
    return chave === hoje
      ? texto("calendario.diaTituloHoje", undefined, { d: d.getDate(), mes })
      : texto("calendario.diaTitulo", undefined, { dia, d: d.getDate(), mes });
  };
  const tituloDoDia = () => rotuloDia(diaSelecionado);

  /** Dias entre hoje e a data do prazo; negativo e prazo vencido. */
  const diasAte = (data: string) => {
    const [a, m, d] = data.split("-").map(Number);
    const [ha, hm, hd] = hoje.split("-").map(Number);
    return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(ha, hm - 1, hd)) / 86400000);
  };
  /** A referencia mostra o ano no cabecalho e na barra: "Dezembro 2026". */
  const rotuloMesAno = `${rotuloMes} ${primeiroDia.getFullYear()}`;

  const mesVizinho = (passo: number) => {
    const d = new Date(primeiroDia);
    d.setMonth(d.getMonth() + passo);
    setMesVisivel(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  };

  // Prazos do mês: os eventos do tipo prazo, em ordem de data.
  const prazosDoMes = useMemo(
    () => eventosDoMes.filter((e) => e.tipo === "prazo").sort((a, b) => a.data.localeCompare(b.data)),
    [eventosDoMes],
  );

  // O arquivo leva a agenda do mês que está na tela, na ordem do dia.
  function exportarEventos() {
    void exportar(
      texto("calendario.titulo"),
      [
        { titulo: texto("calendario.coluna.evento"), valor: (e: EventoCalendario) => e.titulo },
        { titulo: texto("calendario.coluna.data"), valor: (e: EventoCalendario) => e.data },
        { titulo: texto("calendario.coluna.hora"), valor: (e: EventoCalendario) => e.hora },
        { titulo: texto("calendario.coluna.tipo"), valor: (e: EventoCalendario) => texto(CHAVE_TIPO[e.tipo]) },
        { titulo: texto("calendario.coluna.pessoas"), valor: (e: EventoCalendario) => (e.pessoas ?? []).join(", ") },
      ],
      [...eventosDoMes].sort((a, b) => (a.data + (a.hora ?? "")).localeCompare(b.data + (b.hora ?? ""))),
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoFaixa
        icone={
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <rect x="1" y="1" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
            <rect x="9.4" y="1" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
            <rect x="1" y="9.4" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
            <rect x="9.4" y="9.4" width="5.6" height="5.6" rx="1.4" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        }
        titulo={texto("calendario.titulo")}
        // "na empresa" é o que a referência escreve no resumo (calendar.html).
        meta={texto("calendario.resumo", undefined, { mes: rotuloMesAno, n: eventosDoMes.length })}
        acoes={
          <Menu
            rotulo={texto("calendario.acoes")}
            itens={[
              { rotulo: texto("calendario.exportar"), onSelect: exportarEventos },
              { rotulo: texto("calendario.assinar"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("calendario.acoes")} icone={<IconeTresPontos />} />}
          />
        }
        filtros={
          <>
            <Button tamanho="sm" variante="secundaria" onClick={() => setDiaSelecionado(hoje)}>
              {texto("calendario.hoje")}
            </Button>
            <IconButton rotulo={texto("calendario.mesAnterior")} icone={<IconeAnterior />} onClick={() => mesVizinho(-1)} />
            <IconButton rotulo={texto("calendario.proximoMes")} icone={<IconeProximo />} onClick={() => mesVizinho(1)} />
            <span style={{ fontSize: 13, fontWeight: 500, color: "var(--mb-text-2)" }}>{rotuloMesAno}</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              {/* A referência usa o segmentado do kit (`.seg` em calendar.html),
                  o mesmo de Projetos e da caixa de entrada. */}
              <Segmentado
                rotulo={texto("calendario.visoes")}
                valor={visao}
                aoMudar={setVisao}
                opcoes={(["mes", "semana", "agenda"] as Visao[]).map((v) => ({ valor: v, rotulo: texto(CHAVE_VISAO[v]) }))}
              />
              <Menu
                rotulo={texto("calendario.filtrar")}
                itens={TIPOS.map((t) => ({
                  rotulo: `${tiposOcultos.includes(t) ? "" : "✓ "}${texto(CHAVE_TIPO[t])}`,
                  onSelect: () =>
                    setTiposOcultos((atual) => (atual.includes(t) ? atual.filter((x) => x !== t) : [...atual, t])),
                }))}
                gatilho={(props) => (
                  <Button {...props} tamanho="sm" variante="secundaria" icone={<IconeFiltro />}>
                    {texto("calendario.filtrar")}
                  </Button>
                )}
              />
              <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
                {texto("calendario.novoEvento")}
              </Button>
            </span>
          </>
        }
      />

      <ConteudoDaTela falha={falha} vazio={eventos.length === 0} aoTentarDeNovo={aoTentarDeNovo}>

      {visao === "mes" ? (
        <>
        {/* Grade como na referencia: um cartao so, sem vao entre celulas, a
            linha dos dias em fundo proprio e cada evento como barra de 16px. */}
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
              background: "var(--mb-surface-2)",
              borderBottom: "1px solid var(--mb-border)",
            }}
          >
            {DIAS.map((d) => (
              <div
                key={d}
                style={{
                  padding: "8px 10px",
                  fontSize: 11.5,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  color: "var(--mb-text-3)",
                }}
              >
                {texto(d as ChaveSemVariaveis)}
              </div>
            ))}
          </div>

          <div ref={gradeRef} style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
            {diasDaGrade.map((d, i) => {
              const chave = chaveDia(d);
              const doMes = chave.startsWith(mesVisivel);
              const ehHoje = chave === hoje;
              const selecionado = chave === diaSelecionado;
              const lista = porDia.get(chave) ?? [];

              return (
                <div
                  key={chave}
                  data-dia={chave}
                  className="mb-calendario-dia"
                  role="button"
                  aria-pressed={selecionado}
                  /* Só o dia escolhido entra na ordem do Tab e as setas andam
                     entre os dias (#170): sem isso a grade virava 35 paradas de
                     Tab e o teclado não chegava em dia nenhum. */
                  tabIndex={selecionado ? 0 : -1}
                  onKeyDown={(evento) => aoTeclarNaGrade(evento, i, chave)}
                  onClick={() => setDiaSelecionado(chave)}
                  style={{
                    minHeight: 100,
                    padding: "6px 7px 7px",
                    borderRight: i % 7 === 6 ? "none" : "1px solid var(--mb-border)",
                    borderBottom: i >= diasDaGrade.length - 7 ? "none" : "1px solid var(--mb-border)",
                    background: !doMes || selecionado ? "var(--mb-surface-2)" : "transparent",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: 3,
                    minWidth: 0,
                  }}
                >
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: ehHoje ? 600 : 500,
                      color: ehHoje ? "#fff" : doMes ? "var(--mb-text-2)" : "var(--mb-text-3)",
                      background: ehHoje ? "var(--mb-accent)" : "transparent",
                      width: 20,
                      height: 20,
                      borderRadius: 999,
                      display: "grid",
                      placeItems: "center",
                      fontVariantNumeric: "tabular-nums",
                      marginBottom: 1,
                    }}
                  >
                    {d.getDate()}
                  </span>
                  <span style={SO_LEITOR}>
                    {textoPlural("contagem.eventosNoDia", idiomaEmUso(), lista.length)}
                  </span>

                  {lista.slice(0, 2).map((e) => (
                    <span
                      key={e.id}
                      title={e.hora ? `${e.hora} ${e.titulo}` : e.titulo}
                      style={{
                        fontSize: 12,
                        lineHeight: "16px",
                        padding: "1px 6px",
                        borderRadius: 5,
                        // Chip do evento como `.ev` da referência: fundo do accent
                        // claro e texto no accent escuro. A cor do tipo continua na
                        // borda esquerda, que é informação e não decoração.
                        background: "var(--mb-accent-tint)",
                        color: "var(--mb-accent-ink)",
                        borderLeft: `2px solid ${COR_TIPO[e.tipo]}`,
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        minWidth: 0,
                      }}
                    >
                      {e.titulo}
                    </span>
                  ))}
                  {lista.length > 2 ? (
                    <span style={{ fontSize: 11.5, color: "var(--mb-text-3)", paddingLeft: 7 }}>
                      {texto("calendario.maisEventos", undefined, { n: lista.length - 2 })}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Card>

          <div style={grade("k3", "start")}>
          <CartaoPainel
            titulo={tituloDoDia()}
            subtitulo={textoPlural("contagem.eventosNoDia", idiomaEmUso(), doDia.length)}
          >
            {doDia.length === 0 ? (
              <div style={{ padding: "18px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                {texto("calendario.diaVazio")}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 10 }}>
                {doDia.map((e) => (
                  // Hora no quadrado de 34px, como na referencia: hora em cima,
                  // minutos embaixo. Sem hora, o quadrado mostra a cor do tipo.
                  <div key={e.id} style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
                    <span
                      style={{
                        width: 34,
                        height: 34,
                        flex: "0 0 34px",
                        border: "1px solid var(--mb-border)",
                        borderRadius: 8,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 1,
                        lineHeight: 1,
                        textAlign: "center",
                        fontVariantNumeric: "tabular-nums",
                        background: "var(--mb-surface)",
                      }}
                    >
                      {e.hora ? (
                        <>
                          <span style={{ fontSize: 11, color: "var(--mb-text-3)" }}>{e.hora.slice(0, 2)}</span>
                          <b style={{ fontSize: 13, fontWeight: 600 }}>{e.hora.slice(3, 5)}</b>
                        </>
                      ) : (
                        <span
                          style={{ width: 8, height: 8, borderRadius: 999, background: COR_TIPO[e.tipo] }}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                    <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                      <span style={{ fontSize: 13.5, fontWeight: 500, lineHeight: 1.3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {e.titulo}
                      </span>
                      <span style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>
                        {[e.hora, e.pessoas?.length ? e.pessoas.join(", ") : texto(CHAVE_TIPO[e.tipo])]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CartaoPainel>

          {/* Ocupação da equipe: a referência mostra as horas de reunião, foco e
              tempo livre do mês. Não existe API de ocupação no backend, então os
              números são de demonstração e a tela diz isso, como nos convites da
              Gestão. */}
          <CartaoPainel
            titulo={texto("calendario.ocupacao.titulo")}
            subtitulo={texto(MESES[Number(mesVisivel.slice(5, 7)) - 1])}
          >
            <span style={{ display: "block", marginTop: 6, fontSize: 11.5, color: "var(--mb-text-3)" }}>
              {texto("calendario.ocupacao.demo")}
            </span>
            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 10 }}>
              {OCUPACAO_DEMO.map((linha) => (
                <div key={linha.chave} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
                    <span style={{ fontSize: 12.5 }}>{texto(linha.chave)}</span>
                    <span style={{ fontSize: 12, color: "var(--mb-text-3)", fontVariantNumeric: "tabular-nums" }}>
                      {linha.horas} h
                    </span>
                  </span>
                  <span style={{ height: 6, borderRadius: 99, background: "var(--p-trilho, var(--mb-surface-3))", overflow: "hidden" }}>
                    <span
                      style={{
                        display: "block",
                        height: "100%",
                        width: `${linha.pct}%`,
                        background: linha.destaque ? "var(--mb-accent)" : "var(--mb-text-3)",
                      }}
                    />
                  </span>
                </div>
              ))}
            </div>
          </CartaoPainel>

          <CartaoPainel titulo={texto("calendario.prazos.titulo")} subtitulo={texto("calendario.prazos.nota")}>
            {prazosDoMes.length === 0 ? (
              <div style={{ padding: "18px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                {texto("calendario.prazos.vazio")}
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
                {prazosDoMes.map((e) => (
                  <div key={e.id} style={{ display: "grid", gridTemplateColumns: "34px minmax(0, 1fr) auto", alignItems: "center", gap: 10 }}>
                    <span style={{ display: "flex", flexDirection: "column", alignItems: "center", lineHeight: 1.1 }}>
                      <span style={{ fontSize: 10.5, color: "var(--mb-text-3)", textTransform: "uppercase" }}>
                        {formatarComFormato(`${e.data}T12:00:00`, { month: "short" }).replace(/\.$/, "")}
                      </span>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{e.data.slice(8)}</span>
                    </span>
                    <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {e.titulo}
                      </span>
                      <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>{texto(CHAVE_TIPO[e.tipo])}</span>
                    </span>
                    <span style={{ fontSize: 11.5, color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>
                      {(() => {
                        const n = diasAte(e.data);
                        if (n < 0) return texto("calendario.prazos.atrasado", undefined, { n: Math.abs(n) });
                        if (n === 0) return texto("calendario.prazos.hoje");
                        if (n === 1) return texto("calendario.prazos.emDia");
                        return texto("calendario.prazos.emDias", undefined, { n });
                      })()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CartaoPainel>
          </div>
        </>
      ) : null}

      {visao === "semana" ? (
        // A semana fala a mesma lingua da grade do mes: um cartao so, cabecalho
        // dos dias em fundo proprio, numero no circulo de hoje e cada evento
        // como barra de 16px com a cor do tipo.
        <Card style={{ padding: 0, overflow: "hidden" }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(7, minmax(0, 1fr))",
              background: "var(--mb-surface-2)",
              borderBottom: "1px solid var(--mb-border)",
            }}
          >
            {semanaSelecionada.map((d, i) => {
              const chave = chaveDia(d);
              const ehHoje = chave === hoje;
              return (
                <div
                  key={`topo-${chave}`}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "8px 10px",
                    borderRight: i === 6 ? "none" : "1px solid var(--mb-border)",
                  }}
                >
                  <span
                    style={{
                      fontSize: 11.5,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: ehHoje ? "var(--mb-text-2)" : "var(--mb-text-3)",
                    }}
                  >
                    {texto(DIAS[d.getDay()] as ChaveSemVariaveis)}
                  </span>
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: ehHoje ? 600 : 500,
                      color: ehHoje ? "#fff" : "var(--mb-text-2)",
                      background: ehHoje ? "var(--mb-accent)" : "transparent",
                      width: 20,
                      height: 20,
                      borderRadius: 999,
                      display: "grid",
                      placeItems: "center",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {d.getDate()}
                  </span>
                </div>
              );
            })}
          </div>

          <div ref={semanaRef} style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
            {semanaSelecionada.map((d, i) => {
              const chave = chaveDia(d);
              const lista = porDia.get(chave) ?? [];
              const selecionado = chave === diaSelecionado;
              return (
                <div
                  key={chave}
                  data-dia={chave}
                  className="mb-calendario-dia"
                  role="button"
                  aria-pressed={selecionado}
                  /* Mesmo caminho do mês: só o dia escolhido entra na ordem do
                     Tab e as setas andam dentro da semana (#170). */
                  tabIndex={selecionado ? 0 : -1}
                  onKeyDown={(evento) => aoTeclarNaSemana(evento, i, chave)}
                  onClick={() => setDiaSelecionado(chave)}
                  style={{
                    minHeight: 150,
                    padding: "8px 7px",
                    borderRight: i === 6 ? "none" : "1px solid var(--mb-border)",
                    background: selecionado ? "var(--mb-surface-2)" : "transparent",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    gap: 3,
                    minWidth: 0,
                  }}
                >
                  {/* O número do dia não aparece na coluna da semana (só a
                      data no cabeçalho), então ele entra para quem ouve: sem
                      isso a célula era um botão chamado só "2 eventos". */}
                  <span style={SO_LEITOR}>{d.getDate()}</span>
                  <span style={SO_LEITOR}>
                    {textoPlural("contagem.eventosNoDia", idiomaEmUso(), lista.length)}
                  </span>
                  {lista.length === 0 ? (
                    <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>—</span>
                  ) : (
                    lista.slice(0, 6).map((e) => (
                      <span
                        key={e.id}
                        title={e.hora ? `${e.hora} ${e.titulo}` : e.titulo}
                        style={{
                          fontSize: 12,
                          lineHeight: "16px",
                          padding: "1px 6px",
                          borderRadius: 5,
                          background: "var(--mb-accent-tint)",
                          color: "var(--mb-accent-ink)",
                          borderLeft: `2px solid ${COR_TIPO[e.tipo]}`,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          minWidth: 0,
                        }}
                      >
                        {e.hora ? `${e.hora} ` : ""}
                        {e.titulo}
                      </span>
                    ))
                  )}
                  {lista.length > 6 ? (
                    <span style={{ fontSize: 11.5, color: "var(--mb-text-3)", paddingLeft: 7 }}>
                      {texto("calendario.maisEventos", undefined, { n: lista.length - 6 })}
                    </span>
                  ) : null}
                </div>
              );
            })}
          </div>
        </Card>
      ) : null}

      {/* Agenda como lista de verdade, não uma pilha de `div`: o leitor de
          tela anuncia quantos dias e quantos itens há (#170/#171). */}
      {visao === "agenda" ? (
        <Card titulo={texto("calendario.visao.agenda")} subtitulo={texto("calendario.agendaNota")}>
          {agenda.length === 0 ? (
            <div style={{ padding: "18px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
              {texto("calendario.agenda.vazio")}
            </div>
          ) : (
            <div role="list" aria-label={texto("calendario.visao.agenda")} style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 4 }}>
              {agendaPorDia.map(([chave, lista]) => (
                <div
                  key={chave}
                  role="listitem"
                  style={{ display: "grid", gridTemplateColumns: "168px minmax(0, 1fr)", gap: 14, alignItems: "start" }}
                >
                  <span
                    style={{
                      fontSize: 12.5,
                      fontWeight: 600,
                      paddingTop: 3,
                      color: chave === hoje ? "var(--mb-accent)" : "var(--mb-text-2)",
                    }}
                  >
                    {rotuloDia(chave)}
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                    {lista.map((e) => (
                      <span
                        key={e.id}
                        style={{ display: "grid", gridTemplateColumns: "44px minmax(0, 1fr)", alignItems: "center", gap: 10 }}
                      >
                        <span style={{ fontSize: 12, color: "var(--mb-text-3)", fontVariantNumeric: "tabular-nums" }}>
                          {e.hora ?? "—"}
                        </span>
                        <span style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0 }}>
                          <span
                            style={{
                              fontSize: 12,
                              lineHeight: "16px",
                              padding: "1px 6px",
                              borderRadius: 5,
                              background: "var(--mb-accent-tint)",
                              color: "var(--mb-accent-ink)",
                              borderLeft: `2px solid ${COR_TIPO[e.tipo]}`,
                              whiteSpace: "nowrap",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              minWidth: 0,
                              maxWidth: "100%",
                            }}
                          >
                            {e.titulo}
                          </span>
                          <span style={{ fontSize: 11.5, color: "var(--mb-text-3)", whiteSpace: "nowrap" }}>
                            {texto(CHAVE_TIPO[e.tipo])}
                          </span>
                        </span>
                      </span>
                    ))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      ) : null}
      </ConteudoDaTela>
    </div>
  );
}
