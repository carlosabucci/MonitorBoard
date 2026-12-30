import type { Meta, StoryObj } from "@storybook/react-vite";
import { EmptyState } from "./EmptyState";

/**
 * Estado vazio do design aprovado.
 *
 * A regra do produto: tela sem dado não é tela em branco, é tela que explica o
 * que aparece ali e o que fazer para encher. O componente não tem texto próprio
 * — título, descrição e rótulo chegam prontos e traduzidos da tela.
 */
const meta = {
  title: "Composição/EmptyState",
  component: EmptyState,
  tags: ["autodocs"],
  args: { titulo: "Nenhuma tarefa por aqui", descricao: "Crie a primeira e ela aparece nesta lista." },
  argTypes: { tamanho: { control: "inline-radio", options: ["sm", "md"] } },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Tela sem dado, com a ação que resolve. */
export const Padrao: Story = { args: { acao: { rotulo: "Criar tarefa", aoClicar: () => {} } } };

/** Só informa: sem ação, quando não há próximo passo óbvio. */
export const SemAcao: Story = {};

/** Dentro de um cartão, sem ilustração. */
export const Pequeno: Story = { args: { tamanho: "sm", titulo: "Sem resultados", descricao: "Ajuste o filtro e tente de novo." } };
