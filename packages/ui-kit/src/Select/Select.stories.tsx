import type { Meta, StoryObj } from "@storybook/react-vite";
import { Select } from "./Select";

/**
 * Escolha entre poucas opções, na mesma moldura do `Field`.
 *
 * A seta é desenhada pelo kit: a nativa muda de forma em cada navegador e não
 * cabe na medida do campo do print. A opção vazia ("Escolha o país") existe para
 * o campo obrigatório não nascer preenchido com a primeira opção da lista.
 */
const OPCOES = [
  { valor: "BR", rotulo: "Brasil" },
  { valor: "US", rotulo: "Estados Unidos" },
];

const meta = {
  title: "Primitivos/Select",
  component: Select,
  tags: ["autodocs"],
  args: { rotulo: "País", opcoes: OPCOES, vazio: "Escolha o país", value: "", onChange: () => {} },
} satisfies Meta<typeof Select>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A escolha do formulário: 32px, rótulo em cima e a primeira opção vazia. */
export const Padrao: Story = {};

/** Com valor escolhido. */
export const ComValor: Story = { args: { value: "BR" } };

/** Texto de apoio abaixo do campo. */
export const ComDica: Story = { args: { dica: "Depende do país." } };

/** Erro pinta a borda, troca a dica e é anunciado pelo leitor de tela. */
export const ComErro: Story = { args: { erro: "Escolha o país." } };

/** Sem país escolhido o campo fica desabilitado: é assim que a lista de contratos espera. */
export const Desabilitado: Story = { args: { disabled: true } };
