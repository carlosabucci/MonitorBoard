import type { ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../Button";
import { Tooltip } from "./Tooltip";

/**
 * Balão de rótulo, posicionado com `position: fixed` de propósito: em tabela e
 * cartão com `overflow: hidden`, balão absoluto é cortado — e o problema real
 * não é a seta, é o balão sumir na última linha.
 *
 * Abre no hover com 400ms e no foco sem atraso, porque quem chegou de teclado
 * já pediu a informação. O alvo ganha `aria-describedby`.
 */
const meta = {
  title: "Primitivos/Tooltip",
  component: Tooltip,
  tags: ["autodocs"],
  args: { label: "Duplicar a tarefa", children: <Button>Duplicar</Button> },
  argTypes: { side: { control: "inline-radio", options: ["top", "right", "bottom", "left"] } },
} satisfies Meta<typeof Tooltip>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Passe o mouse ou chegue de teclado no botão. */
export const Padrao: Story = {};

/** Os quatro lados. */
export const Lados: Story = {
  render: (args: ComponentProps<typeof Tooltip>) => (
    <div style={{ display: "flex", gap: 48, padding: 48 }}>
      <Tooltip {...args} side="top"><Button>Em cima</Button></Tooltip>
      <Tooltip {...args} side="right"><Button>À direita</Button></Tooltip>
      <Tooltip {...args} side="bottom"><Button>Embaixo</Button></Tooltip>
      <Tooltip {...args} side="left"><Button>À esquerda</Button></Tooltip>
    </div>
  ),
};

/** Dentro de uma caixa com `overflow: hidden` — o caso que motivou o `fixed`. */
export const DentroDeCaixaCortada: Story = {
  render: (args: ComponentProps<typeof Tooltip>) => (
    <div style={{ overflow: "hidden", border: "1px solid #ddd", borderRadius: 12, padding: 8, width: 180 }}>
      <Tooltip {...args} side="top"><Button>Última linha</Button></Tooltip>
    </div>
  ),
};
