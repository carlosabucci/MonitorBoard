/**
 * Encaminhar mensagem: o botão existia e não fazia nada (#384).
 */
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ReactElement } from "react";
import { ForwardModal } from "./forward-modal";

async function abrir(ui: ReactElement) {
  const r = render(ui);
  await act(async () => {
    await new Promise((res) => setTimeout(res, 60));
  });
  return r;
}

const pessoas = [
  { id: "u-002", name: "Bruno Salles" },
  { id: "u-003", name: "Carla Nunes" },
];
const mensagem = { id: "m1", assunto: "Proposta da Aurora", remetente: "Marina Prado" };

describe("ForwardModal", () => {
  it("encaminha para a pessoa escolhida, com nota", async () => {
    const encaminhar = vi.fn().mockResolvedValue(undefined);
    await abrir(<ForwardModal aberto aoFechar={() => undefined} mensagem={mensagem} pessoas={pessoas} aoEncaminhar={encaminhar} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-003");
    await userEvent.type(screen.getByLabelText(/Nota/), "olha isso");
    await userEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    await waitFor(() => expect(encaminhar).toHaveBeenCalledTimes(1));
    expect(encaminhar.mock.calls[0]).toEqual(["m1", "u-003", "olha isso"]);
    expect(await screen.findByText("Mensagem encaminhada.")).toBeInTheDocument();
  });

  it("sem destinatário não chama a API e avisa", async () => {
    const encaminhar = vi.fn();
    await abrir(<ForwardModal aberto aoFechar={() => undefined} mensagem={mensagem} pessoas={pessoas} aoEncaminhar={encaminhar} />);

    await userEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    expect(encaminhar).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Escolha quem recebe.");
  });

  it("erro da API aparece no modal", async () => {
    const encaminhar = vi.fn().mockRejectedValue(new Error("Destinatário não encontrado"));
    await abrir(<ForwardModal aberto aoFechar={() => undefined} mensagem={mensagem} pessoas={pessoas} aoEncaminhar={encaminhar} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Destinatário não encontrado");
  });
});
