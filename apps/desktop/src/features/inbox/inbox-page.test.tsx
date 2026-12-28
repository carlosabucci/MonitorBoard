/**
 * "Responder" e "Encaminhar" existiam como botão e não faziam nada (#384).
 * Agora responder abre o compositor endereçado a quem mandou; encaminhar
 * segue desligado até ter escolha de destinatário.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { InboxPage, type MensagemInbox } from "./inbox-page";

const mensagens: MensagemInbox[] = [
  {
    id: "m1",
    remetente: "Marina Prado",
    remetenteId: "u-002",
    iniciais: "MP",
    assunto: "Proposta da Aurora",
    previa: "Fechei o escopo",
    corpo: "Fechei o escopo com o cliente.",
    quando: "10:20",
    pasta: "entrada",
  },
];

describe("InboxPage — ações da mensagem", () => {
  it("responder entrega a mensagem para quem abre o compositor", async () => {
    const responder = vi.fn();
    render(<InboxPage mensagens={mensagens} aoResponder={responder} />);

    await userEvent.click(screen.getByRole("button", { name: /Proposta da Aurora/ }));
    await userEvent.click(screen.getByRole("button", { name: "Responder" }));

    expect(responder).toHaveBeenCalledTimes(1);
    expect(responder.mock.calls[0][0].id).toBe("m1");
  });

  it("encaminhar entrega a mensagem para quem abre o modal", async () => {
    const encaminhar = vi.fn();
    render(<InboxPage mensagens={mensagens} aoEncaminhar={encaminhar} />);

    await userEvent.click(screen.getByRole("button", { name: /Proposta da Aurora/ }));
    await userEvent.click(screen.getByRole("button", { name: "Encaminhar" }));

    expect(encaminhar).toHaveBeenCalledTimes(1);
    expect(encaminhar.mock.calls[0][0].id).toBe("m1");
  });

  it("sem handler, responder fica desligado", async () => {
    render(<InboxPage mensagens={mensagens} />);

    await userEvent.click(screen.getByRole("button", { name: /Proposta da Aurora/ }));

    expect(screen.getByRole("button", { name: "Responder" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Encaminhar" })).toBeDisabled();
  });

  it("mensagem sem id de quem mandou não deixa responder", async () => {
    const responder = vi.fn();
    const semId = [{ ...mensagens[0], remetenteId: undefined }];
    render(<InboxPage mensagens={semId} aoResponder={responder} />);

    await userEvent.click(screen.getByRole("button", { name: /Proposta da Aurora/ }));

    expect(screen.getByRole("button", { name: "Responder" })).toBeDisabled();
  });
});
