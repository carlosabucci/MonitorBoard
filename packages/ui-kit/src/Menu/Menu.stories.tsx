import { useState, type Ref } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { IconButton } from "../IconButton";
import { Menu, type MenuItem } from "./Menu";

/**
 * Menu de ações secundárias — o ⋯ do design aprovado.
 *
 * Abre com mola, prende o foco enquanto está aberto, fecha com Esc e com
 * clique fora, e devolve o foco ao gatilho. Setas e Home/End navegam; Tab sai e
 * fecha. Separador não recebe foco nem entra na conta das setas.
 */
type PropsDoGatilho = {
  onClick: () => void;
  "aria-haspopup": "menu";
  "aria-expanded": boolean;
  "aria-controls": string;
  ref: Ref<HTMLButtonElement>;
};

const gatilho = (props: PropsDoGatilho) => (
  <IconButton {...props} rotulo="Mais ações" icone={<span aria-hidden="true">⋯</span>} />
);

const meta = {
  title: "Primitivos/Menu",
  component: Menu,
  tags: ["autodocs"],
  args: { rotulo: "Ações da tarefa", itens: [], gatilho },
} satisfies Meta<typeof Menu>;

export default meta;
type Story = StoryObj<typeof meta>;

const acoes: MenuItem[] = [
  { rotulo: "Editar", atalho: "Ctrl+E", onSelect: () => {} },
  { rotulo: "Duplicar", onSelect: () => {} },
  { separador: true },
  { rotulo: "Marcar como concluída", selecionado: true, onSelect: () => {} },
  { rotulo: "Exportar", atalho: "Ctrl+Shift+E", onSelect: () => {} },
  { separador: true },
  { rotulo: "Excluir", perigo: true, onSelect: () => {} },
];

function ExemploAberto() {
  return <Menu rotulo="Ações da tarefa" itens={acoes} abertoInicial gatilho={gatilho} />;
}

/** Menu completo: ação, escolha única marcada, atalho e item destrutivo. */
export const Aberto: Story = { render: () => <ExemploAberto /> };

function ExemploInterativo() {
  const [ultima, setUltima] = useState("nenhuma");
  const itens = acoes.map((i) => ("rotulo" in i && i.rotulo === "Editar" ? { ...i, onSelect: () => setUltima("editar") } : i));
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <Menu rotulo="Ações da tarefa" itens={itens} gatilho={gatilho} />
      <span style={{ fontSize: 13 }}>Última ação: {ultima}</span>
    </div>
  );
}

/** Fechado, abrindo pelo gatilho — o comportamento real do produto. */
export const Interativo: Story = { render: () => <ExemploInterativo /> };

/** Item desabilitado continua visível, mas não recebe foco. */
export const ComItemDesabilitado: Story = {
  args: {
    abertoInicial: true,
    itens: [
      { rotulo: "Editar", onSelect: () => {} },
      { rotulo: "Arquivar", desabilitado: true, onSelect: () => {} },
    ],
    gatilho,
  },
};
