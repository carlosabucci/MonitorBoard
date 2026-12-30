import type { Meta, StoryObj } from "@storybook/react-vite";
import { Field } from "./Field";

/**
 * Campo de formulário: rótulo, moldura de 32px, dica e erro.
 *
 * O anel de foco é do wrapper (`:focus-within`), não do input, para o ícone e o
 * sufixo ficarem dentro do mesmo contorno. Dica e erro são ligados ao campo por
 * `aria-describedby`, e o erro por `aria-invalid`; a mensagem ocupa sempre o
 * mesmo lugar, então o formulário não pula quando a validação aparece.
 */
const meta = {
  title: "Primitivos/Field",
  component: Field,
  tags: ["autodocs"],
  args: { rotulo: "Título", placeholder: "O que precisa ser feito", onChange: () => {} },
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

/** O campo de formulário do mockup: 32px, rótulo em cima. */
export const Padrao: Story = {};

/** Texto de apoio abaixo do campo. */
export const ComDica: Story = { args: { dica: "Até 80 caracteres." } };

/** Erro pinta a borda, troca a dica e é anunciado pelo leitor de tela. */
export const ComErro: Story = { args: { erro: "Informe um título.", value: "" } };

/** Obrigatório marca o rótulo e o campo com `aria-required`. */
export const Obrigatorio: Story = { args: { obrigatorio: true } };

/** Várias linhas: mesma moldura, altura livre (103px de partida). */
export const Multilinha: Story = { args: { multilinha: true, rotulo: "Descrição", placeholder: "Detalhe o que precisa ser feito" } };

/** 40px, para o campo que divide a linha com um botão grande. */
export const Alto: Story = { args: { tamanho: "alto" } };

/** 26px, para o campo que divide a linha com as pílulas de filtro. */
export const Pequeno: Story = { args: { tamanho: "sm" } };
