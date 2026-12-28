/**
 * O 2FA existia só no `SecurityModal` do `PageSettings`. Estes testes prendem o
 * fluxo: pedir o QR, confirmar com 6 dígitos, e desativar com o código atual.
 */
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { TwoFactorModal } from "./two-factor-modal";

async function abrir(ui: ReactElement) {
  const r = render(ui);
  await act(async () => {
    await new Promise((res) => setTimeout(res, 60));
  });
  return r;
}

const base = {
  aberto: true,
  aoFechar: () => undefined,
  aoIniciar: vi.fn().mockResolvedValue({ qrCode: "data:image/png;base64,AAA" }),
  aoAtivar: vi.fn().mockResolvedValue(undefined),
  aoDesativar: vi.fn().mockResolvedValue(undefined),
};

describe("TwoFactorModal", () => {
  it("pede o QR, mostra a imagem e ativa com o código", async () => {
    const aoMudar = vi.fn();
    await abrir(<TwoFactorModal {...base} ativo={false} aoMudar={aoMudar} />);

    await userEvent.click(screen.getByRole("button", { name: "Começar" }));
    expect(await screen.findByAltText(/QR code/)).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText(/Código de 6 dígitos/), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Ativar" }));

    await waitFor(() => expect(base.aoAtivar).toHaveBeenCalledWith("123456"));
    expect(aoMudar).toHaveBeenCalledWith(true);
    expect(await screen.findByText("Verificação em duas etapas ativada.")).toBeInTheDocument();
  });

  it("código curto não chama a API", async () => {
    const ativar = vi.fn();
    await abrir(<TwoFactorModal {...base} ativo={false} aoAtivar={ativar} />);

    await userEvent.click(screen.getByRole("button", { name: "Começar" }));
    await userEvent.type(await screen.findByLabelText(/Código de 6 dígitos/), "123");
    await userEvent.click(screen.getByRole("button", { name: "Ativar" }));

    expect(ativar).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("6 dígitos");
  });

  it("desativar pede o código atual e avisa a tela", async () => {
    const desativar = vi.fn().mockResolvedValue(undefined);
    const aoMudar = vi.fn();
    await abrir(<TwoFactorModal {...base} ativo aoDesativar={desativar} aoMudar={aoMudar} />);

    await userEvent.type(screen.getByLabelText(/Código de 6 dígitos/), "654321");
    await userEvent.click(screen.getByRole("button", { name: "Desativar" }));

    await waitFor(() => expect(desativar).toHaveBeenCalledWith("654321"));
    expect(aoMudar).toHaveBeenCalledWith(false);
  });

  it("erro de quem chama aparece no campo", async () => {
    const ativar = vi.fn().mockRejectedValue(new Error("Código expirado"));
    await abrir(<TwoFactorModal {...base} ativo={false} aoAtivar={ativar} />);

    await userEvent.click(screen.getByRole("button", { name: "Começar" }));
    await userEvent.type(await screen.findByLabelText(/Código de 6 dígitos/), "000000");
    await userEvent.click(screen.getByRole("button", { name: "Ativar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Código expirado");
  });
});
