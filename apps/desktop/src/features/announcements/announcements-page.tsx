import { useMemo, useState } from "react";
import { Button, Card, IconButton, Menu, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "../../i18n";

/**
 * Comunicados — a tela que antes era um cartão "em breve".
 *
 * A tela antiga só dizia "Comunicados em desenvolvimento": um ícone, um selo
 * "em breve" e nada mais. O modelo da API já existia (título, corpo, autor,
 * data, fixado, etiqueta), então a tela passa a existir de verdade: o que foi
 * publicado, o que ainda é rascunho, quanto cada comunicado foi lido e quem
 * ainda não leu.
 *
 * Os dados vêm por prop; a ligação com `fetchAnnouncements` entra na #286.
 */

export type EstadoComunicado = "publicado" | "agendado" | "rascunho";

export type Comunicado = {
  id: string;
  titulo: string;
  autor: string;
  area: string;
  etiqueta: string;
  estado: EstadoComunicado;
  quando: string;
  leitura: number;
  fixado: boolean;
};

export type EtiquetaUso = {
  id: string;
  etiqueta: string;
  comunicados: number;
};

export type LeituraArea = {
  id: string;
  area: string;
  pessoas: number;
  lidos: number;
};

export type ComunicadosProps = {
  comunicados?: Comunicado[];
  leituraPorArea?: LeituraArea[];
  etiquetas?: EtiquetaUso[];
  leituraMedia?: number;
  aoCriar?: () => void;
};

const COMUNICADOS_DEMO: Comunicado[] = [
  {
    id: "c1",
    titulo: "Novo ciclo de avaliação",
    autor: "M. Duarte",
    area: "Pessoas",
    etiqueta: "Processo",
    estado: "publicado",
    quando: "há 2 dias",
    leitura: 92,
    fixado: true,
  },
  {
    id: "c2",
    titulo: "Horário de fechamento do mês",
    autor: "L. Prado",
    area: "Financeiro",
    etiqueta: "Financeiro",
    estado: "publicado",
    quando: "há 4 dias",
    leitura: 78,
    fixado: false,
  },
  {
    id: "c3",
    titulo: "Férias coletivas e o plantão",
    autor: "M. Duarte",
    area: "Pessoas",
    etiqueta: "Férias",
    estado: "publicado",
    quando: "há 1 semana",
    leitura: 100,
    fixado: false,
  },
  {
    id: "c4",
    titulo: "Resultado do trimestre",
    autor: "C. Nogueira",
    area: "Produto",
    etiqueta: "Resultados",
    estado: "publicado",
    quando: "há 2 semanas",
    leitura: 64,
    fixado: false,
  },
  {
    id: "c5",
    titulo: "Novo plano de saúde",
    autor: "M. Duarte",
    area: "Pessoas",
    etiqueta: "Benefícios",
    estado: "agendado",
    quando: "em 3 dias",
    leitura: 0,
    fixado: false,
  },
  {
    id: "c6",
    titulo: "Retrospectiva do ano",
    autor: "A. Ribeiro",
    area: "Engenharia",
    etiqueta: "Cultura",
    estado: "rascunho",
    quando: "editado ontem",
    leitura: 0,
    fixado: false,
  },
];

const ETIQUETAS_DEMO: EtiquetaUso[] = [
  { id: "e1", etiqueta: "Processo", comunicados: 4 },
  { id: "e2", etiqueta: "Benefícios", comunicados: 3 },
  { id: "e3", etiqueta: "Resultados", comunicados: 2 },
  { id: "e4", etiqueta: "Cultura", comunicados: 2 },
];

const LEITURA_DEMO: LeituraArea[] = [
  { id: "l1", area: "Engenharia", pessoas: 6, lidos: 5 },
  { id: "l2", area: "Produto", pessoas: 3, lidos: 3 },
  { id: "l3", area: "Design", pessoas: 2, lidos: 1 },
  { id: "l4", area: "Pessoas", pessoas: 1, lidos: 1 },
  { id: "l5", area: "Financeiro", pessoas: 2, lidos: 2 },
];

const CHAVE_ESTADO: Record<EstadoComunicado, ChaveSemVariaveis> = {
  publicado: "comunicados.estado.publicado",
  agendado: "comunicados.estado.agendado",
  rascunho: "comunicados.estado.rascunho",
};

function corEstado(estado: EstadoComunicado): string {
  if (estado === "publicado") return "var(--mb-accent)";
  if (estado === "agendado") return "var(--mb-danger)";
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

export function AnnouncementsPage({
  comunicados = COMUNICADOS_DEMO,
  leituraPorArea = LEITURA_DEMO,
  etiquetas = ETIQUETAS_DEMO,
  leituraMedia = 78,
  aoCriar,
}: ComunicadosProps) {
  const [estado, setEstado] = useState<EstadoComunicado | "todos">("todos");

  const visiveis = useMemo(
    () => (estado === "todos" ? comunicados : comunicados.filter((c) => c.estado === estado)),
    [comunicados, estado],
  );

  const publicados = comunicados.filter((c) => c.estado === "publicado").length;
  const rascunhos = comunicados.filter((c) => c.estado === "rascunho").length;
  const fixados = comunicados.filter((c) => c.fixado).length;

  const colunas: Coluna<Comunicado>[] = [
    {
      chave: "titulo",
      titulo: texto("comunicados.coluna.comunicado"),
      largura: "46%",
      render: (c) => (
        <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {c.fixado ? (
              <span
                style={{ width: 5, height: 5, borderRadius: 999, background: "var(--mb-accent)", flex: "0 0 auto" }}
                aria-label={texto("comunicados.fixado")}
              />
            ) : null}
            <span style={{ fontWeight: 500 }}>{c.titulo}</span>
          </span>
          <span style={{ fontSize: 11.5, color: "var(--mb-text-3)" }}>
            {c.autor} · {c.area} · {c.etiqueta}
          </span>
        </span>
      ),
    },
    {
      chave: "estado",
      titulo: texto("comunicados.coluna.estado"),
      largura: "18%",
      render: (c) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
          <span style={{ width: 6, height: 6, borderRadius: 999, background: corEstado(c.estado), flex: "0 0 auto" }} aria-hidden="true" />
          {texto(CHAVE_ESTADO[c.estado])}
        </span>
      ),
    },
    {
      chave: "quando",
      titulo: texto("comunicados.coluna.quando"),
      largura: "22%",
      render: (c) => <span style={{ color: "var(--mb-text-2)" }}>{c.quando}</span>,
    },
    {
      chave: "leitura",
      titulo: texto("comunicados.coluna.leitura"),
      largura: 90,
      alinhar: "direita",
      comparar: (a, b) => a.leitura - b.leitura,
      render: (c) => (
        <span
          style={{
            fontVariantNumeric: "tabular-nums",
            color: c.leitura === 100 ? "var(--mb-text-2)" : "var(--mb-text)",
          }}
        >
          {c.estado === "publicado" && c.leitura >= 0 ? `${c.leitura}%` : "—"}
        </span>
      ),
    },
  ];

  const colunasLeitura: Coluna<LeituraArea>[] = [
    {
      chave: "area",
      titulo: texto("comunicados.coluna.area"),
      render: (l) => <span>{l.area}</span>,
    },
    {
      chave: "lidos",
      titulo: texto("comunicados.coluna.lidos"),
      largura: 110,
      alinhar: "direita",
      comparar: (a, b) => a.lidos / a.pessoas - b.lidos / b.pessoas,
      render: (l) => (
        <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--mb-text-2)" }}>
          {l.lidos} / {l.pessoas}
        </span>
      ),
    },
  ];

  const colunasEtiquetas: Coluna<EtiquetaUso>[] = [
    {
      chave: "etiqueta",
      titulo: texto("comunicados.coluna.etiqueta"),
      render: (e) => <span>{e.etiqueta}</span>,
    },
    {
      chave: "comunicados",
      titulo: texto("comunicados.coluna.qtd"),
      largura: 110,
      alinhar: "direita",
      comparar: (a, b) => a.comunicados - b.comunicados,
      render: (e) => <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--mb-text-2)" }}>{e.comunicados}</span>,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>
            {texto("comunicados.titulo")}
          </h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("comunicados.resumo", "pt", { p: publicados, r: rascunhos, f: fixados })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeMais />} onClick={aoCriar}>
            {texto("comunicados.novo")}
          </Button>
          <Menu
            rotulo={texto("comunicados.acoes")}
            itens={[
              { rotulo: texto("comunicados.exportar"), onSelect: () => undefined },
              { rotulo: texto("comunicados.modelos"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("comunicados.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
        <Card variante="kpi" titulo={texto("comunicados.kpi.publicados")} subtitulo={texto("comunicados.kpi.publicadosNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
            {publicados}
          </span>
        </Card>
        <Card variante="kpi" titulo={texto("comunicados.kpi.rascunhos")} subtitulo={texto("comunicados.kpi.rascunhosNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
            {rascunhos}
          </span>
        </Card>
        <Card variante="kpi" titulo={texto("comunicados.kpi.leitura")} subtitulo={texto("comunicados.kpi.leituraNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
            {leituraMedia}
            <span style={{ fontSize: 15, fontWeight: 400, color: "var(--mb-text-3)" }}> %</span>
          </span>
        </Card>
        <Card variante="kpi" titulo={texto("comunicados.kpi.fixados")} subtitulo={texto("comunicados.kpi.fixadosNota")}>
          <span style={{ fontSize: 26, fontWeight: 600, letterSpacing: "-0.03em", fontVariantNumeric: "tabular-nums" }}>
            {fixados}
          </span>
        </Card>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, flexWrap: "wrap" }}>
        <Button tamanho="sm" variante={estado === "todos" ? "primaria" : "secundaria"} onClick={() => setEstado("todos")}>
          {texto("comunicados.filtro.todos")}
        </Button>
        {(["publicado", "agendado", "rascunho"] as EstadoComunicado[]).map((e) => (
          <Button key={e} tamanho="sm" variante={estado === e ? "primaria" : "secundaria"} onClick={() => setEstado(e)}>
            {texto(CHAVE_ESTADO[e])}
          </Button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <Card
          titulo={texto("comunicados.lista.titulo")}
          subtitulo={texto("comunicados.lista.nota", "pt", { n: visiveis.length })}
        >
          {visiveis.length === 0 ? (
            <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
              {texto("comunicados.vazio")}
            </div>
          ) : (
            <Table rotulo={texto("comunicados.lista.titulo")} colunas={colunas} linhas={visiveis} chave={(c) => c.id} />
          )}
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Card titulo={texto("comunicados.leitura.titulo")} subtitulo={texto("comunicados.leitura.nota")}>
            <Table
              rotulo={texto("comunicados.leitura.titulo")}
              colunas={colunasLeitura}
              linhas={leituraPorArea}
              chave={(l) => l.id}
            />
          </Card>
          <Card titulo={texto("comunicados.etiquetas.titulo")} subtitulo={texto("comunicados.etiquetas.nota")}>
            <Table
              rotulo={texto("comunicados.etiquetas.titulo")}
              colunas={colunasEtiquetas}
              linhas={etiquetas}
              chave={(e) => e.id}
            />
          </Card>
        </div>
      </div>
    </div>
  );
}
