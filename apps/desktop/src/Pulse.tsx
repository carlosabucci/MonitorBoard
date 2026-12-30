import { useMemo, useState } from "react";
import { BarraFiltros, Button, CabecalhoPagina, Card, IconButton, Menu, Table, useToast } from "@monitorboard/ui-kit";
import { downloadConfiavel, exportarCsv } from "./csv";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";

/**
 * Pulse — a tela de reconhecimento e saúde da equipe refeita com os primitivos
 * do kit.
 *
 * A tela antiga tinha cinco abas (visão, reconhecimentos, equipe, eventos,
 * saúde) e a aba de equipe repetia a tela de Equipe. Agora é uma página só: os
 * reconhecimentos são o conteúdo, e quem recebeu mais, em que categoria e como
 * está a saúde ficam ao lado, visíveis sem trocar de aba.
 *
 * Os dados vêm por prop; a ligação com a API entra na #286.
 */

export type CategoriaKudos = "inovacao" | "colaboracao" | "lideranca" | "resultado" | "apoio" | "qualidade";

export type Kudos = {
  id: string;
  de: string;
  para: string;
  /** Vazio quando a API não tem a área do kudo. */
  area?: string;
  /** `null` quando o kudo vem da API: o schema não guarda categoria. */
  categoria: CategoriaKudos | null;
  mensagem: string;
  quando: string;
  /** `null` quando não existe reação registrada. */
  reacoes?: number | null;
};

export type TopReconhecido = {
  id: string;
  pessoa: string;
  /** Vazio quando a API não devolve a área da pessoa. */
  area?: string;
  kudos: number;
};

export type CategoriaMes = {
  categoria: CategoriaKudos;
  kudos: number;
};

export type PulseProps = {
  kudos?: Kudos[];
  /** `null` quando o banco não guarda categoria: a tela mostra "indisponível". */
  categoriasMes?: CategoriaMes[] | null;
  totalMes?: number;
  topReconhecidos?: TopReconhecido[];
  pessoasReconhecidas?: number;
  pessoasTotal?: number;
  /** `null` sem pesquisa de clima respondida. */
  saude?: number | null;
  /** `null` sem tabela de reação. */
  reacoesEnviadas?: number | null;
  aoDarKudos?: () => void;
  /** Diz na tela que o conteúdo é de demonstração. */
  demonstracao?: boolean;
};

const KUDOS_DEMO: Kudos[] = [
  {
    id: "k1",
    de: "A. Ribeiro",
    para: "M. Duarte",
    area: "Engenharia",
    categoria: "colaboracao",
    mensagem: "Ficou até tarde ajudando a fechar a migração do banco, sem ninguém pedir.",
    quando: "2h",
    reacoes: 5,
  },
  {
    id: "k2",
    de: "L. Prado",
    para: "B. Costa",
    area: "Design",
    categoria: "qualidade",
    mensagem: "Revisou o PR de acessibilidade e achou três problemas que passaram pelo lint.",
    quando: "5h",
    reacoes: 3,
  },
  {
    id: "k3",
    de: "M. Duarte",
    para: "C. Nogueira",
    area: "Produto",
    categoria: "inovacao",
    mensagem: "Propôs o corte de escopo que salvou o prazo do trimestre.",
    quando: "1d",
    reacoes: 7,
  },
  {
    id: "k4",
    de: "C. Nogueira",
    para: "A. Ribeiro",
    area: "Engenharia",
    categoria: "apoio",
    mensagem: "Cobriu a apresentação de resultados com um dia de aviso.",
    quando: "2d",
    reacoes: 2,
  },
];

const CATEGORIAS_MES_DEMO: CategoriaMes[] = [
  { categoria: "colaboracao", kudos: 8 },
  { categoria: "inovacao", kudos: 5 },
  { categoria: "qualidade", kudos: 4 },
  { categoria: "resultado", kudos: 3 },
  { categoria: "lideranca", kudos: 2 },
  { categoria: "apoio", kudos: 2 },
];

const TOP_DEMO: TopReconhecido[] = [
  { id: "t1", pessoa: "M. Duarte", area: "Engenharia", kudos: 6 },
  { id: "t2", pessoa: "C. Nogueira", area: "Produto", kudos: 5 },
  { id: "t3", pessoa: "A. Ribeiro", area: "Engenharia", kudos: 4 },
  { id: "t4", pessoa: "B. Costa", area: "Design", kudos: 3 },
  { id: "t5", pessoa: "L. Prado", area: "Design", kudos: 2 },
];

const CATEGORIAS: CategoriaKudos[] = ["inovacao", "colaboracao", "lideranca", "resultado", "apoio", "qualidade"];

const CHAVE_CATEGORIA: Record<CategoriaKudos, ChaveSemVariaveis> = {
  inovacao: "pulse.categoria.inovacao",
  colaboracao: "pulse.categoria.colaboracao",
  lideranca: "pulse.categoria.lideranca",
  resultado: "pulse.categoria.resultado",
  apoio: "pulse.categoria.apoio",
  qualidade: "pulse.categoria.qualidade",
};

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

