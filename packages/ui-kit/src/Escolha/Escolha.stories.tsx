import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox, Radio } from "./Escolha";

/**
 * Caixa de seleção e opção única, com o desenho do kit.
 *
 * O `<input>` nativo continua embaixo do marcador desenhado: foco, teclado e
 * leitor de tela seguem os do navegador, e o que muda é só a forma.
 */
const meta = {
  title: "Primitivos/Escolha",
  component: Checkbox,
  tags: ["autodocs"],
  args: { rotulo: "Convidar por e-mail", marcado: false, aoMudar: () => {} },
} satisfies Meta<typeof Checkbox>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A caixa do formulário. */
export const Caixa: Story = {};

/** Marcada. */
export const CaixaMarcada: Story = { args: { marcado: true } };

/** Com linha de apoio. */
export const ComDescricao: Story = { args: { descricao: "Um convite por pessoa nova do arquivo." } };

/** Desabilitada. */
export const Desabilitada: Story = { args: { desabilitado: true } };

/** A opção única usa o mesmo desenho, redondo. */
export const OpcaoUnica: Story = {
  render: () => (
    <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <Radio nome="duplicata" rotulo="Pular o que já existe" marcado aoMudar={() => {}} />
      <Radio nome="duplicata" rotulo="Atualizar o que já existe" marcado={false} aoMudar={() => {}} />
    </div>
  ),
};
