import type { Meta, StoryObj } from "@storybook/react-vite";
import { GraficoLinhas } from "./GraficoLinhas";

/**
 * Gráfico de linhas para séries curtas (seis a doze pontos): receita e despesa
 * por mês no financeiro, tarefas concluídas por semana nos relatórios.
 *
 * Não conhece dado de tela: recebe rótulos, séries e um formatador de eixo.
 */
const meta = {
  title: "Composição/GraficoLinhas",
  component: GraficoLinhas,
  tags: ["autodocs"],
  args: {
    rotulo: "Receita e despesa por mês",
    rotulos: ["jul", "ago", "set", "out", "nov", "dez"],
    series: [
      { nome: "Receita", valores: [32, 41, 38, 47, 52, 48], cor: "#0f7a4f" },
      { nome: "Despesa", valores: [21, 24, 22, 26, 25, 21], cor: "#c0392b", tracejada: true },
    ],
    legenda: true,
  },
} satisfies Meta<typeof GraficoLinhas>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Duas séries, uma delas tracejada para comparação. */
export const DuasSeries: Story = {};

/** Uma série só, sem legenda. */
export const UmaSerie: Story = {
  args: { series: [{ nome: "Concluídas", valores: [12, 18, 15, 22, 20, 26], cor: "#0f7a4f" }], legenda: false },
};

/** Eixo formatado em reais e cinco marcas, como o Financeiro. */
export const Formatado: Story = {
  args: { marcas: 5, formatarEixo: (v: number) => `R$ ${v}k` },
};
