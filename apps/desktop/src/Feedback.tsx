import { useMemo, useState } from "react";
import { Button, Card, IconButton, Menu, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";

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
};

export type AcessoFeedback = {
  id: string;
  nome: string;
  temAcesso: boolean;
};

export type FeedbackProps = {
  relatos?: Relato[];
  acessos?: AcessoFeedback[];
  resolvidosNoMes?: number;
  aoNovoRelato?: () => void;
  aoGerenciarAcesso?: () => void;
};

const RELATOS_DEMO: Relato[] = [
  { id: "r1", titulo: "Salvar não responde em Tarefas", tipo: "bug", estado: "aberto", prioridade: "alta", autor: "L. Prado", quando: "há 3h" },
  { id: "r2", titulo: "Filtro de período volta ao mês", tipo: "bug", estado: "analise", prioridade: "media", autor: "B. Costa", quando: "há 1 dia" },
  { id: "r3", titulo: "Exportar relatório em CSV além de PDF", tipo: "sugestao", estado: "aberto", prioridade: "media", autor: "C. Nogueira", quando: "há 2 dias" },
  { id: "r4", titulo: "Atalho de teclado para criar tarefa", tipo: "sugestao", estado: "analise", prioridade: "baixa", autor: "A. Ribeiro", quando: "há 4 dias" },
  { id: "r5", titulo: "Notificação duplicada ao mencionar", tipo: "bug", estado: "resolvido", prioridade: "alta", autor: "M. Duarte", quando: "há 1 semana" },
  { id: "r6", titulo: "Modo compacto nas listas longas", tipo: "sugestao", estado: "resolvido", prioridade: "baixa", autor: "L. Prado", quando: "há 2 semanas" },
];

const ACESSOS_DEMO: AcessoFeedback[] = [
  { id: "a1", nome: "Ana Ribeiro", temAcesso: true },
  { id: "a2", nome: "Bruno Costa", temAcesso: true },
  { id: "a3", nome: "Carla Nogueira", temAcesso: true },
  { id: "a4", nome: "Lucas Prado", temAcesso: false },
];

const CHAVE_TIPO: Record<TipoRelato, ChaveSemVariaveis> = {
  bug: "feedback.tipo.bug",
  sugestao: "feedback.tipo.sugestao",
};

const CHAVE_ESTADO: Record<EstadoRelato, ChaveSemVariaveis> = {
  aberto: "feedback.estado.aberto",
  analise: "feedback.estado.analise",
  resolvido: "feedback.estado.resolvido",
};

const CHAVE_PRIORIDADE: Record<Prioridade, ChaveSemVariaveis> = {
  alta: "feedback.prioridade.alta",
  media: "feedback.prioridade.media",
  baixa: "feedback.prioridade.baixa",
};

function corEstado(e: EstadoRelato): string {
  if (e === "aberto") return "var(--mb-danger)";
  if (e === "analise") return "var(--mb-accent)";
  return "var(--mb-text-3)";
}

function IconeMais() {
  return (
    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function IconeTresPontos() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  );
}

