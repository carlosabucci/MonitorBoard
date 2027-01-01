/**
 * "Responder" e "Encaminhar" existiam como botão e não faziam nada (#384).
 * Agora os dois vivem no menu de ações da conversa (o mockup não tem botão
 * solto no cabeçalho): responder abre o compositor endereçado a quem mandou e
 * encaminhar segue desligado até ter escolha de destinatário.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { texto } from "@monitorboard/i18n";
import { InboxPage, type MensagemInbox } from "./inbox-page";

/** A tela usa `useExportarCsv`, que usa o toast: monta com o provider. */
const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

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
    renderTela(<InboxPage mensagens={mensagens} aoResponder={responder} />);

    await userEvent.click(screen.getByRole("button", { name: /Proposta da Aurora/ }));
    await userEvent.click(screen.getByRole("button", { name: "Ações da conversa" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Responder" }));

    expect(responder).toHaveBeenCalledTimes(1);
    expect(responder.mock.calls[0][0].id).toBe("m1");
  });

  it("encaminhar entrega a mensagem para quem abre o modal", async () => {
    const encaminhar = vi.fn();
    renderTela(<InboxPage mensagens={mensagens} aoEncaminhar={encaminhar} />);

    await userEvent.click(screen.getByRole("button", { name: /Proposta da Aurora/ }));
    await userEvent.click(screen.getByRole("button", { name: "Ações da conversa" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Encaminhar" }));

    expect(encaminhar).toHaveBeenCalledTimes(1);
    expect(encaminhar.mock.calls[0][0].id).toBe("m1");
  });

  it("sem handler, responder fica desligado", async () => {
    renderTela(<InboxPage mensagens={mensagens} />);

    await userEvent.click(screen.getByRole("button", { name: /Proposta da Aurora/ }));

    await userEvent.click(screen.getByRole("button", { name: "Ações da conversa" }));
    expect(screen.getByRole("menuitem", { name: "Responder" })).toBeDisabled();
    expect(screen.getByRole("menuitem", { name: "Encaminhar" })).toBeDisabled();
  });

  it("mensagem sem id de quem mandou não deixa responder", async () => {
    const responder = vi.fn();
    const semId = [{ ...mensagens[0], remetenteId: undefined }];
    renderTela(<InboxPage mensagens={semId} aoResponder={responder} />);

    await userEvent.click(screen.getByRole("button", { name: /Proposta da Aurora/ }));

    await userEvent.click(screen.getByRole("button", { name: "Ações da conversa" }));
    expect(screen.getByRole("menuitem", { name: "Responder" })).toBeDisabled();
  });

  it('o item "Marcar tudo" do menu do cabeçalho marca as mensagens como lidas', async () => {
    const marcar = vi.fn();
    renderTela(<InboxPage mensagens={mensagens} aoMarcarTodasLidas={marcar} />);

    // O item do ⋯ do cabeçalho tinha `onSelect: () => undefined` (#877): o menu
    // abria, o item tinha rótulo e o clique não fazia nada.
    const menus = screen.getAllByRole("button", { name: /ações/i });
    await userEvent.click(menus[0]);
    await userEvent.click(await screen.findByRole("menuitem", { name: /Marcar tudo/i }));

    expect(marcar).toHaveBeenCalledTimes(1);
  });

  it('o item "Configurar" do menu do cabeçalho abre as preferências', async () => {
    const configurar = vi.fn();
    renderTela(<InboxPage mensagens={mensagens} aoConfigurar={configurar} />);

    const menus = screen.getAllByRole("button", { name: /ações/i });
    await userEvent.click(menus[0]);
    await userEvent.click(await screen.findByRole("menuitem", { name: /Configurar/i }));

    expect(configurar).toHaveBeenCalledTimes(1);
  });

  it("sem o handler, o item de configurar aparece desligado", async () => {
    renderTela(<InboxPage mensagens={mensagens} />);

    const menus = screen.getAllByRole("button", { name: /ações/i });
    await userEvent.click(menus[0]);

    expect(await screen.findByRole("menuitem", { name: /Configurar/i })).toBeDisabled();
  });
});

/**
 * A aba "Menções" casa palavra inteira (#41).
 *
 * A comparação era `corpo.includes(primeiroNome)`: para a Ana, qualquer corpo
 * com "Mariana", "banana" ou "análise" virava menção, e a aba enchia de conversa
 * em que ninguém falou com ela.
 */
describe("InboxPage — menções", () => {
  const conversa = (id: string, assunto: string, corpo: string): MensagemInbox => ({
    id,
    remetente: "Marina Prado",
    remetenteId: "u-002",
    iniciais: "MP",
    assunto,
    previa: corpo.slice(0, 40),
    corpo,
    quando: "08:40",
    pasta: "entrada",
    naoLida: false,
    favorita: false,
  });

  const lista = [
    conversa("c1", "Chamado de verdade", "Ana, consegue revisar o contrato hoje?"),
    conversa("c2", "Outra pessoa", "A Mariana já mandou o material."),
    conversa("c3", "Assunto qualquer", "Compramos banana e análise de solo."),
  ];

  it("traz só a conversa em que a pessoa foi chamada pelo nome", async () => {
    renderTela(<InboxPage mensagens={lista} nomeDoUsuario="Ana Ribeiro" />);

    await userEvent.click(screen.getByRole("tab", { name: /Menções/ }));

    // A lista e o painel de leitura mostram o assunto: uma ocorrência de cada.
    expect(screen.getAllByText("Chamado de verdade").length).toBeGreaterThan(0);
    expect(screen.queryByText("Outra pessoa")).toBeNull();
    expect(screen.queryByText("Assunto qualquer")).toBeNull();
  });

  it("sem saber quem é a pessoa, a aba não inventa menção", async () => {
    renderTela(<InboxPage mensagens={lista} />);

    await userEvent.click(screen.getByRole("tab", { name: /Menções/ }));

    expect(screen.queryByText("Chamado de verdade")).toBeNull();
  });
});

/**
 * A lista carrega a prévia de 120 letras; o corpo da conversa vem da rota da
 * mensagem, ao abrir (#1253). A tela funciona com os dois: o corpo que vier na
 * lista continua valendo.
 */
describe("InboxPage — corpo da conversa", () => {
  const semCorpo: MensagemInbox = { ...mensagens[0], corpo: "" };

  it("busca o corpo ao abrir quando a lista trouxe só a prévia", async () => {
    const abrir = vi.fn().mockResolvedValue("Corpo que veio da rota.");

    renderTela(<InboxPage mensagens={[semCorpo]} aoAbrirConversa={abrir} />);

    expect(await screen.findByText("Corpo que veio da rota.")).toBeInTheDocument();
    expect(abrir).toHaveBeenCalledWith("m1");
  });

  it("não busca o corpo quando a lista já trouxe", () => {
    const abrir = vi.fn();

    renderTela(<InboxPage mensagens={mensagens} aoAbrirConversa={abrir} />);

    expect(abrir).not.toHaveBeenCalled();
    expect(screen.getByText("Fechei o escopo com o cliente.")).toBeInTheDocument();
  });

  it("falha ao buscar o corpo mostra o aviso com tentar de novo", async () => {
    const abrir = vi.fn().mockResolvedValue(null);

    renderTela(<InboxPage mensagens={[semCorpo]} aoAbrirConversa={abrir} />);

    expect(await screen.findByText(texto("comum.apiIndisponivel"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("comum.tentarDeNovo") })).toBeInTheDocument();
  });
});
