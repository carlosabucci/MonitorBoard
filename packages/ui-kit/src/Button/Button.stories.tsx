import type { ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "./Button";

/**
 * Botão do design aprovado: pílula de 32px, primária preta com gradiente sutil,
 * secundária branca com borda, fantasma sem borda e perigo preenchido.
 *
 * O `carregando` não muda a largura: o rótulo continua ocupando o espaço
 * (invisível) e o giro é desenhado por cima, então a barra não pula a cada
 * salvamento. Em carregamento o botão continua no foco; só `disabled` tira.
 */
const meta = {
  title: "Primitivos/Button",
  component: Button,
  tags: ["autodocs"],
  args: { children: "Salvar" },
  argTypes: {
    variante: { control: "inline-radio", options: ["primaria", "secundaria", "fantasma", "perigo"] },
    tamanho: { control: "inline-radio", options: ["sm", "md", "lg"] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A ação principal da tela: uma por tela, no canto direito do cabeçalho. */
export const Primaria: Story = { args: { variante: "primaria" } };

/** Ação de apoio ao lado da primária. É o padrão do componente. */
export const Secundaria: Story = { args: { variante: "secundaria" } };

/** Ação terciária, dentro de cartão e lista. */
export const Fantasma: Story = { args: { variante: "fantasma" } };

/** Ação destrutiva. Nunca é a única saída de um diálogo. */
export const Perigo: Story = { args: { variante: "perigo", children: "Excluir" } };

/** Os três tamanhos: 28 no rodapé de modal, 32 na tela, 36 na ação grande. */
export const Tamanhos: Story = {
  render: (args: ComponentProps<typeof Button>) => (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <Button {...args} tamanho="sm">Pequeno</Button>
      <Button {...args} tamanho="md">Médio</Button>
      <Button {...args} tamanho="lg">Grande</Button>
    </div>
  ),
};

/** Carregando mantém a largura do rótulo e o foco do teclado. */
export const Carregando: Story = { args: { variante: "primaria", carregando: true, children: "Criando" } };

/** Desabilitado sai da ordem de tabulação: use só quando a ação não existe. */
export const Desabilitado: Story = { args: { variante: "primaria", disabled: true } };