function IconeCoracao() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

function Iniciais({ nome }: { nome: string }) {
  const iniciais = nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  return (
    <span
      style={{
        width: 26,
        height: 26,
        borderRadius: 999,
        background: "rgba(128,128,128,0.16)",
        color: "var(--mb-text-2)",
        fontSize: 11,
        fontWeight: 600,
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        flex: "0 0 auto",
      }}
      aria-hidden="true"
    >
      {iniciais}
    </span>
  );
}

export function Pulse({
  kudos = KUDOS_DEMO,
  categoriasMes = CATEGORIAS_MES_DEMO,
  totalMes = 24,
  topReconhecidos = TOP_DEMO,
  pessoasReconhecidas = 9,
  pessoasTotal = 14,
  saude = 82,
  reacoesEnviadas = 61,
  aoDarKudos,
  demonstracao: demonstracaoProp,
}: PulseProps) {
  const { show } = useToast();
  const [categoria, setCategoria] = useState<CategoriaKudos | "todas">("todas");

  // Sem lista de kudos vinda da API, a tela roda com o conteúdo de referência.
  // Nesse caso ela diz que é demonstração, como a Visão geral faz: número de
  // exemplo nunca aparece sem rótulo.
  const demonstracao = demonstracaoProp ?? kudos === KUDOS_DEMO;

  const visiveis = useMemo(
    () => (categoria === "todas" ? kudos : kudos.filter((k) => k.categoria === categoria)),
    [kudos, categoria],
  );

  const porCategoria = useMemo(
    // Sem categoria no banco a lista fica vazia: o card mostra "indisponível".
    () => (categoriasMes ?? []).map((c) => ({ id: c.categoria, categoria: c.categoria, kudos: c.kudos })),
    [categoriasMes],
  );

  const colunasTop: Coluna<TopReconhecido>[] = [
    {
      chave: "pessoa",
      titulo: texto("pulse.coluna.pessoa"),
      largura: "46%",
      render: (t) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <Iniciais nome={t.pessoa} />
          <span style={{ fontWeight: 500 }}>{t.pessoa}</span>
        </span>
      ),
    },
    {
      chave: "area",
      titulo: texto("pulse.coluna.area"),
      render: (t) => <span style={{ color: "var(--mb-text-2)" }}>{t.area || "—"}</span>,
    },
    {
      chave: "kudos",
      titulo: texto("pulse.coluna.kudos"),
      largura: 80,
      alinhar: "direita",
      comparar: (a, b) => a.kudos - b.kudos,
      render: (t) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{t.kudos}</span>,
    },
  ];

  const colunasCategoria: Coluna<{ id: string; categoria: CategoriaKudos; kudos: number }>[] = [
    {
      chave: "categoria",
      titulo: texto("pulse.coluna.categoria"),
      render: (c) => <span>{texto(CHAVE_CATEGORIA[c.categoria])}</span>,
    },
    {
      chave: "kudos",
      titulo: texto("pulse.coluna.kudos"),
      largura: 80,
      alinhar: "direita",
      comparar: (a, b) => a.kudos - b.kudos,
      render: (c) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{c.kudos}</span>,
    },
  ];

  // O arquivo leva o recorte da tela: o filtro de categoria vale aqui também.
  function exportarKudos() {
    if (!downloadConfiavel()) {
      show({ title: texto("exportar.indisponivel") });
      return;
    }
    const arquivo = exportarCsv(
      texto("pulse.titulo"),
      [
        { titulo: texto("pulse.coluna.de"), valor: (k: Kudos) => k.de },
        { titulo: texto("pulse.coluna.para"), valor: (k: Kudos) => k.para },
        { titulo: texto("pulse.coluna.categoria"), valor: (k: Kudos) => (k.categoria ? texto(CHAVE_CATEGORIA[k.categoria]) : "") },
        { titulo: texto("pulse.coluna.mensagem"), valor: (k: Kudos) => k.mensagem },
        { titulo: texto("pulse.coluna.quando"), valor: (k: Kudos) => k.quando },
      ],
      visiveis,
    );
    show({ title: texto("exportar.feito", undefined, { arquivo }) });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "0 22px 12px 21px" }}>
      <CabecalhoPagina
        titulo={texto("pulse.titulo")}
        subtitulo={
          <>
            {saude === null
              ? texto("pulse.resumo.semSaude", undefined, { n: totalMes, p: pessoasReconhecidas })
              : texto("pulse.resumo", undefined, { n: totalMes, p: pessoasReconhecidas, s: saude })}
            {demonstracao ? ` · ${texto("pulse.demonstracao")}` : null}
          </>
        }
        acoes={
          <>
            <Button variante="primaria" icone={<IconeMais />} onClick={aoDarKudos}>
              {texto("pulse.darKudos")}
            </Button>
            <Menu
              rotulo={texto("pulse.acoes")}
              itens={[
                { rotulo: texto("pulse.exportar"), onSelect: exportarKudos },
                { rotulo: texto("pulse.historico"), onSelect: () => undefined },
              ]}
              gatilho={(props) => <IconButton {...props} rotulo={texto("pulse.acoes")} icone={<IconeTresPontos />} />}
            />
          </>
        }
      />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
        <Card variante="kpi" titulo={texto("pulse.kpi.mes")} subtitulo={texto("pulse.kpi.mesNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
            {totalMes}
          </span>
        </Card>
        <Card variante="kpi" titulo={texto("pulse.kpi.pessoas")} subtitulo={texto("pulse.kpi.pessoasNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
            {pessoasReconhecidas}
            <span style={{ fontSize: 15, fontWeight: 400, color: "var(--mb-text-3)" }}> / {pessoasTotal}</span>
          </span>
        </Card>
        <Card
          variante="kpi"
          titulo={texto("pulse.kpi.saude")}
          subtitulo={saude === null ? texto("pulse.indisponivel") : texto("pulse.kpi.saudeNota")}
        >
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
            {saude ?? "—"}
            {saude === null ? null : <span style={{ fontSize: 15, fontWeight: 400, color: "var(--mb-text-3)" }}> / 100</span>}
          </span>
        </Card>
        <Card
          variante="kpi"
          titulo={texto("pulse.kpi.reacoes")}
          subtitulo={reacoesEnviadas === null ? texto("pulse.indisponivel") : texto("pulse.kpi.reacoesNota")}
        >
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
            {reacoesEnviadas ?? "—"}
          </span>
        </Card>
      </div>

      {/* Sem categoria no banco não há o que filtrar: a barra não aparece. */}
      {categoriasMes === null ? null : (
        <BarraFiltros
          filtros={
            <>
              <Button tamanho="sm" variante={categoria === "todas" ? "primaria" : "secundaria"} onClick={() => setCategoria("todas")}>
                {texto("pulse.filtro.todas")}
              </Button>
              {CATEGORIAS.map((c) => (
                <Button key={c} tamanho="sm" variante={categoria === c ? "primaria" : "secundaria"} onClick={() => setCategoria(c)}>
                  {texto(CHAVE_CATEGORIA[c])}
                </Button>
              ))}
            </>
          }
        />
      )}

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.35fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <Card titulo={texto("pulse.reconhecimentos.titulo")} subtitulo={texto("pulse.reconhecimentos.nota", undefined, { n: visiveis.length })}>
          {visiveis.length === 0 ? (
            <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
              {texto("pulse.vazio")}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column" }}>
              {visiveis.map((k, i) => (
                <div
                  key={k.id}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                    padding: "14px 0",
                    borderTop: i === 0 ? "none" : "1px solid var(--mb-border)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5 }}>
                    <Iniciais nome={k.de} />
                    <span style={{ fontWeight: 500 }}>{k.de}</span>
                    <span style={{ color: "var(--mb-text-3)" }}>→</span>
                    <span style={{ fontWeight: 500 }}>{k.para}</span>
                    {k.categoria ? (
                      <span
                        style={{
                          marginLeft: 4,
                          padding: "1px 7px",
                          borderRadius: 999,
                          border: "1px solid var(--mb-border)",
                          color: "var(--mb-text-2)",
                          fontSize: 11.5,
                        }}
                      >
                        {texto(CHAVE_CATEGORIA[k.categoria])}
                      </span>
                    ) : null}
                    <span style={{ marginLeft: "auto", color: "var(--mb-text-3)", fontVariantNumeric: "tabular-nums" }}>
                      {k.quando}
                    </span>
                  </div>
                  <div style={{ fontSize: 13, color: "var(--mb-text)", lineHeight: 1.5 }}>{k.mensagem}</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12, color: "var(--mb-text-3)" }}>
                    {k.reacoes == null ? null : (
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                        <IconeCoracao />
                        {k.reacoes}
                      </span>
                    )}
                    {k.reacoes != null && k.area ? <span>·</span> : null}
                    {k.area ? <span>{k.area}</span> : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Card titulo={texto("pulse.top.titulo")} subtitulo={texto("pulse.top.nota")}>
            <Table rotulo={texto("pulse.top.titulo")} colunas={colunasTop} linhas={topReconhecidos} chave={(t) => t.id} />
          </Card>
          <Card
            titulo={texto("pulse.categoria.titulo")}
            subtitulo={categoriasMes === null ? texto("pulse.indisponivel") : texto("pulse.categoria.nota")}
          >
            {categoriasMes === null ? (
              <div style={{ padding: "18px 0", fontSize: 12.5, color: "var(--mb-text-3)" }}>{texto("pulse.indisponivel")}</div>
            ) : (
              <Table
                rotulo={texto("pulse.categoria.titulo")}
                colunas={colunasCategoria}
                linhas={porCategoria}
                chave={(c) => c.id}
              />
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
