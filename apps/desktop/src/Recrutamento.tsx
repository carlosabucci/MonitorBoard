import { useMemo, useState } from "react";
import { Button, Card, IconButton, Menu, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";

/**
 * Recrutamento — a tela refeita com os primitivos do kit.
 *
 * A tela antiga era uma análise de equipe com quatro abas (visão, gaps,
 * membros, relatório), e a aba de membros repetia a tela de Equipe. Agora ela
 * faz o que o nome promete e o que faltava: mostra o buraco de headcount por
 * área e as vagas que estão em processo, lado a lado.
 *
 * Recebe os números por prop; quem busca é o App.
 */

export type Severidade = "alta" | "media" | "baixa";

export type AreaEquipe = {
  id: string;
  area: string;
  hoje: number;
  necessario: number;
  severidade: Severidade;
};

export type EtapaVaga = "aberta" | "triagem" | "entrevista" | "proposta";

export type Vaga = {
  id: string;
  titulo: string;
  area: string;
  etapa: EtapaVaga;
  candidatos: number;
  diasAberta: number;
};

export type Entrevista = {
  id: string;
  candidato: string;
  vaga: string;
  quando: string;
  entrevistador: string;
};

export type RecrutamentoProps = {
  areas?: AreaEquipe[];
  vagas?: Vaga[];
  entrevistas?: Entrevista[];
  tempoMedioDias?: number;
  aoAbrirVaga?: () => void;
};

const AREAS_DEMO: AreaEquipe[] = [
  { id: "a1", area: "Engenharia", hoje: 6, necessario: 9, severidade: "alta" },
  { id: "a2", area: "Produto", hoje: 3, necessario: 4, severidade: "media" },
  { id: "a3", area: "Design", hoje: 2, necessario: 3, severidade: "media" },
  { id: "a4", area: "Pessoas", hoje: 1, necessario: 2, severidade: "baixa" },
  { id: "a5", area: "Financeiro", hoje: 2, necessario: 2, severidade: "baixa" },
];

const VAGAS_DEMO: Vaga[] = [
  { id: "v1", titulo: "Engenheiro(a) sênior", area: "Engenharia", etapa: "entrevista", candidatos: 8, diasAberta: 21 },
  { id: "v2", titulo: "Engenheiro(a) pleno", area: "Engenharia", etapa: "triagem", candidatos: 14, diasAberta: 9 },
  { id: "v3", titulo: "Designer de produto", area: "Design", etapa: "proposta", candidatos: 3, diasAberta: 34 },
  { id: "v4", titulo: "Analista de pessoas", area: "Pessoas", etapa: "aberta", candidatos: 0, diasAberta: 2 },
];

const ENTREVISTAS_DEMO: Entrevista[] = [
  { id: "e1", candidato: "A. Ribeiro", vaga: "Engenheiro(a) sênior", quando: "Hoje, 14:00", entrevistador: "M. Duarte" },
  { id: "e2", candidato: "B. Costa", vaga: "Engenheiro(a) pleno", quando: "Amanhã, 10:30", entrevistador: "M. Duarte" },
  { id: "e3", candidato: "C. Nogueira", vaga: "Designer de produto", quando: "Amanhã, 16:00", entrevistador: "L. Prado" },
];

const CHAVE_SEVERIDADE: Record<Severidade, ChaveSemVariaveis> = {
  alta: "recrutamento.severidade.alta",
  media: "recrutamento.severidade.media",
  baixa: "recrutamento.severidade.baixa",
};

const COR_SEVERIDADE: Record<Severidade, string> = {
  alta: "#b54708",
  media: "var(--mb-text-2)",
  baixa: "var(--mb-text-3)",
};

const CHAVE_ETAPA: Record<EtapaVaga, ChaveSemVariaveis> = {
  aberta: "recrutamento.etapa.aberta",
  triagem: "recrutamento.etapa.triagem",
  entrevista: "recrutamento.etapa.entrevista",
  proposta: "recrutamento.etapa.proposta",
};

const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

const IconeMais = () => (
  <svg viewBox="0 0 12 12" aria-hidden="true">
    <path d="M6 2v8M2 6h8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

export function Recrutamento({
  areas = AREAS_DEMO,
  vagas = VAGAS_DEMO,
  entrevistas = ENTREVISTAS_DEMO,
  tempoMedioDias = 28,
  aoAbrirVaga,
}: RecrutamentoProps) {
  const [etapa, setEtapa] = useState<EtapaVaga | "todas">("todas");

  const hoje = areas.reduce((soma, a) => soma + a.hoje, 0);
  const necessario = areas.reduce((soma, a) => soma + a.necessario, 0);
  const gap = necessario - hoje;

  const vagasVisiveis = useMemo(
    () => (etapa === "todas" ? vagas : vagas.filter((v) => v.etapa === etapa)),
    [vagas, etapa],
  );

  const colunasAreas: Coluna<AreaEquipe>[] = [
    {
      chave: "area",
      titulo: texto("recrutamento.coluna.area"),
      largura: "34%",
      comparar: (a, b) => a.area.localeCompare(b.area, "pt-BR"),
      render: (a) => <span style={{ fontWeight: 500 }}>{a.area}</span>,
    },
    {
      chave: "hoje",
      titulo: texto("recrutamento.coluna.hoje"),
      largura: 100,
      alinhar: "direita",
      comparar: (a, b) => a.hoje - b.hoje,
      render: (a) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{a.hoje}</span>,
    },
    {
      chave: "necessario",
      titulo: texto("recrutamento.coluna.necessario"),
      largura: 116,
      alinhar: "direita",
      comparar: (a, b) => a.necessario - b.necessario,
      render: (a) => (
        <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--mb-text-2)" }}>{a.necessario}</span>
      ),
    },
    {
      chave: "gap",
      titulo: texto("recrutamento.coluna.gap"),
      largura: 90,
      alinhar: "direita",
      comparar: (a, b) => a.necessario - a.hoje - (b.necessario - b.hoje),
      render: (a) => {
        const falta = a.necessario - a.hoje;
        return (
          <span
            style={{
              fontVariantNumeric: "tabular-nums",
              fontWeight: falta > 0 ? 600 : 400,
              color: falta > 0 ? COR_SEVERIDADE[a.severidade] : "var(--mb-text-3)",
            }}
          >
            {falta > 0 ? `+${falta}` : "—"}
          </span>
        );
      },
    },
    {
      chave: "severidade",
      titulo: texto("recrutamento.coluna.severidade"),
      largura: 130,
      render: (a) => (
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5 }}>
          <span
            style={{ width: 6, height: 6, borderRadius: 999, background: COR_SEVERIDADE[a.severidade], flex: "0 0 auto" }}
            aria-hidden="true"
          />
          {texto(CHAVE_SEVERIDADE[a.severidade])}
        </span>
      ),
    },
  ];

  const colunasVagas: Coluna<Vaga>[] = [
    {
      chave: "titulo",
      titulo: texto("recrutamento.coluna.vaga"),
      largura: "34%",
      comparar: (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"),
      render: (v) => (
        <span style={{ display: "flex", flexDirection: "column", lineHeight: 1.3 }}>
          <span style={{ fontWeight: 500 }}>{v.titulo}</span>
          <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{v.area}</span>
        </span>
      ),
    },
    {
      chave: "etapa",
      titulo: texto("recrutamento.coluna.etapa"),
      largura: 140,
      render: (v) => <span style={{ color: "var(--mb-text-2)" }}>{texto(CHAVE_ETAPA[v.etapa])}</span>,
    },
    {
      chave: "candidatos",
      titulo: texto("recrutamento.coluna.candidatos"),
      largura: 120,
      alinhar: "direita",
      comparar: (a, b) => a.candidatos - b.candidatos,
      render: (v) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{v.candidatos}</span>,
    },
    {
      chave: "dias",
      titulo: texto("recrutamento.coluna.dias"),
      largura: 120,
      alinhar: "direita",
      comparar: (a, b) => a.diasAberta - b.diasAberta,
      render: (v) => (
        <span
          style={{
            fontVariantNumeric: "tabular-nums",
            color: v.diasAberta > tempoMedioDias ? "#b54708" : "var(--mb-text-2)",
          }}
        >
          {v.diasAberta}
        </span>
      ),
    },
  ];

  const colunasEntrevistas: Coluna<Entrevista>[] = [
    {
      chave: "candidato",
      titulo: texto("recrutamento.coluna.candidato"),
      largura: "24%",
      render: (e) => <span style={{ fontWeight: 500 }}>{e.candidato}</span>,
    },
    {
      chave: "vaga",
      titulo: texto("recrutamento.coluna.vaga"),
      largura: "30%",
      render: (e) => <span>{e.vaga}</span>,
    },
    {
      chave: "quando",
      titulo: texto("recrutamento.coluna.quando"),
      largura: "24%",
      render: (e) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{e.quando}</span>,
    },
    {
      chave: "entrevistador",
      titulo: texto("recrutamento.coluna.entrevistador"),
      render: (e) => <span style={{ color: "var(--mb-text-2)" }}>{e.entrevistador}</span>,
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>
            {texto("recrutamento.titulo")}
          </h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("recrutamento.resumo", "pt", { vagas: vagas.length, gap, areas: areas.length })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeMais />} onClick={aoAbrirVaga}>
            {texto("recrutamento.abrirVaga")}
          </Button>
          <Menu
            rotulo={texto("recrutamento.acoes")}
            itens={[
              { rotulo: texto("recrutamento.relatorio"), onSelect: () => undefined },
              { rotulo: texto("recrutamento.exportar"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("recrutamento.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
        <Card variante="kpi" titulo={texto("recrutamento.kpi.hoje")} subtitulo={texto("recrutamento.kpi.hojeNota")}>
          {hoje}
        </Card>
        <Card variante="kpi" titulo={texto("recrutamento.kpi.necessario")} subtitulo={texto("recrutamento.kpi.necessarioNota")}>
          {necessario}
        </Card>
        <Card variante="kpi" titulo={texto("recrutamento.kpi.gap")} subtitulo={texto("recrutamento.kpi.gapNota")}>
          {gap > 0 ? `+${gap}` : "—"}
        </Card>
        <Card variante="kpi" titulo={texto("recrutamento.kpi.tempo")} subtitulo={texto("recrutamento.kpi.tempoNota")}>
          {texto("recrutamento.dias", "pt", { n: tempoMedioDias })}
        </Card>
      </div>

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 6, flexWrap: "wrap" }}>
        <Button tamanho="sm" variante={etapa === "todas" ? "primaria" : "secundaria"} onClick={() => setEtapa("todas")}>
          {texto("recrutamento.filtro.todas")}
        </Button>
        {(["aberta", "triagem", "entrevista", "proposta"] as EtapaVaga[]).map((e) => (
          <Button key={e} tamanho="sm" variante={etapa === e ? "primaria" : "secundaria"} onClick={() => setEtapa(e)}>
            {texto(CHAVE_ETAPA[e])}
          </Button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <Card titulo={texto("recrutamento.areas.titulo")} subtitulo={texto("recrutamento.areas.nota")}>
          <Table rotulo={texto("recrutamento.areas.titulo")} colunas={colunasAreas} linhas={areas} chave={(a) => a.id} />
        </Card>

        <Card
          titulo={texto("recrutamento.vagas.titulo")}
          subtitulo={texto("recrutamento.vagas.nota", "pt", { n: vagasVisiveis.length })}
        >
            {vagasVisiveis.length === 0 ? (
              <div style={{ padding: "24px 0", textAlign: "center", fontSize: 13, color: "var(--mb-text-3)" }}>
                {texto("recrutamento.vazio")}
              </div>
            ) : (
              <Table
                rotulo={texto("recrutamento.vagas.titulo")}
                colunas={colunasVagas}
                linhas={vagasVisiveis}
                chave={(v) => v.id}
              />
            )}
        </Card>
      </div>

      <Card
        titulo={texto("recrutamento.entrevistas.titulo")}
        subtitulo={texto("recrutamento.entrevistas.nota", "pt", { n: entrevistas.length })}
      >
        <Table
          rotulo={texto("recrutamento.entrevistas.titulo")}
          colunas={colunasEntrevistas}
          linhas={entrevistas}
          chave={(e) => e.id}
        />
      </Card>
    </div>
  );
}
