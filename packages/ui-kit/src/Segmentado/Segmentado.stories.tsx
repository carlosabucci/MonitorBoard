import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Segmentado } from "./Segmentado";

type Visao = "semana" | "mes" | "ano";

/**
 * Segmentado — o controle de três posições do mockup.
 *
 * Pílula de fundo com os botões dentro e o ativo virando pílula clara. Trilho e
 * pílula saem dos tokens do painel, então o controle funciona no tema escuro.
 */
const meta: Meta = {
  title: "Primitivos/Segmentado",
  component: Segmentado,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component: "Controle de escolha única entre poucas opções, com `role=\"tablist\"` e teclado por setas.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

function Exemplo({ larguraCheia = false }: { larguraCheia?: boolean }) {
  const [visao, setVisao] = useState<Visao>("mes");
  return (
    <Segmentado<Visao>
      rotulo="Período"
      valor={visao}
      aoMudar={setVisao}
      larguraCheia={larguraCheia}
      opcoes={[
        { valor: "semana", rotulo: "Semana" },
        { valor: "mes", rotulo: "Mês" },
        { valor: "ano", rotulo: "Ano" },
      ]}
    />
  );
}

/** O controle do cabeçalho da lista. */
export const Padrao: Story = { render: () => <Exemplo /> };

/** Ocupando a largura toda, com as opções divididas por igual. */
export const LarguraCheia: Story = { render: () => <Exemplo larguraCheia /> };
