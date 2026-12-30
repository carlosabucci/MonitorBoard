import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Tabs, type Aba } from "./Tabs";

/**
 * Abas do design aprovado, controladas de fora.
 *
 * Teclado pelo `useRovingTabIndex`: um ponto de tabulação por conjunto, setas
 * andando entre as abas, Home/End nas pontas. Aba desabilitada fica fora da
 * rotação. Com muitas abas a faixa rola em vez de quebrar linha.
 */
const abas: Aba[] = [
  { value: "todas", label: "Todas", count: 24 },
  { value: "minhas", label: "Minhas", count: 8 },
  { value: "atrasadas", label: "Atrasadas", count: 3 },
];

const meta = {
  title: "Primitivos/Tabs",
  component: Tabs,
  tags: ["autodocs"],
  args: { value: "todas", onValueChange: () => {}, rotulo: "Filtro de tarefas", tabs: abas },
  argTypes: { variant: { control: "inline-radio", options: ["underline", "pill"] } },
} satisfies Meta<typeof Tabs>;

export default meta;
type Story = StoryObj<typeof meta>;

function ExemploAbas({ variant }: { variant?: "underline" | "pill" }) {
  const [aba, setAba] = useState("todas");
  return <Tabs value={aba} onValueChange={setAba} variant={variant} rotulo="Filtro de tarefas" tabs={abas} />;
}

/** Sublinhado: o padrão das telas. */
export const Sublinhado: Story = { render: () => <ExemploAbas /> };

/** Pílula: usado onde a aba é um filtro de lista. */
export const Pilula: Story = { render: () => <ExemploAbas variant="pill" /> };

/** Aba desabilitada fica fora da rotação das setas. */
export const ComDesabilitada: Story = {
  render: () => {
    const [aba, setAba] = useState("todas");
    return (
      <Tabs
        value={aba}
        onValueChange={setAba}
        rotulo="Filtro de tarefas"
        tabs={[
          { value: "todas", label: "Todas" },
          { value: "arquivadas", label: "Arquivadas", desabilitada: true },
          { value: "minhas", label: "Minhas" },
        ]}
      />
    );
  },
};
