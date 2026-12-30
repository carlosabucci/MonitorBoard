/**
 * Editar perfil era um modal que só existia dentro do `PageSettings`, com um
 * "Salvar" que mexia no estado local e nada mais. Estes testes prendem o fio
 * novo: a tela entrega o perfil para quem salva de verdade, e o erro de quem
 * salva aparece em vez de sumir.
 */
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { EditProfileModal } from "./edit-profile-modal";

/** O modal foca o primeiro campo 30 ms depois de abrir; esperar evita que o
 * foco inicial caia no meio da digitação. */
async function abrir(ui: ReactElement) {
  const r = render(ui);
  await act(async () => {
    await new Promise((res) => setTimeout(res, 60));
  });
  return r;
}

const base = { aberto: true, aoFechar: () => undefined, nome: "Ana Ribeiro", departamento: "Produto" };

describe("EditProfileModal", () => {
  it("entrega nome e departamento para quem salva", async () => {
    const salvar = vi.fn().mockResolvedValue(undefined);
    const fechar = vi.fn();
    await abrir(<EditProfileModal {...base} aoFechar={fechar} aoSalvar={salvar} />);

    const nome = screen.getByLabelText(/Nome completo/);
    await userEvent.clear(nome);
    await userEvent.type(nome, "Ana Souza");
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    expect(salvar.mock.calls[0][0]).toEqual({ nome: "Ana Souza", departamento: "Produto" });
    await waitFor(() => expect(fechar).toHaveBeenCalled());
  });

  it("nome vazio não salva e avisa", async () => {
    const salvar = vi.fn();
    await abrir(<EditProfileModal {...base} aoSalvar={salvar} />);

    await userEvent.clear(screen.getByLabelText(/Nome completo/));
    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(salvar).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Escreva o nome.");
  });

  it("falha ao salvar aparece no modal e não fecha", async () => {
    const salvar = vi.fn().mockRejectedValue(new Error("Sem permissão para editar"));
    const fechar = vi.fn();
    await abrir(<EditProfileModal {...base} aoFechar={fechar} aoSalvar={salvar} />);

    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Sem permissão para editar");
    expect(fechar).not.toHaveBeenCalled();
  });

  it("o email aparece travado, com o motivo", async () => {
    await abrir(<EditProfileModal {...base} email="ana@inserth.com" aoSalvar={vi.fn()} />);

    const email = screen.getByLabelText(/Email/);
    expect(email).toHaveValue("ana@inserth.com");
    expect(email).toBeDisabled();
    expect(screen.getByText(/definido pelo convite/)).toBeInTheDocument();
  });
});
