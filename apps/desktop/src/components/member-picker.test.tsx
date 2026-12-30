/**
 * Seletor de responsável do formulário de tarefa (#175).
 *
 * O que dá para provar em jsdom: o gatilho tem nome acessível com o rótulo e a
 * escolha, anuncia aberto/fechado e controla a lista; as opções dizem qual está
 * escolhida; setas percorrem, Enter escolhe e Esc fecha devolvendo o foco. O
 * desenho é inline e não muda aqui.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MemberPicker } from "./MemberPicker";
import type { TeamMember } from "../api";

const equipe: TeamMember[] = [
  {
    id: "m1", name: "Ana Ribeiro", initials: "AR", role: "Design", roleBg: "#eee", roleColor: "#333",
    dept: "Produto", status: "online", avatarGradient: "linear-gradient(90deg,#000,#111)",
  },
  {
    id: "m2", name: "Bruno Salles", initials: "BS", role: "Dev", roleBg: "#eef", roleColor: "#225",
    dept: "Engenharia", status: "away", avatarGradient: "linear-gradient(90deg,#111,#222)",
  },
  {
    id: "m3", name: "Carla Nunes", initials: "CN", role: "Dev", roleBg: "#eef", roleColor: "#225",
    dept: "Engenharia", status: "offline", avatarGradient: "linear-gradient(90deg,#222,#333)",
  },
];

describe("MemberPicker", () => {
  it("o gatilho é nomeado pelo rótulo e pela escolha, e nasce fechado", () => {
    render(<MemberPicker team={equipe} value="m2" onChange={() => undefined} />);

    const gatilho = screen.getByRole("button", { name: /Responsável\s+Bruno Salles/ });
    expect(gatilho).toHaveAttribute("aria-expanded", "false");
    expect(gatilho).toHaveAttribute("aria-haspopup", "listbox");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("abre uma lista com os membros e a opção sem responsável", async () => {
    render(<MemberPicker team={equipe} value="m2" onChange={() => undefined} />);

    await userEvent.click(screen.getByRole("button", { name: /Responsável/ }));

    expect(screen.getByRole("button", { name: /Responsável/ })).toHaveAttribute("aria-expanded", "true");
    const lista = screen.getByRole("listbox", { name: "Responsável" });
    expect(lista).toBeInTheDocument();
    expect(screen.getAllByRole("option")).toHaveLength(4);
    expect(screen.getByRole("option", { name: /Bruno Salles/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("option", { name: /Sem responsável/ })).toHaveAttribute("aria-selected", "false");
    // Os cargos agrupam as opções, como no desenho.
    expect(screen.getByRole("group", { name: "Dev" })).toBeInTheDocument();
  });

  it("a busca não se anuncia como um segundo combobox", async () => {
    render(<MemberPicker team={equipe} value="" onChange={() => undefined} />);
    await userEvent.click(screen.getByRole("button", { name: /Responsável/ }));

    // Quem anuncia "abre lista" é o gatilho; a busca é um campo de texto que
    // anda pela lista com `aria-activedescendant`. Dois comboboxes na mesma
    // caixa confundem o leitor de tela.
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Buscar por nome ou cargo" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Responsável/ })).toHaveAttribute("aria-haspopup", "listbox");
  });

  it("seta para baixo anda pela lista, Enter escolhe e o foco volta ao gatilho", async () => {
    const onChange = vi.fn();
    render(<MemberPicker team={equipe} value="" onChange={onChange} />);

    const gatilho = screen.getByRole("button", { name: /Responsável/ });
    await userEvent.click(gatilho);
    // A busca é o campo focado ao abrir.
    const busca = screen.getByRole("textbox", { name: "Buscar por nome ou cargo" });
    expect(busca).toHaveFocus();

    await userEvent.keyboard("{ArrowDown}{Enter}");

    expect(onChange).toHaveBeenCalledWith("m1");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(gatilho).toHaveFocus();
  });

  it("Esc fecha sem trocar e devolve o foco ao gatilho", async () => {
    const onChange = vi.fn();
    render(<MemberPicker team={equipe} value="m1" onChange={onChange} />);

    const gatilho = screen.getByRole("button", { name: /Responsável/ });
    await userEvent.click(gatilho);
    await userEvent.keyboard("{Escape}");

    expect(onChange).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(gatilho).toHaveFocus();
  });

  it("a busca filtra e diz quando não sobra ninguém", async () => {
    render(<MemberPicker team={equipe} value="" onChange={() => undefined} />);

    await userEvent.click(screen.getByRole("button", { name: /Responsável/ }));
    await userEvent.type(screen.getByRole("textbox", { name: "Buscar por nome ou cargo" }), "carla");

    expect(screen.getByRole("option", { name: /Carla Nunes/ })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: /Ana Ribeiro/ })).not.toBeInTheDocument();

    await userEvent.clear(screen.getByRole("textbox", { name: "Buscar por nome ou cargo" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Buscar por nome ou cargo" }), "zzz");

    expect(screen.getByRole("status")).toHaveTextContent("Nenhum resultado");
    expect(screen.queryByRole("option")).not.toBeInTheDocument();
  });
});
