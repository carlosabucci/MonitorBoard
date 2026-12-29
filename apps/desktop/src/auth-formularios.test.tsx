/**
 * Formulários do login e do cadastro (#175).
 *
 * O que dá para provar em jsdom: rótulo ligado ao campo (nome acessível), o
 * `autocomplete` que o navegador usa para preencher, o nome dos botões que só
 * têm ícone e o anúncio do erro. A ordem de foco e o anel são de navegador.
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthScreen } from "./AuthScreen";

const montar = () => render(<AuthScreen onLogin={vi.fn()} dark={false} onToggleDark={vi.fn()} />);

describe("login", () => {
  it("cada campo é alcançado pelo rótulo visível", () => {
    montar();
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "password");
  });

  it("os campos de credencial têm autocomplete, para o gerenciador de senhas preencher", () => {
    montar();
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Senha")).toHaveAttribute("autocomplete", "current-password");
  });

  it("o botão do olho tem nome e estado, em vez de só o ícone", async () => {
    montar();
    const olho = screen.getByRole("button", { name: "Mostrar senha" });
    expect(olho).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(olho);
    const fechado = screen.getByRole("button", { name: "Ocultar senha" });
    expect(fechado).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Senha")).toHaveAttribute("type", "text");
  });
});

describe("cadastro", () => {
  const irParaCadastro = async () => {
    montar();
    await userEvent.click(screen.getByRole("button", { name: "Criar nova conta" }));
  };

  it("nome e email são alcançados pelo rótulo e têm autocomplete", async () => {
    await irParaCadastro();
    expect(screen.getByLabelText("Nome completo")).toHaveAttribute("autocomplete", "name");
    expect(screen.getByLabelText("Email corporativo")).toHaveAttribute("autocomplete", "email");
  });

  it("o código da empresa é um grupo nomeado, com cada caixa identificada", async () => {
    await irParaCadastro();
    expect(screen.getByRole("group", { name: "Código da empresa" })).toBeInTheDocument();
    expect(screen.getByLabelText("Letra 1 de 4 do código")).toBeInTheDocument();
    expect(screen.getByLabelText("Número 4 de 4 do código")).toBeInTheDocument();
  });
});

describe("cadastro — erro de validação", () => {
  it("submeter vazio marca os campos como inválidos e aponta para a mensagem", async () => {
    render(<AuthScreen onLogin={vi.fn()} dark={false} onToggleDark={vi.fn()} />);
    await userEvent.click(screen.getByRole("button", { name: "Criar nova conta" }));
    await userEvent.click(screen.getByRole("button", { name: "Continuar" }));

    const erro = await screen.findByRole("alert");
    expect(erro).toHaveAttribute("id", "reg1-erro");

    // Só o campo que falhou fica marcado: submeter vazio erra no nome, e os
    // outros dois não podem aparecer como inválidos.
    const nome = screen.getByLabelText("Nome completo");
    expect(nome).toHaveAttribute("aria-invalid", "true");
    expect(nome).toHaveAttribute("aria-describedby", "reg1-erro");
    expect(screen.getByLabelText("Email corporativo")).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("group", { name: "Código da empresa" })).not.toHaveAttribute("aria-invalid");
    expect(screen.getByLabelText("Letra 1 de 4 do código")).not.toHaveAttribute("aria-invalid");
  });
});
