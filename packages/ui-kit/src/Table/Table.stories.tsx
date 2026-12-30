import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "../Badge";
import { Table, type Coluna } from "./Table";

type Tarefa = { id: string; titulo: string; dono: string; prazo: string; estado: "ok" | "atrasada" };

const tarefas: Tarefa[] = [
  { id: "1", titulo: "Revisar o contrato da Aurora", dono: "Ana Ribeiro", prazo: "02/01", estado: "ok" },
  { id: "2", titulo: "Fechar o mês de dezembro", dono: "Rafael Lima", prazo: "31/12", estado: "atrasada" },
  { id: "3", titulo: "Entrevistar candidato de vendas", dono: "Marina Alves", prazo: "05/01", estado: "ok" },
];

const colunas: Coluna<Tarefa>[] = [
  {
    chave: "titulo",
    titulo: "Tarefa",
    render: (t) => t.titulo,
    comparar: (a, b) => a.titulo.localeCompare(b.titulo),
  },
  {
    chave: "dono",
    titulo: "Responsável",
    render: (t) => t.dono,
    comparar: (a, b) => a.dono.localeCompare(b.dono),
  },
  { chave: "prazo", titulo: "Prazo", render: (t) => t.prazo, alinhar: "direita" },
  {
    chave: "estado",
    titulo: "Status",
    render: (t) => (
      <Badge tom={t.estado === "ok" ? "success" : "danger"} bolinha>
        {t.estado === "ok" ? "No prazo" : "Atrasada"}
      </Badge>
    ),
  },
];

/**
 * Tabela do design aprovado: cabeçalho, ordenação por coluna, seleção e
 * virtualização acima de 200 linhas (só as visíveis são montadas).
 *
 * É o componente onde a linha é o alvo: `aoAbrirLinha` faz a linha responder a
 * clique, Enter e Espaço, e o foco entra na ordem do Tab.
 */
const meta: Meta = {
  title: "Primitivos/Table",
  component: Table,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "Tabela genérica: colunas com `render` e `comparar`, seleção controlada, densidade, cabeçalho grudado e virtualização. Acima de 200 linhas só as visíveis são montadas.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

/** A tabela das telas de Tarefas e Equipe. */
export const Padrao: Story = {
  render: () => (
    <Table
      rotulo="Tarefas"
      colunas={colunas}
      linhas={tarefas}
      chave={(t: Tarefa) => t.id}
      ordenacaoInicial={{ chave: "titulo", direcao: "asc" }}
    />
  ),
};

/** Linha clicável: abre o item e responde ao teclado. */
export const LinhaAbre: Story = {
  render: () => (
    <Table rotulo="Tarefas" colunas={colunas} linhas={tarefas} chave={(t: Tarefa) => t.id} aoAbrirLinha={() => {}} />
  ),
};

/** Carregando: o esqueleto do kit no lugar das linhas. */
export const Carregando: Story = {
  render: () => <Table rotulo="Tarefas" colunas={colunas} linhas={[]} chave={(t: Tarefa) => t.id} carregando />,
};

/** Sem linha: o vazio do kit, com o que fazer em seguida. */
export const Vazio: Story = {
  render: () => (
    <Table
      rotulo="Tarefas"
      colunas={colunas}
      linhas={[]}
      chave={(t: Tarefa) => t.id}
      vazio={<span style={{ fontSize: 13 }}>Nenhuma tarefa com esse filtro.</span>}
    />
  ),
};

/** Seleção múltipla: cada linha ganha caixa e a tabela avisa quem foi marcado. */
export const Selecionavel: Story = {
  render: () => (
    <Table
      rotulo="Tarefas"
      colunas={colunas}
      linhas={tarefas}
      chave={(t: Tarefa) => t.id}
      selecionavel
      aoSelecionar={() => {}}
    />
  ),
};
