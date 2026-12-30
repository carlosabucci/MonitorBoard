import type { Meta, StoryObj } from "@storybook/react-vite";
import { ColunaKanban, CartaoKanban } from "./Kanban";

/**
 * Quadro por etapa: coluna e cartão.
 *
 * A coluna tem altura de quadro mesmo vazia, então o grid não quebra quando uma
 * etapa não tem cartão. Só é zona de destino quando recebe `aoReceber`.
 */
const meta: Meta = {
  title: "Composição/Kanban",
  component: ColunaKanban,
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "`ColunaKanban` é a etapa do quadro (título, ponto de cor, contador, vazio e zona de destino). `CartaoKanban` é o cartão arrastável, com título, meta, etiquetas, dono e selo.",
      },
    },
  },
};

export default meta;
type Story = StoryObj;

/** O quadro de Contratação: três etapas, uma vazia. */
export const Quadro: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 12 }}>
      <ColunaKanban titulo="Triagem" cor="#2f6fdb" contagem={2} aoReceber={() => {}}>
        <CartaoKanban id="c1" titulo="Ana Ribeiro" meta="Vendas · há 2 dias" tags={["CLT"]} dono={{ nome: "Rafael Lima", iniciais: "CA" }} selo="Novo" />
        <CartaoKanban id="c2" titulo="João Prado" meta="Operação · há 1 dia" tags={["PJ"]} dono={{ nome: "Marina Alves", iniciais: "MA" }} />
      </ColunaKanban>
      <ColunaKanban titulo="Entrevista" cor="#c98a00" contagem={1} aoReceber={() => {}}>
        <CartaoKanban id="c3" titulo="Luiza Sá" meta="Financeiro · hoje" tags={["CLT"]} dono={{ nome: "Ana Ribeiro", iniciais: "AR" }} />
      </ColunaKanban>
      <ColunaKanban titulo="Proposta" cor="#0f7a4f" contagem={0} vazio="Ninguém nesta etapa" aoReceber={() => {}} />
    </div>
  ),
};

/** Coluna vazia sem zona de destino: nada de borda tracejada onde não há o que fazer. */
export const ColunaSemDestino: Story = {
  render: () => <ColunaKanban titulo="Contratado" contagem={0} vazio="Ninguém nesta etapa" />,
};
