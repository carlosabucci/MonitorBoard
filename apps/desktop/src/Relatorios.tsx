import { useState } from "react";
import { Button, Card, IconButton, Menu, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "./i18n";

/**
 * Relatórios — a tela de relatórios refeita com os primitivos do kit.
 *
 * Antes: KPIs em cartões coloridos com ícone, gráfico desenhado à mão em cada
 * aba e uma tabela por pessoa com três estilos de número. Agora: período no
 * topo, quatro números, um gráfico de barras sóbrio e a tabela por pessoa.
 *
 * O gráfico é SVG puro: são oito barras, e uma biblioteca de gráficos custaria
 * mais em bundle do que este desenho custa em linhas.
 */

export type Periodo = "7" | "30" | "90";

export type PessoaRelatorio = {
  id: string;
  nome: string;
  concluidas: number;
  abertas: number;
  atrasadas: number;
};

export type RelatoriosProps = {
  periodo?: Periodo;
  semanas?: { rotulo: string; valor: number }[];
  pessoas?: PessoaRelatorio[];
  concluidas?: string;
  tempoMedio?: string;
  resposta?: string;
  entregues?: number;
};

const SEMANAS_DEMO = [
  { rotulo: "S1", valor: 12 },
  { rotulo: "S2", valor: 18 },
  { rotulo: "S3", valor: 9 },
  { rotulo: "S4", valor: 24 },
  { rotulo: "S5", valor: 21 },
  { rotulo: "S6", valor: 27 },
  { rotulo: "S7", valor: 16 },
  { rotulo: "S8", valor: 31 },
];

const PESSOAS_DEMO: PessoaRelatorio[] = [
  { id: "m1", nome: "Marina Prado", concluidas: 38, abertas: 6, atrasadas: 1 },
  { id: "m2", nome: "Rafael Nunes", concluidas: 31, abertas: 9, atrasadas: 2 },
  { id: "m3", nome: "Bia Ferraz", concluidas: 27, abertas: 4, atrasadas: 0 },
  { id: "m4", nome: "Lucas Campos", concluidas: 19, abertas: 7, atrasadas: 3 },
];

const IconeTresPontos = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.7" />
    <circle cx="12" cy="12" r="1.7" />
    <circle cx="19" cy="12" r="1.7" />
  </svg>
);

