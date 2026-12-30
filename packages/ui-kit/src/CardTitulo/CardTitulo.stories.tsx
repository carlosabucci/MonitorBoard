import type { Meta, StoryObj } from "@storybook/react-vite";
import { CardTitulo } from "./CardTitulo";

/**
 * Título de cartão: Inter 600, tracking levemente negativo, na cor de texto do
 * painel. Existe porque o mesmo par título+ação se repete em todos os cartões e
 * o alinhamento entre eles é o que faz a grade parecer reta.
 */
const meta = {
  title: "Composição/CardTitulo",
  component: CardTitulo,
  tags: ["autodocs"],
  args: { children: "Tarefas por área" },
} satisfies Meta<typeof CardTitulo>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Título sozinho. */
export const Padrao: Story = {};

/** Com ação à direita ("Ver todos", "esta semana"). */
export const ComAcao: Story = { args: { acao: <span style={{ fontSize: 12, color: "#0f7a4f" }}>Ver todos</span> } };

/** 16.6 no cartão grande; o padrão do painel é 14. */
export const Grande: Story = { args: { tamanho: 16.6 } };
