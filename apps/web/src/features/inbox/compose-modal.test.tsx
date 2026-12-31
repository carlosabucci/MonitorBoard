/**
 * O botão "Escrever" da caixa de entrada estava ligado a um callback que o app
 * não passava (#381). Este teste cobre o compositor que passou a ser o destino.
 */
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { messagesApi } from "../../api";
import { ComposeModal } from "./compose-modal";

vi.mock("../../api", () => ({
  messagesApi: { send: vi.fn(), broadcast: vi.fn() },
}));

const enviar = messagesApi.send as unknown as ReturnType<typeof vi.fn>;
const transmitir = messagesApi.broadcast as unknown as ReturnType<typeof vi.fn>;
/** O modal foca o primeiro campo 30 ms depois de abrir; esperar evita que o
 * foco inicial caia no meio da digitação do teste. */
async function abrirModal(ui: ReactElement) {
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

beforeEach(() => {
  enviar.mockReset();
  transmitir.mockReset();
});

describe("ComposeModal", () => {
  it("manda mensagem direta para a pessoa escolhida", async () => {
    enviar.mockResolvedValue({ id: "m-010" });
    const aoEnviar = vi.fn();
    await abrirModal(<ComposeModal aberto aoFechar={() => undefined} pessoas={pessoas} aoEnviar={aoEnviar} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.type(screen.getByLabelText(/Assunto/), "Revisão do contrato");
    await userEvent.type(screen.getByLabelText(/Mensagem/), "Consegue olhar hoje?");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));

    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    expect(enviar.mock.calls[0][0]).toMatchObject({ recipientId: "u-002", subject: "Revisão do contrato" });
    expect(enviar.mock.calls[0][0].body).toContain("Consegue olhar hoje");
    expect(transmitir).not.toHaveBeenCalled();
    expect(aoEnviar).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Mensagem enviada.")).toBeInTheDocument();
  });

  it("comunicado vai para todos quando o cargo permite", async () => {
    transmitir.mockResolvedValue({ id: "m-011" });
    await abrirModal(<ComposeModal aberto aoFechar={() => undefined} pessoas={pessoas} podeTransmitir />);

    await userEvent.click(screen.getByLabelText(/comunicado para toda a empresa/));
    await userEvent.type(screen.getByLabelText(/Assunto/), "Fechamento do trimestre");
    await userEvent.type(screen.getByLabelText(/Mensagem/), "Notas até sexta.");
    await userEvent.click(screen.getByRole("button", { name: "Enviar comunicado" }));

    await waitFor(() => expect(transmitir).toHaveBeenCalledTimes(1));
    expect(transmitir.mock.calls[0][0]).toMatchObject({ subject: "Fechamento do trimestre" });
    expect(transmitir.mock.calls[0][0].body).toContain("Notas até sexta");
    expect(enviar).not.toHaveBeenCalled();
  });

  it("sem destinatário não envia e avisa", async () => {
    await abrirModal(<ComposeModal aberto aoFechar={() => undefined} pessoas={pessoas} />);

    await userEvent.type(screen.getByLabelText(/Assunto/), "Oi");
    await userEvent.type(screen.getByLabelText(/Mensagem/), "Tudo bem?");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));

    expect(enviar).not.toHaveBeenCalled();
    expect(await screen.findByText("Escolha quem recebe.")).toBeInTheDocument();
  });

  it("erro da API aparece no campo", async () => {
    enviar.mockRejectedValue(new Error("Destinatário não encontrado"));
    await abrirModal(<ComposeModal aberto aoFechar={() => undefined} pessoas={pessoas} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-003");
    await userEvent.type(screen.getByLabelText(/Assunto/), "Oi");
    await userEvent.type(screen.getByLabelText(/Mensagem/), "Teste");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText("Destinatário não encontrado")).toBeInTheDocument();
  });
});

/**
 * O resto do compositor: os campos obrigatórios um a um, o caminho de resposta
 * (que abre já preenchido) e o fechar que limpa o formulário.
 */
describe("ComposeModal › validação e resposta", () => {
  it("sem assunto, não envia e avisa", async () => {
    await abrirModal(<ComposeModal aberto aoFechar={() => undefined} pessoas={pessoas} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.type(screen.getByLabelText(/Mensagem/), "Corpo sem assunto");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));

    expect(enviar).not.toHaveBeenCalled();
    expect(await screen.findByText("Escreva um assunto.")).toBeInTheDocument();
  });

  it("sem mensagem, não envia e avisa", async () => {
    await abrirModal(<ComposeModal aberto aoFechar={() => undefined} pessoas={pessoas} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.type(screen.getByLabelText(/Assunto/), "Assunto sem corpo");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));

    expect(enviar).not.toHaveBeenCalled();
    expect(await screen.findByText("Escreva a mensagem.")).toBeInTheDocument();
  });

  it("responder abre o compositor já endereçado", async () => {
    enviar.mockResolvedValue({ id: "m-012" });
    await abrirModal(
      <ComposeModal
        aberto
        aoFechar={() => undefined}
        pessoas={pessoas}
        destinatarioInicial="u-003"
        assuntoInicial="Re: Revisão"
        corpoInicial="> Consegue olhar hoje?"
      />,
    );

    expect(screen.getByLabelText(/Para/)).toHaveValue("u-003");
    expect(screen.getByLabelText(/Assunto/)).toHaveValue("Re: Revisão");
    expect(screen.getByLabelText(/Mensagem/)).toHaveValue("> Consegue olhar hoje?");

    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(enviar).toHaveBeenCalledTimes(1));
    expect(enviar.mock.calls[0][0]).toMatchObject({ recipientId: "u-003", subject: "Re: Revisão" });
  });

  it("falha que não é Error cai na mensagem genérica", async () => {
    enviar.mockRejectedValue("sem rede");
    await abrirModal(<ComposeModal aberto aoFechar={() => undefined} pessoas={pessoas} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.type(screen.getByLabelText(/Assunto/), "Oi");
    await userEvent.type(screen.getByLabelText(/Mensagem/), "Teste");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));

    expect(await screen.findByText(/Não foi possível enviar/)).toBeInTheDocument();
  });

  it("cancelar fecha sem enviar", async () => {
    const aoFechar = vi.fn();
    await abrirModal(<ComposeModal aberto aoFechar={aoFechar} pessoas={pessoas} />);

    await userEvent.type(screen.getByLabelText(/Assunto/), "Vou desistir");
    await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(aoFechar).toHaveBeenCalledTimes(1);
    expect(enviar).not.toHaveBeenCalled();
  });

  it("depois de enviado, o botão é Pronto e ele fecha", async () => {
    enviar.mockResolvedValue({ id: "m-013" });
    const aoFechar = vi.fn();
    await abrirModal(<ComposeModal aberto aoFechar={aoFechar} pessoas={pessoas} />);

    await userEvent.selectOptions(screen.getByLabelText(/Para/), "u-002");
    await userEvent.type(screen.getByLabelText(/Assunto/), "Oi");
    await userEvent.type(screen.getByLabelText(/Mensagem/), "Teste");
    await userEvent.click(screen.getByRole("button", { name: "Enviar" }));

    const pronto = await screen.findByRole("button", { name: "Pronto" });
    await userEvent.click(pronto);
    expect(aoFechar).toHaveBeenCalledTimes(1);
  });
});
