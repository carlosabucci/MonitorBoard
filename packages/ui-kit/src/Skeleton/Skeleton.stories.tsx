import type { Meta, StoryObj } from "@storybook/react-vite";
import { Skeleton } from "./Skeleton";

/**
 * Esqueleto de carregamento por composição, não por variantes prontas: cada
 * tela desenha o esqueleto com as medidas reais do conteúdo, então o salto para
 * o conteúdo é mínimo.
 *
 * As barras são `aria-hidden` e o componente é um `role="status"` com
 * `aria-busy`, anunciando "Carregando…" uma vez.
 */
const meta = {
  title: "Primitivos/Skeleton",
  component: Skeleton,
  tags: ["autodocs"],
  args: {},
} satisfies Meta<typeof Skeleton>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Uma barra. */
export const Barra: Story = { args: { width: 220, height: 12 } };

/** Parágrafo de quatro linhas: a última sai a 60% da largura. */
export const Paragrafo: Story = { args: { linhas: 4, height: 11 } };

/** Cabeçalho de cartão: título largo, subtítulo curto e avatar redondo. */
export const Cartao: Story = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, width: 280 }}>
      <Skeleton width={160} height={16} />
      <Skeleton width={100} height={11} />
      <Skeleton width={40} height={40} raio={999} />
    </div>
  ),
};
