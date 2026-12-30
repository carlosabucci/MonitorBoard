import type { ComponentProps } from "react";
import type { Meta, StoryObj } from "@storybook/react-vite";
import { Avatar, AvatarGroup } from "./Avatar";

/**
 * Avatar: círculo com iniciais sobre gradiente, ou foto.
 *
 * O nome acessível existe nos dois modos — iniciais viram `role="img"` com o
 * nome completo, foto vira `alt`. Com `status`, a presença entra no rótulo
 * ("Ana Ribeiro — online"), porque bolinha sozinha só comunica para quem vê cor.
 */
const meta = {
  title: "Primitivos/Avatar",
  component: Avatar,
  tags: ["autodocs"],
  args: { name: "Ana Ribeiro" },
  argTypes: {
    size: { control: "inline-radio", options: ["xs", "sm", "md", "lg"] },
    status: { control: "inline-radio", options: ["online", "away", "offline"] },
  },
} satisfies Meta<typeof Avatar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Iniciais da primeira e da última palavra do nome. */
export const Iniciais: Story = {};

/** Presença entra no nome acessível, não só na cor. */
export const ComPresenca: Story = { args: { status: "online" } };

/** Foto quando existe; erro de imagem cai para as iniciais. */
export const ComFoto: Story = {
  args: { name: "Rafael Lima", src: "https://i.pravatar.cc/80?img=12" },
};

/** 20, 24, 32 e 40. */
export const Tamanhos: Story = {
  render: (args: ComponentProps<typeof Avatar>) => (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <Avatar {...args} size="xs" />
      <Avatar {...args} size="sm" />
      <Avatar {...args} size="md" />
      <Avatar {...args} size="lg" />
    </div>
  ),
};

/** Grupo com contador do que não coube. */
export const Grupo: Story = {
  render: () => <AvatarGroup nomes={["Ana Ribeiro", "Rafael Lima", "Marina Alves", "João Prado", "Luiza Sá"]} max={3} />,
};
