import type { Meta, StoryObj } from "@storybook/react-vite";
import { Shimmer } from "./Shimmer";

/**
 * Bloco de carregamento com brilho deslizante: desenha a forma do conteúdo
 * (cartão, imagem, avatar, gráfico), enquanto o `Skeleton` desenha linhas.
 *
 * Sozinho é `role="status"` com `aria-busy`; dentro de uma área que já anuncia o
 * carregamento, use `decorativo` para não criar treze regiões de status.
 */
const meta = {
  title: "Primitivos/Shimmer",
  component: Shimmer,
  tags: ["autodocs"],
  args: { width: 280, height: 120, rounded: "lg" },
  argTypes: { rounded: { control: "inline-radio", options: ["none", "sm", "md", "lg", "full"] } },
} satisfies Meta<typeof Shimmer>;

export default meta;
type Story = StoryObj<typeof meta>;

/** O cartão em carregamento. */
export const Cartao: Story = {};

/** Avatar redondo. */
export const Avatar: Story = { args: { width: 40, height: 40, rounded: "full" } };

/** Sem brilho: é o que a regressão visual usa para o print ser estável. */
export const SemAnimacao: Story = { args: { animate: false } };

/** Vários blocos dentro de uma área que já anuncia o carregamento. */
export const EsqueletoDeTela: Story = {
  render: () => (
    <div role="status" aria-busy="true" aria-label="Carregando a tela" style={{ display: "flex", flexDirection: "column", gap: 12, width: 320 }}>
      <Shimmer decorativo width={180} height={18} rounded="sm" />
      <Shimmer decorativo width="100%" height={96} rounded="lg" />
      <Shimmer decorativo width="100%" height={96} rounded="lg" />
    </div>
  ),
};
