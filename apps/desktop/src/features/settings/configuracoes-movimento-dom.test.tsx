import "@testing-library/jest-dom/vitest";
import { ToastProvider } from "@monitorboard/ui-kit";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SettingsPage } from "./settings-page";

/**
 * O CSS de movimento só vale se os seletores casarem com o que a tela
 * renderiza. Este teste monta Configurações e confere a estrutura que as regras
 * `.mb-config-secao`, `.mb-config-interruptor` e `.mb-config-botao` pressupõem.
 */
describe("estrutura que o movimento de Configurações precisa", () => {
  it("a seção, o interruptor e o botão existem no DOM", () => {
    const { container } = render(
      <ToastProvider>
        <SettingsPage />
      </ToastProvider>,
    );

    expect(container.querySelector(".mb-config-secao")).not.toBeNull();

    // O interruptor mora na seção de notificações, não na de conta.
    const notificacoes = screen.getAllByRole("button").find((b) => (b.textContent ?? "").trim().startsWith("Notificações"));
    expect(notificacoes).toBeTruthy();
    if (notificacoes) fireEvent.click(notificacoes);

    expect(container.querySelector(".mb-config-interruptor")).not.toBeNull();
    expect(container.querySelector(".mb-config-botao")).not.toBeNull();
  });

  it("trocar de seção remonta o conteúdo, que é o que dispara o fade", () => {
    const { container } = render(
      <ToastProvider>
        <SettingsPage />
      </ToastProvider>,
    );

    const antes = container.querySelector(".mb-config-secao");
    const abas = screen.getAllByRole("button");
    const seguranca = abas.find((b) => (b.textContent ?? "").trim().startsWith("Segurança"));
    expect(seguranca).toBeTruthy();
    if (seguranca) fireEvent.click(seguranca);

    const depois = container.querySelector(".mb-config-secao");
    // `key={secao}` no container: nó novo a cada troca, senão não há entrada.
    expect(depois).not.toBe(antes);
  });
});
