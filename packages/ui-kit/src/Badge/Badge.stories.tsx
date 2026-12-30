import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "./Badge";

/**
 * Pílula de estado do produto.
 *
 * A cor nunca é o estado: quem não distingue verde de vermelho lê "Concluída" e
 * "Atrasada" no texto, e a bolinha é `aria-hidden`. Não é interativo — filtro
 * que parece pílula e aceita clique é `Button` fantasma, não `Badge`.
 */
const meta = {
  title: "Primitivos/Badge",
  component: Badge,
  tags: ["autodocs"],
  args: { children: "Em andamento" },
  argTypes: {
    tom: { control: "inline-radio", options: ["neutral", "success", "warn", "danger"] },
    tamanho: { control: "inline-radio", options: ["sm", "md"] },
    variante: { control: "inline-radio", options: ["neutra", "tingida", "lisa"] },
  },
} satisfies Meta<typeof Badge>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Fundo neutro e a cor só na bolinha. */
export const Neutra: Story = { args: { bolinha: true } };

/** Pílula inteira pintada, como o selo de destaque da referência. */
export const Tingida: Story = { args: { variante: "tingida", tom: "success", children: "Concluída" } };

/** Sem pílula: bolinha e texto, para lista de pessoa e presença. */
export const Lisa: Story = { args: { variante: "lisa", bolinha: true, tom: "warn", children: "Atrasada" } };

/** Contador no fim, para o caso "+3". */
export const ComContagem: Story = { args: { children: "Revisão", contagem: 3 } };

/** Os quatro tons, com a bolinha ligada. */
export const Tons: Story = {
  render: () => (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <Badge tom="neutral" bolinha>A fazer</Badge>
      <Badge tom="success" bolinha>Concluída</Badge>
      <Badge tom="warn" bolinha>Em revisão</Badge>
      <Badge tom="danger" bolinha>Atrasada</Badge>
    </div>
  ),
};
