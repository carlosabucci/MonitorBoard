import type { ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { IconButton } from "./IconButton";

/** Ícone de exemplo, desenhado aqui para a story não depender da biblioteca do app. */
function IconePontos() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.7" />
      <circle cx="12" cy="12" r="1.7" />
      <circle cx="19" cy="12" r="1.7" />
    </svg>
  );
}

/**
 * Botão de ícone: círculo de 32px, o mesmo do ⋯ aprovado.
 *
 * `rotulo` é obrigatório por tipo: sem texto visível, é o único nome que o
 * leitor de tela recebe. O alvo de 28px continua clicável em 32×32 porque a
 * área é estendida por um `::before` de 2px, sem mudar o desenho (WCAG 2.2 AA).
 */
const meta = {
  title: "Primitivos/IconButton",
  component: IconButton,
  tags: ["autodocs"],
  args: { rotulo: "Mais ações", icone: <IconePontos /> },
  argTypes: {
    tom: { control: "inline-radio", options: ["neutro", "fantasma", "perigo"] },
    tamanho: { control: "inline-radio", options: ["sm", "md", "lg"] },
    formato: { control: "inline-radio", options: ["redondo", "quadrado"] },
  },
} satisfies Meta<typeof IconButton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** O ⋯ do cabeçalho das telas. */
export const Redondo: Story = {};

/** Botão de menu com raio 8, para barra de ferramentas. */
export const Quadrado: Story = { args: { formato: "quadrado" } };

/** Fechar e excluir ganham hover vermelho. */
export const Perigo: Story = { args: { tom: "perigo", rotulo: "Fechar" } };

/** Os três alvos: 28, 32 e 40. */
export const Tamanhos: Story = {
  render: (args: ComponentProps<typeof IconButton>) => (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <IconButton {...args} tamanho="sm" rotulo="Pequeno" />
      <IconButton {...args} tamanho="md" rotulo="Médio" />
      <IconButton {...args} tamanho="lg" rotulo="Grande" />
    </div>
  ),
};