export function Feedback({
  relatos = RELATOS_DEMO,
  acessos = ACESSOS_DEMO,
  resolvidosNoMes = 7,
  aoNovoRelato,
  aoGerenciarAcesso,
}: FeedbackProps) {
  const [tipo, setTipo] = useState<TipoRelato | "todos">("todos");

  const visiveis = useMemo(
    () => (tipo === "todos" ? relatos : relatos.filter((r) => r.tipo === tipo)),
    [relatos, tipo],
  );

  const bugs = relatos.filter((r) => r.tipo === "bug").length;
  const sugestoes = relatos.filter((r) => r.tipo === "sugestao").length;
  const abertos = relatos.filter((r) => r.estado !== "resolvido").length;

  const porEstado = useMemo(() => {
    const mapa: Record<EstadoRelato, number> = { aberto: 0, analise: 0, resolvido: 0 };
    for (const r of relatos) mapa[r.estado] += 1;
    return (["aberto", "analise", "resolvido"] as EstadoRelato[]).map((e) => ({ id: e, estado: e, total: mapa[e] }));
  }, [relatos]);

  const colunas: Coluna<Relato>[] = [
    {
      chave: "titulo",
      titulo: texto("feedback.coluna.relato"),
      largura: "44%",
      render: (r) => (
        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ fontWeight: 500 }}>{r.titulo}</span>
          <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>
            {texto(CHAVE_TIPO[r.tipo])} · {r.autor} · {r.quando}
          </span>
        </span>
      ),
    },
    {
      chave: "prioridade",
      titulo: texto("feedback.coluna.prioridade"),
      largura: "16%",
      render: (r) => (
        <span style={{ fontSize: 12.5, color: r.prioridade === "alta" ? "var(--mb-text)" : "var(--mb-text-2)" }}>
          {texto(CHAVE_PRIORIDADE[r.prioridade])}
        </span>
      ),
    },
    {
      chave: "estado",
      titulo: texto("feedback.coluna.estado"),
      render: (r) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: corEstado(r.estado), flex: "0 0 auto" }} aria-hidden="true" />
          {texto(CHAVE_ESTADO[r.estado])}
        </span>
      ),
    },
  ];

  const colunasEstado: Coluna<{ id: string; estado: EstadoRelato; total: number }>[] = [
    {
      chave: "estado",
      titulo: texto("feedback.coluna.estado"),
      render: (e) => <span>{texto(CHAVE_ESTADO[e.estado])}</span>,
    },
    {
      chave: "total",
      titulo: texto("feedback.coluna.total"),
      largura: 80,
      alinhar: "direita",
      comparar: (a, b) => a.total - b.total,
      render: (e) => <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--mb-text-2)" }}>{e.total}</span>,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>{texto("feedback.titulo")}</h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("feedback.resumo", "pt", { a: abertos, b: bugs, s: sugestoes })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeMais />} onClick={aoNovoRelato ?? (() => undefined)}>
            {texto("feedback.novo")}
          </Button>
          <Menu
            rotulo={texto("feedback.acoes")}
            itens={[
              { rotulo: texto("feedback.acesso"), onSelect: aoGerenciarAcesso ?? (() => undefined) },
              { rotulo: texto("feedback.exportar"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("feedback.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
        <Card variante="kpi" titulo={texto("feedback.kpi.abertos")} subtitulo={texto("feedback.kpi.abertosNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{abertos}</span>
        </Card>
        <Card variante="kpi" titulo={texto("feedback.kpi.bugs")} subtitulo={texto("feedback.kpi.bugsNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{bugs}</span>
        </Card>
        <Card variante="kpi" titulo={texto("feedback.kpi.sugestoes")} subtitulo={texto("feedback.kpi.sugestoesNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{sugestoes}</span>
        </Card>
        <Card variante="kpi" titulo={texto("feedback.kpi.resolvidos")} subtitulo={texto("feedback.kpi.resolvidosNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>{resolvidosNoMes}</span>
        </Card>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, flexWrap: "wrap" }}>
        <Button tamanho="sm" variante={tipo === "todos" ? "primaria" : "secundaria"} onClick={() => setTipo("todos")}>
          {texto("feedback.filtro.todos")}
        </Button>
        {(["bug", "sugestao"] as TipoRelato[]).map((t) => (
          <Button key={t} tamanho="sm" variante={tipo === t ? "primaria" : "secundaria"} onClick={() => setTipo(t)}>
            {texto(CHAVE_TIPO[t])}
          </Button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.6fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <Card titulo={texto("feedback.lista.titulo")} subtitulo={texto("feedback.lista.nota", "pt", { n: visiveis.length })}>
          {visiveis.length === 0 ? (
            <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
              {texto("feedback.vazio")}
            </div>
          ) : (
            <Table rotulo={texto("feedback.lista.titulo")} colunas={colunas} linhas={visiveis} chave={(r) => r.id} />
          )}
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Card titulo={texto("feedback.estado.titulo")} subtitulo={texto("feedback.estado.nota")}>
            <Table rotulo={texto("feedback.estado.titulo")} colunas={colunasEstado} linhas={porEstado} chave={(e) => e.id} />
          </Card>

          <Card titulo={texto("feedback.acesso.titulo")} subtitulo={texto("feedback.acesso.nota")}>
            <div style={{ display: "flex", flexDirection: "column" }}>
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
          </Card>
        </div>
      </div>
    </div>
  );
}
