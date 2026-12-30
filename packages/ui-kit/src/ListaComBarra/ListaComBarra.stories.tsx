import type { Meta, StoryObj } from "@storybook/react-vite";
import { ListaComBarra } from "./ListaComBarra";

/**
 * Lista nome + percentual + barra + legenda. As duas listas do painel são a
 * mesma peça com duas medidas diferentes, então a diferença vive na variante.
 */
const meta = {
  title: "Composição/ListaComBarra",
  component: ListaComBarra,
  tags: ["autodocs"],
  args: {
    itens: [
      { nome: "Ana Ribeiro", pct: 82, legenda: "12 tarefas" },
      { nome: "Rafael Lima", pct: 64, legenda: "9 tarefas" },
      { nome: "Marina Alves", pct: 41, legenda: "6 tarefas" },
    ],
  },
  argTypes: { variante: { control: "inline-radio", options: ["carga", "projetos"] } },
} satisfies Meta<typeof ListaComBarra>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A lista da lateral direita, nome em 13.5. */
export const Carga: Story = {};

/** A lista da coluna do meio, com espaçamento maior. */
export const Projetos: Story = { args: { variante: "projetos" } };

/** Contagem em vez de porcentagem: o sufixo sai e o número é o valor. */
export const Contagem: Story = {
  args: {
    variante: "projetos",
    sufixo: "",
    itens: [
      { nome: "Redesenho do site", pct: 100, valor: "12 votos" },
      { nome: "App de campo", pct: 58, valor: "7 votos" },
    ],
  },
};
