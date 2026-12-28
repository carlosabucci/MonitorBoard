import { Button, Card, IconButton, Menu, Table } from "@monitorboard/ui-kit";
import type { Coluna } from "@monitorboard/ui-kit";

/**
 * Painel — a primeira tela do app, refeita com os primitivos do ui-kit.
 *
 * Antes: herói com gradiente, seis cartões soltos e quatro estilos de etiqueta.
 * Agora: uma linha de números, uma tabela de tarefas e uma coluna de contexto.
 * Tudo pelos mesmos tokens do kit, então claro e escuro saem do mesmo código.
 *
 * Recebe os mesmos dados da tela antiga e aceita dados de exemplo quando aberta
 * sem login (`#/ui?painel=1`), para revisar o desenho sem subir a API.
 */

export type PainelTarefa = {
  id: string;
  titulo: string;
  responsavel: string;
  prazo: string;
  status: "A fazer" | "Em andamento" | "Em análise" | "Concluída";
};

export type PainelProps = {
  nome?: string;
  pendentes?: number;
  naoLidas?: number;
  reunioes?: number;
  projetos?: number;
  tarefas?: PainelTarefa[];
  atividade?: { id: string; quem: string; o_que: string; quando: string }[];
  pulse?: { rotulo: string; valor: number }[];
};

const TAREFAS_DEMO: PainelTarefa[] = [
  { id: "t1", titulo: "Revisar proposta da Aurora", responsavel: "Marina Prado", prazo: "hoje", status: "Em andamento" },
  { id: "t2", titulo: "Fechar contrato do Cais Digital", responsavel: "Rafael Nunes", prazo: "amanhã", status: "Em análise" },
  { id: "t3", titulo: "Subir relatório de outubro", responsavel: "Marina Prado", prazo: "28 dez", status: "A fazer" },
  { id: "t4", titulo: "Onboarding da equipe de campo", responsavel: "Bia Ferraz", prazo: "29 dez", status: "A fazer" },
  { id: "t5", titulo: "Fechamento do mês", responsavel: "Rafael Nunes", prazo: "ontem", status: "Concluída" },
];

const ATIVIDADE_DEMO = [
  { id: "a1", quem: "Marina Prado", o_que: "comentou em Revisar proposta da Aurora", quando: "há 12 min" },
  { id: "a2", quem: "Rafael Nunes", o_que: "moveu Fechar contrato para Em análise", quando: "há 40 min" },
  { id: "a3", quem: "Bia Ferraz", o_que: "anexou o cronograma do onboarding", quando: "há 2 h" },
  { id: "a4", quem: "Marina Prado", o_que: "concluiu Fechamento do mês", quando: "ontem" },
];

const PULSE_DEMO = [
  { rotulo: "Ânimo do time", valor: 82 },
  { rotulo: "Carga de trabalho", valor: 64 },
  { rotulo: "Clareza de prioridade", valor: 71 },
];

const CORES_STATUS: Record<PainelTarefa["status"], string> = {
  "A fazer": "#8a8a8a",
  "Em andamento": "#1f7a4d",
  "Em análise": "#b54708",
  Concluída: "#616161",
};

function Etiqueta({ status }: { status: PainelTarefa["status"] }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13 }}>
      <span style={{ width: 6, height: 6, borderRadius: 999, background: CORES_STATUS[status], flex: "0 0 auto" }} aria-hidden="true" />
      {status}
    </span>
  );
}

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

