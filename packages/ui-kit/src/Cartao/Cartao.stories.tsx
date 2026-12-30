import type { Meta, StoryObj } from "@storybook/react-vite";
import { CartaoNumero, CartaoPainel, FaiscaSerie, FAISCAS } from "./Cartao";

/**
 * Cartões de painel e de número, como primitivo do kit.
 *
 * Antes viviam numa cópia dentro do app e cada tela nova repetia o markup. Os
 * tokens do app (`--p-*`) vêm primeiro, com o token do kit como reserva: é o
 * que mantém a Visão geral aprovada e deixa o cartão funcionar fora do app.
 */
const meta: Meta = {
  title: "Composição/Cartões do painel",
  component: CartaoPainel,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "`CartaoPainel` é a superfície de seção (título `h2`, subtítulo e ações). `CartaoNumero` é o cartão de número da Visão geral, com faísca decorativa ou série real.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

/** Superfície de seção: título, subtítulo e ação no canto. */
export const Painel: Story = {
  render: () => (
    <CartaoPainel titulo="Tarefas por área" subtitulo="Últimos 30 dias">
      <div style={{ fontSize: 13, marginTop: 10 }}>Conteúdo do cartão.</div>
    </CartaoPainel>
  ),
};

/** Cartão de número com a faísca decorativa do mockup. */
export const Numero: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
      <CartaoNumero titulo="Tarefas abertas" valor={24} forma="abertas" />
      <CartaoNumero titulo="Concluídas no mês" valor={61} forma="concluidas" />
      <CartaoNumero titulo="Tempo médio de fechamento" valor="4,2 d" forma="projetos" />
    </div>
  ),
};

/** Série real: a faísca vem do dado, não do desenho. */
export const ComSerie: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
      <CartaoNumero titulo="Receita do mês" valor="R$ 48.200" serie={[12, 18, 15, 22, 20, 26, 31]} />
      <CartaoNumero titulo="Despesa do mês" valor="R$ 21.400" serie={[18, 17, 19, 16, 21, 19, 20]} corFaisca="#c0392b" />
    </div>
  ),
};

/** Variação percentual, com a seta e a cor do sinal. */
export const ComDelta: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 12 }}>
      <CartaoNumero titulo="Receita" valor="R$ 48.200" variacao="delta" delta={12.4} />
      <CartaoNumero titulo="Despesa" valor="R$ 21.400" variacao="delta" delta={-4.1} />
    </div>
  ),
};

/** As formas decorativas disponíveis, uma por linha. */
export const Formas: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
      {(Object.keys(FAISCAS) as Array<keyof typeof FAISCAS>).map((forma) => (
        <CartaoNumero key={forma} titulo={forma} valor={42} forma={forma} />
      ))}
    </div>
  ),
};

/** Faísca solta, para quem desenha o próprio cartão. */
export const Faisca: Story = {
  render: () => <FaiscaSerie valores={[4, 9, 6, 12, 10, 15, 13, 18]} />,
};
