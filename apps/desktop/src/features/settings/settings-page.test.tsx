/**
 * A tela de preferências tem um menu de ações no topo. "Sair da conta" era um
 * item ligado a `() => undefined`: clicava e não acontecia nada. Este teste
 * prende o fio: o item chama o logout que a tela recebeu.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./settings-page";

describe("SettingsPage", () => {
  it("o item Sair da conta chama o logout recebido", async () => {
    const sair = vi.fn();
    render(<SettingsPage aoSair={sair} />);

    await userEvent.click(screen.getByRole("button", { name: "Ações das preferências" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sair da conta" }));

    expect(sair).toHaveBeenCalledTimes(1);
  });

  it("Salvar entrega o estado da tela para quem chamou", async () => {
    const salvar = vi.fn();
    render(<SettingsPage aoSalvar={salvar} />);

    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    expect(salvar.mock.calls[0][0]).toMatchObject({
      tema: "claro",
      densidade: "confortavel",
      idioma: "pt",
      notificacoes: { push: true, email: true, tarefas: true },
    });
    expect(await screen.findByRole("button", { name: "Salvo" })).toBeInTheDocument();
  });

  it("falha ao salvar aparece na tela, em vez de sumir", async () => {
    const salvar = vi.fn().mockRejectedValue(new Error("A API não respondeu"));
    render(<SettingsPage aoSalvar={salvar} />);

    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("A API não respondeu");
  });

  it("sem logout ligado, clicar em Sair não quebra a tela", async () => {
    render(<SettingsPage />);

    await userEvent.click(screen.getByRole("button", { name: "Ações das preferências" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sair da conta" }));

    expect(screen.getByText("Preferências")).toBeInTheDocument();
  });
});
