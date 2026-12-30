import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../Button";
import { ToastProvider, useToast } from "./Toast";

/**
 * Fila de toasts do produto.
 *
 * Uma fila só no shell e um único `aria-live`: três regiões vivas na mesma
 * página fazem o leitor de tela interromper a si mesmo. `danger` não desaparece
 * sozinho — erro que some antes de ser lido é erro que volta.
 */
const meta = {
  title: "Primitivos/Toast",
  component: ToastProvider,
  tags: ["autodocs"],
  args: { children: null },
  parameters: {
    docs: {
      description: {
        component:
          "O `ToastProvider` fica no shell e o `useToast` abre o toast de qualquer tela. O decorator do Storybook já monta o provider, então a story só precisa chamar o hook.",
      },
    },
  },
} satisfies Meta<typeof ToastProvider>;

export default meta;
type Story = StoryObj<typeof meta>;

function Botoes() {
  const toast = useToast();
  return (
    <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
      <Button onClick={() => toast.show({ title: "Tarefa criada" })}>Sucesso</Button>
      <Button onClick={() => toast.show({ title: "Alterações salvas", description: "As 3 tarefas foram atualizadas." })}>
        Com descrição
      </Button>
      <Button
        onClick={() =>
          toast.show({ title: "Não foi possível salvar", description: "A API não respondeu. Tente de novo.", tone: "danger" })
        }
      >
        Erro
      </Button>
    </div>
  );
}

/** Clique para abrir: sucesso, com descrição e erro (que não fecha sozinho). */
export const Tons: Story = { render: () => <Botoes /> };
