/**
 * Seletor de pílulas do formulário de tarefa (#175).
 *
 * O que dá para provar em jsdom: a escolha é um grupo de opções único, cada
 * opção anuncia se está escolhida, clicar troca a escolha e o teclado alcança
 * as opções na ordem do Tab. O desenho é inline e não muda aqui.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PillPicker } from "./PillPicker";

const opcoes = [
  { key: "baixa", label: "Baixa" },
  { key: "normal", label: "Normal" },
  { key: "alta", label: "Alta" },
] as const;

describe("PillPicker", () => {
  it("é um grupo de opções com nome, não uma fileira de botões soltos", () => {
    render(<PillPicker label="Prioridade" options={[...opcoes]} value="normal" onChange={() => undefined} />);
    expect(screen.getByRole("radiogroup", { name: "Prioridade" })).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
  });

  it("só a opção escolhida está marcada", () => {
    render(<PillPicker label="Prioridade" options={[...opcoes]} value="normal" onChange={() => undefined} />);
    expect(screen.getByRole("radio", { name: "Normal" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Baixa" })).not.toBeChecked();
    expect(screen.getByRole("radio", { name: "Alta" })).not.toBeChecked();
  });

  it("clicar troca a escolha", async () => {
    const onChange = vi.fn();
    render(<PillPicker label="Prioridade" options={[...opcoes]} value="normal" onChange={onChange} />);
    await userEvent.click(screen.getByRole("radio", { name: "Alta" }));
    expect(onChange).toHaveBeenCalledWith("alta");
  });

  it("o teclado alcança cada opção", async () => {
    render(<PillPicker label="Prioridade" options={[...opcoes]} value="baixa" onChange={() => undefined} />);
    await userEvent.tab();
    expect(screen.getByRole("radio", { name: "Baixa" })).toHaveFocus();
    await userEvent.tab();
    expect(screen.getByRole("radio", { name: "Normal" })).toHaveFocus();
  });
});
