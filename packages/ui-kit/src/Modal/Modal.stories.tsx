import { useState } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button } from "../Button";
import { Field } from "../Field";
import { Modal } from "./Modal";

/**
 * Modal do design aprovado.
 *
 * Entra com mola, o fundo escurece e ganha blur, o foco fica preso dentro
 * enquanto está aberto e volta para onde estava ao fechar. Esc e clique no véu
 * fecham; clique dentro do cartão não.
 */
const meta = {
  title: "Primitivos/Modal",
  component: Modal,
  tags: ["autodocs"],
  args: { aberto: true, onFechar: () => {}, titulo: "Nova tarefa", children: null },
  argTypes: { tamanho: { control: "inline-radio", options: ["sm", "md", "lg"] } },
} satisfies Meta<typeof Modal>;

export default meta;
type Story = StoryObj<typeof meta>;

function ExemploNovaTarefa() {
  const [aberto, setAberto] = useState(true);
  return (
    <>
      <Button variante="primaria" onClick={() => setAberto(true)}>Abrir modal</Button>
      <Modal
        aberto={aberto}
        onFechar={() => setAberto(false)}
        titulo="Nova tarefa"
        descricao="O que precisa ser feito, para quem e até quando."
        acoes={
          <>
            <Button tamanho="sm" onClick={() => setAberto(false)}>Cancelar</Button>
            <Button tamanho="sm" variante="primaria">Criar</Button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <Field rotulo="Título" placeholder="Revisar o contrato da Aurora" onChange={() => {}} />
          <Field rotulo="Descrição" multilinha onChange={() => {}} />
        </div>
      </Modal>
    </>
  );
}

/** O modal de formulário do mockup, com rodapé de duas ações. */
export const Formulario: Story = { render: () => <ExemploNovaTarefa /> };

function ExemploConfirmacao() {
  const [aberto, setAberto] = useState(true);
  return (
    <>
      <Button variante="perigo" onClick={() => setAberto(true)}>Excluir projeto</Button>
      <Modal
        aberto={aberto}
        onFechar={() => setAberto(false)}
        titulo="Excluir projeto?"
        descricao="As tarefas do projeto ficam sem projeto. Isso não pode ser desfeito."
        tamanho="sm"
        fecharNoVeu={false}
        acoes={
          <>
            <Button tamanho="sm" onClick={() => setAberto(false)}>Cancelar</Button>
            <Button tamanho="sm" variante="perigo">Excluir</Button>
          </>
        }
      >
        <div />
      </Modal>
    </>
  );
}

/** Confirmação destrutiva: `fecharNoVeu={false}`, e o Esc continua saindo. */
export const Confirmacao: Story = { render: () => <ExemploConfirmacao /> };
