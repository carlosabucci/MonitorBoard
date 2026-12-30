import type { ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { BarraProgresso } from "./BarraProgresso";

/**
 * Barra de progresso do painel: trilho claro, preenchimento arredondado e nada
 * de animação — no mockup ela é estática.
 */
const meta = {
  title: "Composição/BarraProgresso",
  component: BarraProgresso,
  tags: ["autodocs"],
  args: { pct: 62 },
  argTypes: { pct: { control: { type: "range", min: 0, max: 100 } } },
} satisfies Meta<typeof BarraProgresso>;

export default meta;
type Story = StoryObj<typeof meta>;

/** O padrão do painel: 6px de altura, verde de destaque. */
export const Padrao: Story = {};

/** Vazio e cheio, para conferir os extremos. */
export const Extremos: Story = {
  render: (args: ComponentProps<typeof BarraProgresso>) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <BarraProgresso {...args} pct={0} />
      <BarraProgresso {...args} pct={100} />
    </div>
  ),
};

/** Cor e altura livres, para quem desenha outra lista. */
export const Personalizada: Story = { args: { pct: 35, cor: "#c0392b", altura: 10 } };
