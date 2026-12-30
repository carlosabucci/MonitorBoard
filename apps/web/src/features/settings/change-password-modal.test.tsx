/**
 * Alterar senha existia só no `SecurityModal` do `PageSettings`. Estes testes
 * prendem o comportamento que a tela antiga tinha: validação antes de chamar a
 * API, e o erro de quem salva aparecendo no formulário.
 */
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ChangePasswordModal } from "./change-password-modal";

async function abrir(ui: ReactElement) {
  const r = render(ui);
  await act(async () => {
    await new Promise((res) => setTimeout(res, 60));
  });
  return r;
}

async function preencher(atual: string, nova: string, confirmacao: string) {
  await userEvent.type(screen.getByLabelText(/Senha atual/), atual);
  await userEvent.type(screen.getByLabelText(/Nova senha/), nova);
  await userEvent.type(screen.getByLabelText(/Confirmar nova senha/), confirmacao);
}

describe("ChangePasswordModal", () => {
  it("entrega a senha atual e a nova para quem salva", async () => {
    const alterar = vi.fn().mockResolvedValue(undefined);
    await abrir(<ChangePasswordModal aberto aoFechar={() => undefined} aoAlterarSenha={alterar} />);

    await preencher("senha-velha", "senha-nova-1", "senha-nova-1");
    await userEvent.click(screen.getByRole("button", { name: "Alterar senha" }));

    await waitFor(() => expect(alterar).toHaveBeenCalledTimes(1));
    expect(alterar.mock.calls[0][0]).toEqual({ senhaAtual: "senha-velha", novaSenha: "senha-nova-1" });
    expect(await screen.findByText(/Senha alterada/)).toBeInTheDocument();
  });

  it("senha nova curta não chama a API", async () => {
    const alterar = vi.fn();
    await abrir(<ChangePasswordModal aberto aoFechar={() => undefined} aoAlterarSenha={alterar} />);

    await preencher("senha-velha", "curta", "curta");
    await userEvent.click(screen.getByRole("button", { name: "Alterar senha" }));

    expect(alterar).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("pelo menos 8 caracteres");
  });

  it("confirmação diferente não chama a API", async () => {
    const alterar = vi.fn();
    await abrir(<ChangePasswordModal aberto aoFechar={() => undefined} aoAlterarSenha={alterar} />);

    await preencher("senha-velha", "senha-nova-1", "senha-nova-2");
    await userEvent.click(screen.getByRole("button", { name: "Alterar senha" }));

    expect(alterar).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("As senhas não coincidem.");
  });

  it("erro da API aparece e o formulário continua aberto", async () => {
    const alterar = vi.fn().mockRejectedValue(new Error("Senha atual incorreta"));
    await abrir(<ChangePasswordModal aberto aoFechar={() => undefined} aoAlterarSenha={alterar} />);

    await preencher("errada", "senha-nova-1", "senha-nova-1");
    await userEvent.click(screen.getByRole("button", { name: "Alterar senha" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Senha atual incorreta");
    expect(screen.getByRole("button", { name: "Alterar senha" })).toBeInTheDocument();
  });
});
