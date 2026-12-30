import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../Button";
import { IconButton } from "../IconButton";
import { PilulaFiltro } from "../Pagina";
import { CabecalhoFaixa } from "./CabecalhoFaixa";

/**
 * A faixa de cabeçalho das 16 telas: ícone, título de 16px, resumo e as ações à
 * direita, com a fileira de filtros na segunda linha.
 *
 * É `<header>` de verdade, para o leitor de tela poder pular direto para ele.
 */
const meta = {
  title: "Composição/CabecalhoFaixa",
  component: CabecalhoFaixa,
  tags: ["autodocs"],
  args: { titulo: "Tarefas", meta: "24 abertas · 3 atrasadas" },
} satisfies Meta<typeof CabecalhoFaixa>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Título e resumo. */
export const Padrao: Story = {};

/** Com as ações do canto: ⋯, secundária e primária, nesta ordem. */
export const ComAcoes: Story = {
  args: {
    acoes: (
      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <IconButton rotulo="Mais ações" icone={<span aria-hidden="true">⋯</span>} />
        <Button tamanho="sm">Exportar</Button>
        <Button tamanho="sm" variante="primaria">Nova tarefa</Button>
      </div>
    ),
  },
};

/** Com a fileira de filtros na segunda linha. */
export const ComFiltros: Story = {
  args: {
    filtros: (
      <div style={{ display: "flex", gap: 8 }}>
        <PilulaFiltro>Responsável</PilulaFiltro>
        <PilulaFiltro>Projeto</PilulaFiltro>
        <PilulaFiltro>Prazo</PilulaFiltro>
      </div>
    ),
  },
};