const IconeDownload = () => (
  <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
    <path d="M8 2v8m0 0 3-3m-3 3L5 7M3 13h10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

function GraficoBarras({ dados }: { dados: { rotulo: string; valor: number }[] }) {
  const maximo = Math.max(...dados.map((d) => d.valor), 1);
  const altura = 140;
  const larguraBarra = 34;
  const espaco = 18;
  const largura = dados.length * (larguraBarra + espaco) - espaco;

  return (
    <div style={{ display: "flex", gap: 10 }}>
      {/* eixo com o topo e a metade, para dar escala sem poluir */}
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          height: altura,
          fontSize: 11,
          color: "var(--mb-text-3)",
          textAlign: "right",
          minWidth: 22,
        }}
      >
        <span>{maximo}</span>
        <span>{Math.round(maximo / 2)}</span>
        <span>0</span>
      </div>

      <svg width={largura} height={altura + 20} role="img" aria-label={texto("relatorios.grafico.titulo")}>
        {[0, 0.5, 1].map((fracao) => (
          <line
            key={fracao}
            x1={0}
            x2={largura}
            y1={altura * fracao}
            y2={altura * fracao}
            stroke="var(--mb-border)"
            strokeWidth={1}
          />
        ))}
        {dados.map((d, i) => {
          const alturaBarra = Math.max(3, (d.valor / maximo) * (altura - 4));
          const x = i * (larguraBarra + espaco);
          return (
            <g key={d.rotulo}>
              <rect
                x={x}
                y={altura - alturaBarra}
                width={larguraBarra}
                height={alturaBarra}
                rx={4}
                fill="var(--mb-accent)"
                opacity={i === dados.length - 1 ? 1 : 0.55}
              />
              <text
                x={x + larguraBarra / 2}
                y={altura + 14}
                textAnchor="middle"
                fontSize={11}
                fill="var(--mb-text-3)"
              >
                {d.rotulo}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function Relatorios({
  periodo = "30",
  semanas = SEMANAS_DEMO,
  pessoas = PESSOAS_DEMO,
  concluidas = "48 de 62",
  tempoMedio = "2,4 dias",
  resposta = "94%",
  entregues = 3,
}: RelatoriosProps) {
  const [periodoAtual, setPeriodoAtual] = useState<Periodo>(periodo);

  const pilulas: { valor: Periodo; chave: ChaveSemVariaveis }[] = [
    { valor: "7", chave: "relatorios.periodo.7" },
    { valor: "30", chave: "relatorios.periodo.30" },
    { valor: "90", chave: "relatorios.periodo.90" },
  ];

  const colunas: Coluna<PessoaRelatorio>[] = [
    {
      chave: "nome",
      titulo: texto("relatorios.coluna.pessoa"),
      largura: "44%",
      comparar: (a, b) => a.nome.localeCompare(b.nome, "pt-BR"),
      render: (l) => <span style={{ fontWeight: 500 }}>{l.nome}</span>,
    },
    {
      chave: "concluidas",
      titulo: texto("relatorios.coluna.concluidas"),
      largura: 104,
      alinhar: "direita",
      comparar: (a, b) => a.concluidas - b.concluidas,
      render: (l) => <span style={{ fontVariantNumeric: "tabular-nums" }}>{l.concluidas}</span>,
    },
    {
      chave: "abertas",
      titulo: texto("relatorios.coluna.abertas"),
      largura: 92,
      alinhar: "direita",
      comparar: (a, b) => a.abertas - b.abertas,
      render: (l) => (
        <span style={{ fontVariantNumeric: "tabular-nums", color: "var(--mb-text-2)" }}>{l.abertas}</span>
      ),
    },
    {
      chave: "atrasadas",
      titulo: texto("relatorios.coluna.atrasadas"),
      largura: 100,
      alinhar: "direita",
      comparar: (a, b) => a.atrasadas - b.atrasadas,
      render: (l) => (
        <span
          style={{
            fontVariantNumeric: "tabular-nums",
            color: l.atrasadas > 0 ? "#e81123" : "var(--mb-text-3)",
            fontWeight: l.atrasadas > 0 ? 600 : 400,
          }}
        >
          {l.atrasadas}
        </span>
      ),
    },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: 0 }}>
            {texto("relatorios.titulo")}
          </h1>
          <div style={{ marginTop: 4, fontSize: 13, color: "var(--mb-text-2)" }}>
            {texto("relatorios.resumo", "pt", { periodo: texto(`relatorios.periodo.${periodoAtual}` as ChaveSemVariaveis).toLowerCase() })}
          </div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeDownload />}>
            {texto("relatorios.exportarPdf")}
          </Button>
          <Menu
            rotulo={texto("relatorios.acoes")}
            itens={[
              { rotulo: texto("relatorios.exportarCsv"), onSelect: () => undefined },
              { rotulo: texto("relatorios.agendar"), onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo={texto("relatorios.acoes")} icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "flex", gap: 6 }}>
        {pilulas.map((p) => (
          <Button
            key={p.valor}
            tamanho="sm"
            variante={periodoAtual === p.valor ? "primaria" : "secundaria"}
            onClick={() => setPeriodoAtual(p.valor)}
          >
            {texto(p.chave)}
          </Button>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 16 }}>
        <Card variante="kpi" titulo={texto("relatorios.kpi.concluidas")} subtitulo="no período">
          {concluidas}
        </Card>
        <Card variante="kpi" titulo={texto("relatorios.kpi.tempo")} subtitulo="da abertura ao fim">
          {tempoMedio}
        </Card>
        <Card variante="kpi" titulo={texto("relatorios.kpi.resposta")} subtitulo="em até 24 h">
          {resposta}
        </Card>
        <Card variante="kpi" titulo={texto("relatorios.kpi.entregues")} subtitulo="com aceite do cliente">
          {entregues}
        </Card>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <Card titulo={texto("relatorios.grafico.titulo")} subtitulo={texto("relatorios.grafico.nota")}>
          <GraficoBarras dados={semanas} />
        </Card>

        <Card titulo={texto("relatorios.pessoas.titulo")} subtitulo={texto("relatorios.pessoas.nota")}>
          <Table
            rotulo={texto("relatorios.pessoas.titulo")}
            colunas={colunas}
            linhas={pessoas}
            chave={(l) => l.id}
          />
        </Card>
      </div>
    </div>
  );
}
