import type { Meta, StoryObj } from "@storybook/react-vite";
import { Rosca } from "./Rosca";

/**
 * Rosca de proporção: mostra como um total se divide em poucas fatias. É o
 * gráfico do card de áreas em Relatórios.
 */
const meta = {
  title: "Composição/Rosca",
  component: Rosca,
  tags: ["autodocs"],
  args: {
    rotulo: "Tarefas por situação",
    centro: "161",
    centroNota: "tarefas",
    fatias: [
      { rotulo: "Concluídas", valor: 92, cor: "#0f7a4f" },
      { rotulo: "Em andamento", valor: 38, cor: "#2f6fdb" },
      { rotulo: "A fazer", valor: 24, cor: "#9a9aa0" },
      { rotulo: "Atrasadas", valor: 7, cor: "#c0392b" },
    ],
  },
} satisfies Meta<typeof Rosca>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Quatro fatias com o total no meio. */
export const Padrao: Story = {};

/** Sem fatia com valor: só o anel de fundo. */
export const Vazia: Story = { args: { fatias: [], centro: "0", centroNota: "tarefas" } };

/** Anel fino, para cartão estreito. */
export const Fina: Story = { args: { tamanho: 104, espessura: 12 } };