export function Painel({
  nome = "Ana",
  pendentes = 5,
  naoLidas = 3,
  reunioes = 2,
  projetos = 8,
  tarefas = TAREFAS_DEMO,
  atividade = ATIVIDADE_DEMO,
  pulse = PULSE_DEMO,
}: PainelProps) {
  const colunas: Coluna<PainelTarefa>[] = [
    {
      chave: "titulo",
      titulo: "Tarefa",
      largura: "42%",
      comparar: (a, b) => a.titulo.localeCompare(b.titulo, "pt-BR"),
      render: (l) => <span style={{ fontWeight: 500 }}>{l.titulo}</span>,
    },
    {
      chave: "responsavel",
      titulo: "Responsável",
      largura: "24%",
      comparar: (a, b) => a.responsavel.localeCompare(b.responsavel, "pt-BR"),
      render: (l) => <span style={{ color: "var(--mb-text-2)" }}>{l.responsavel}</span>,
    },
    {
      chave: "prazo",
      titulo: "Prazo",
      largura: 96,
      render: (l) => <span style={{ color: "var(--mb-text-3)" }}>{l.prazo}</span>,
    },
    {
      chave: "status",
      titulo: "Status",
      largura: 132,
      comparar: (a, b) => a.status.localeCompare(b.status, "pt-BR"),
      render: (l) => <Etiqueta status={l.status} />,
    },
  ];

  // Só a primeira letra sobe: `text-transform: capitalize` capitaliza cada
  // palavra e transforma "de dezembro" em "De Dezembro".
  const hojeBruto = new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
  const hoje = hojeBruto.charAt(0).toUpperCase() + hojeBruto.slice(1);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 16 }}>
        <div>
          <div style={{ fontSize: 12.5, color: "var(--mb-text-3)" }}>{hoje}</div>
          <h1 style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em", margin: "4px 0 0" }}>Bom dia, {nome}</h1>
          <div style={{ marginTop: 6, fontSize: 13, color: "var(--mb-text-2)" }}>
            {pendentes} tarefa{pendentes === 1 ? "" : "s"} aberta{pendentes === 1 ? "" : "s"} e {naoLidas} mensage
            {naoLidas === 1 ? "m" : "ns"} não lida{naoLidas === 1 ? "" : "s"}.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Button variante="primaria" icone={<IconeMais />}>
            Nova tarefa
          </Button>
          <Menu
            rotulo="Ações do painel"
            itens={[
              { rotulo: "Exportar CSV", onSelect: () => undefined },
              { rotulo: "Exportar PDF", onSelect: () => undefined },
              { rotulo: "Configurar painel", onSelect: () => undefined },
            ]}
            gatilho={(props) => <IconButton {...props} rotulo="Ações do painel" icone={<IconeTresPontos />} />}
          />
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 16 }}>
        <Card variante="kpi" titulo="Tarefas abertas" subtitulo="no seu nome e no time">{pendentes}</Card>
        <Card variante="kpi" titulo="Não lidas" subtitulo="inbox e notificações">{naoLidas}</Card>
        <Card variante="kpi" titulo="Reuniões hoje" subtitulo="próxima às 14h">{reunioes}</Card>
        <Card variante="kpi" titulo="Projetos ativos" subtitulo="2 pedem atenção">{projetos}</Card>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 2fr) minmax(0, 1fr)", gap: 16, alignItems: "start" }}>
        <Card titulo="Minhas tarefas" subtitulo="ordenadas pelo prazo mais próximo">
          <Table rotulo="Minhas tarefas" colunas={colunas} linhas={tarefas} chave={(l) => l.id} vazio="Nenhuma tarefa aberta. Tudo em dia." />
        </Card>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <Card titulo="Atividade recente" subtitulo="últimas 24 horas">
            {atividade.length === 0 ? (
              <div style={{ padding: "12px 0", fontSize: 13, color: "var(--mb-text-3)" }}>
                Nada aconteceu nas últimas 24 horas.
              </div>
            ) : null}
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
              {atividade.map((a) => (
                <li key={a.id} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: 13, color: "var(--mb-text)" }}>
                    <strong style={{ fontWeight: 600 }}>{a.quem}</strong> {a.o_que}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--mb-text-3)" }}>{a.quando}</span>
                </li>
              ))}
            </ul>
          </Card>

          <Card titulo="Pulse da empresa" subtitulo="respostas desta semana">
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {pulse.map((p) => (
                <div key={p.rotulo}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12.5, marginBottom: 5 }}>
                    <span style={{ color: "var(--mb-text-2)" }}>{p.rotulo}</span>
                    <span style={{ color: "var(--mb-text)", fontVariantNumeric: "tabular-nums" }}>{p.valor}</span>
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: "rgba(128,128,128,0.18)", overflow: "hidden" }}>
                    <div style={{ width: `${p.valor}%`, height: "100%", borderRadius: 999, background: "var(--mb-accent)" }} />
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
