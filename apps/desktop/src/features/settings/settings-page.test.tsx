/**
 * A tela de preferências tem um menu de ações no topo. "Sair da conta" era um
 * item ligado a `() => undefined`: clicava e não acontecia nada. Este teste
 * prende o fio: o item chama o logout que a tela recebeu.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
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

  it("sem logout ligado, clicar em Sair não quebra a tela", async () => {
    render(<SettingsPage />);

    await userEvent.click(screen.getByRole("button", { name: "Ações das preferências" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sair da conta" }));

    expect(screen.getByText("Preferências")).toBeInTheDocument();
  });
});
