import type { Meta, StoryObj } from "@storybook/react-vite";
import { TabelaGrade } from "./TabelaGrade";

/**
 * Tabela em grade: cabeçalho em faixa cheia, linhas separadas por 1px e a
 * primeira sem separador. Usa grid e não `<table>` de propósito: as colunas do
 * painel têm larguras proporcionais e o cabeçalho precisa sangrar até a borda.
 */
const meta = {
  title: "Composição/TabelaGrade",
  component: TabelaGrade,
  tags: ["autodocs"],
  args: {
    colunas: ["Área", "Concluídas", "Abertas"],
    larguras: "2fr 1fr 1fr",
    linhas: [
      <>
        <span>Vendas</span>
        <span>18</span>
        <span>4</span>
      </>,
      <>
        <span>Operação</span>
        <span>12</span>
        <span>7</span>
      </>,
      <>
        <span>Financeiro</span>
        <span>9</span>
        <span>2</span>
      </>,
    ],
  },
} satisfies Meta<typeof TabelaGrade>;

export default meta;
type Story = StoryObj<typeof meta>;

/** O padrão do painel, com o cabeçalho sangrando 18px. */
export const Padrao: Story = {};

/** Linha concluída fica mais fraca, por `corLinha`. */
export const ComLinhaFraca: Story = { args: { corLinha: (i: number) => (i === 1 ? "#9a9aa0" : undefined) } };
