/**
 * Excluir conta, na tela nova. O confirm antigo só limpava o token; aqui o
 * teste garante que (a) nada acontece sem a palavra digitada e (b) o erro de
 * quem exclui aparece em vez de sumir.
 */
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { DeleteAccountModal } from "./delete-account-modal";

async function abrir(ui: ReactElement) {
  const r = render(ui);
  await act(async () => {
    await new Promise((res) => setTimeout(res, 60));
  });
  return r;
}

describe("DeleteAccountModal", () => {
  it("só deixa excluir depois de digitar EXCLUIR", async () => {
    const excluir = vi.fn().mockResolvedValue(undefined);
    await abrir(<DeleteAccountModal aberto aoFechar={() => undefined} aoExcluirConta={excluir} />);

    const botao = screen.getByRole("button", { name: "Excluir conta" });
    expect(botao).toBeDisabled();

    await userEvent.type(screen.getByLabelText(/Confirmação/), "excluir");
    expect(botao).toBeEnabled();

    await userEvent.click(botao);
    await waitFor(() => expect(excluir).toHaveBeenCalledTimes(1));
  });

  it("palavra errada mantém o botão desligado", async () => {
    const excluir = vi.fn();
    await abrir(<DeleteAccountModal aberto aoFechar={() => undefined} aoExcluirConta={excluir} />);

    await userEvent.type(screen.getByLabelText(/Confirmação/), "apagar");

    expect(screen.getByRole("button", { name: "Excluir conta" })).toBeDisabled();
    expect(excluir).not.toHaveBeenCalled();
  });

  it("erro de quem exclui aparece no campo e o modal não fecha", async () => {
    const excluir = vi.fn().mockRejectedValue(new Error("Sessão expirada"));
    const fechar = vi.fn();
    await abrir(<DeleteAccountModal aberto aoFechar={fechar} aoExcluirConta={excluir} />);

    await userEvent.type(screen.getByLabelText(/Confirmação/), "EXCLUIR");
    await userEvent.click(screen.getByRole("button", { name: "Excluir conta" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Sessão expirada");
    expect(fechar).not.toHaveBeenCalled();
  });
});

describe("DeleteAccountModal — saída do diálogo", () => {
  it("clique fora não fecha: apagar conta não sai de um clique distraído", async () => {
    const aoFechar = vi.fn();
    await abrir(<DeleteAccountModal aberto aoFechar={aoFechar} aoExcluirConta={vi.fn()} />);
    const veu = document.querySelector(".mb-modal__fundo") as HTMLElement;
    await userEvent.click(veu);
    expect(aoFechar).not.toHaveBeenCalled();
  });

  it("Esc continua fechando: o teclado tem saída", async () => {
    const aoFechar = vi.fn();
    await abrir(<DeleteAccountModal aberto aoFechar={aoFechar} aoExcluirConta={vi.fn()} />);
    await userEvent.keyboard("{Escape}");
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });
});
