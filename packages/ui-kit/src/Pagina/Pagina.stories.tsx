import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../Button";
import { CabecalhoPagina, PilulaFiltro } from "./Pagina";

/**
 * O cabeçalho de página das telas e a pílula de filtro.
 *
 * `CabecalhoPagina` é a faixa que gruda no topo ao rolar; `PilulaFiltro` é o
 * gatilho de filtro de 32px, com ícone e seta opcionais.
 */
const meta: Meta = {
  title: "Composição/CabecalhoPagina",
  component: CabecalhoPagina,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "`CabecalhoPagina` monta a faixa (`CabecalhoFaixa`) e cuida de grudar no topo ao rolar. `PilulaFiltro` é o gatilho de filtro.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

/** Cabeçalho com título, resumo e ação primária. */
export const Cabecalho: Story = {
  render: () => (
    <CabecalhoPagina
      titulo="Projetos"
      subtitulo="8 ativos · 2 exigindo atenção"
      acoes={<Button tamanho="sm" variante="primaria">Novo projeto</Button>}
      filtros={
        <div style={{ display: "flex", gap: 8 }}>
          <PilulaFiltro>Status</PilulaFiltro>
          <PilulaFiltro>Responsável</PilulaFiltro>
        </div>
      }
    />
  ),
};

/** A pílula sozinha, com e sem seta. */
export const Pilulas: Story = {
  render: () => (
    <div style={{ display: "flex", gap: 8 }}>
      <PilulaFiltro seta>Com seta</PilulaFiltro>
      <PilulaFiltro seta={false}>Sem seta</PilulaFiltro>
    </div>
  ),
};
