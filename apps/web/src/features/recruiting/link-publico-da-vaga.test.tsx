import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LinkPublicoDaVaga } from "./link-publico-da-vaga";

const { linkPublicoApi } = vi.hoisted(() => ({
  linkPublicoApi: { gerar: vi.fn(), desligar: vi.fn() },
}));

vi.mock("../../api", () => ({ linkPublicoApi }));

const link = { url: "https://vagas.exemplo.com/v/engenheiro-4f2a", token: "4f2a", expiresAt: null };

/**
 * O link público da vaga (#966).
 *
 * O que a tela tem de garantir: o endereço aparece inteiro para copiar, copiar
 * põe o endereço na área de transferência, e desligar tira o link da tela —
 * porque é isso que derruba quem já recebeu o endereço.
 */
beforeEach(() => {
  linkPublicoApi.gerar.mockResolvedValue(link);
  linkPublicoApi.desligar.mockResolvedValue({ message: "Link desligado" });
  // jsdom não traz clipboard; a tela usa o do navegador para copiar o link.
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText: vi.fn(async () => undefined) },
  });
});

describe("Link público da vaga", () => {
  it("gera o link e mostra o endereço inteiro", async () => {
    const usuario = userEvent.setup();
    render(<LinkPublicoDaVaga vagaId="v-001" />);

    await usuario.click(screen.getByRole("button", { name: "Gerar link" }));

    await waitFor(() => expect(linkPublicoApi.gerar).toHaveBeenCalledWith("v-001"));
    expect(await screen.findByLabelText("Endereço do link público")).toHaveValue(link.url);
  });

  it("copiar põe o endereço na área de transferência e confirma", async () => {
    const usuario = userEvent.setup();
    // O espião é local: o `restoreMocks` da configuração limpa o de fora.
    const escrever = vi.fn(async () => undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: escrever } });
    render(<LinkPublicoDaVaga vagaId="v-001" />);
    await usuario.click(screen.getByRole("button", { name: "Gerar link" }));
    await usuario.click(await screen.findByRole("button", { name: "Copiar" }));

    expect(escrever).toHaveBeenCalledWith(link.url);
    expect(await screen.findByRole("status")).toHaveTextContent("Link copiado.");
  });

  it("desligar tira o link da tela e avisa o que aconteceu", async () => {
    const usuario = userEvent.setup();
    render(<LinkPublicoDaVaga vagaId="v-001" />);
    await usuario.click(screen.getByRole("button", { name: "Gerar link" }));
    await usuario.click(await screen.findByRole("button", { name: "Desligar link" }));

    await waitFor(() => expect(linkPublicoApi.desligar).toHaveBeenCalledWith("v-001"));
    expect(screen.queryByLabelText("Endereço do link público")).not.toBeInTheDocument();
    expect(await screen.findByRole("status")).toHaveTextContent("Link desligado");
  });

  it("falha da API aparece como aviso, sem inventar link", async () => {
    const usuario = userEvent.setup();
    linkPublicoApi.gerar.mockRejectedValueOnce(new Error("500"));
    render(<LinkPublicoDaVaga vagaId="v-001" />);

    await usuario.click(screen.getByRole("button", { name: "Gerar link" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível falar com a API agora.");
    expect(screen.queryByLabelText("Endereço do link público")).not.toBeInTheDocument();
  });
});
