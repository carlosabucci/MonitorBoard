/**
 * A seção de integrações nasce de `CANAIS_DEMO` e a conexão ainda não é real
 * (#404). Como no Pulse e na ocupação do Calendário, a tela tem de dizer que o
 * conteúdo é de demonstração — número e canal de exemplo nunca aparecem sem
 * aviso.
 */
import "@testing-library/jest-dom/vitest";
import { ToastProvider } from "@monitorboard/ui-kit";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SettingsPage } from "./settings-page";

describe("integrações de Configurações", () => {
  it("diz que os canais são demonstração", () => {
    render(
      <ToastProvider>
        <SettingsPage />
      </ToastProvider>,
    );

    const aba = screen
      .getAllByRole("button")
      .find((b) => (b.textContent ?? "").trim().startsWith("Integrações"));
    expect(aba).toBeTruthy();
    if (aba) fireEvent.click(aba);

    expect(screen.getByText(/dados de demonstração/)).toBeInTheDocument();
  });
});
