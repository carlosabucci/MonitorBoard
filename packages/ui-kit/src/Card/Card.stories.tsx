import type { Meta, StoryObj } from "@storybook/react-vite";
import { Badge } from "../Badge";
import { Button } from "../Button";
import { Card } from "./Card";

/**
 * Cartão do design aprovado: borda de 1px, raio 12, sem sombra em repouso.
 *
 * A sombra só existe no hover, e é baixa: o cartão levanta 1px. Cartão de
 * conteúdo não reage ao mouse — `interativo` é opt-in, e quando liga ele entra
 * na ordem de tabulação e responde a Enter e Espaço.
 */
const meta = {
  title: "Primitivos/Card",
  component: Card,
  tags: ["autodocs"],
  args: { titulo: "Projetos ativos", children: <div style={{ fontSize: 13 }}>8 projetos em andamento.</div> },
  argTypes: {
    variante: { control: "inline-radio", options: ["padrao", "kpi"] },
    padding: { control: "inline-radio", options: ["none", "sm", "md"] },
    tom: { control: "inline-radio", options: ["surface", "surface-2"] },
  },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Cartão de conteúdo, com título e ações no canto. */
export const Padrao: Story = { args: { acoes: <Button tamanho="sm">Ver todos</Button> } };

/** Clicável: levanta no hover, ganha foco e responde ao teclado. */
export const Interativo: Story = { args: { interativo: true, subtitulo: "Clique para abrir a lista" } };

/** Altura fixa de 86px, para os números ficarem alinhados na grade. */
export const Kpi: Story = { args: { variante: "kpi", titulo: "Tarefas abertas", children: <strong style={{ fontSize: 22 }}>24</strong> } };

/** Enquanto carrega, o conteúdo some e fica o brilho, sem mudar a altura. */
export const Carregando: Story = { args: { carregando: true } };

/** Dentro de outro bloco, um degrau acima do canvas. */
export const Apoiado: Story = { args: { tom: "surface-2", titulo: "Resumo da semana", children: <Badge tom="success" bolinha>3 concluídas</Badge> } };
