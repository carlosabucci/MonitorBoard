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

/**
 * Os caminhos que sobravam: nota vazia, mensagem ausente, falha que não é
 * `Error` e o fechar depois de encaminhada.
 */
describe("ForwardModal › o resto", () => {
  it("sem nota, o terceiro argumento não vai", async () => {
    const encaminhar = vi.fn().mockResolvedValue(undefined);
    await abrir(<ForwardModal aberto aoFechar={() => undefined} mensagem={mensagem} pessoas={pessoas} aoEncaminhar={encaminhar} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    await waitFor(() => expect(encaminhar).toHaveBeenCalledTimes(1));
    // `undefined`, e não string vazia: a API trata nota ausente como ausente.
    expect(encaminhar.mock.calls[0]).toEqual(["m1", "u-002", undefined]);
  });

  it("nota só com espaços também é nota ausente", async () => {
    const encaminhar = vi.fn().mockResolvedValue(undefined);
    await abrir(<ForwardModal aberto aoFechar={() => undefined} mensagem={mensagem} pessoas={pessoas} aoEncaminhar={encaminhar} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.type(screen.getByLabelText(/Nota/), "   ");
    await userEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    await waitFor(() => expect(encaminhar).toHaveBeenCalledTimes(1));
    expect(encaminhar.mock.calls[0]![2]).toBeUndefined();
  });

  it("sem mensagem selecionada, não encaminha nada", async () => {
    const encaminhar = vi.fn();
    await abrir(<ForwardModal aberto aoFechar={() => undefined} mensagem={null} pessoas={pessoas} aoEncaminhar={encaminhar} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    expect(encaminhar).not.toHaveBeenCalled();
  });

  it("falha que não é Error cai na mensagem genérica", async () => {
    const encaminhar = vi.fn().mockRejectedValue("sem rede");
    await abrir(<ForwardModal aberto aoFechar={() => undefined} mensagem={mensagem} pessoas={pessoas} aoEncaminhar={encaminhar} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível encaminhar.");
  });

  it("depois de encaminhada, Pronto fecha o modal", async () => {
    const encaminhar = vi.fn().mockResolvedValue(undefined);
    const aoFechar = vi.fn();
    await abrir(<ForwardModal aberto aoFechar={aoFechar} mensagem={mensagem} pessoas={pessoas} aoEncaminhar={encaminhar} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    const pronto = await screen.findByRole("button", { name: "Pronto" });
    await userEvent.click(pronto);
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });
});
