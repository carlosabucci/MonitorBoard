/**
 * A caixa de entrada: pastas, abas, funil e o recorte que sai no CSV (#790).
 *
 * O que já estava preso eram as ações da mensagem (responder, encaminhar, os
 * itens do menu e os desabilitados). O que faltava é a navegação, que é onde a
 * tela tem estado de verdade: cinco pastas, três abas, um funil que alterna
 * duas delas, e uma conversa aberta que muda quando a pasta muda.
 *
 * Duas armadilhas ficam presas aqui: a aba "Menções" procura o primeiro nome de
 * quem está logado no corpo da mensagem (é o que a API permite hoje), e o CSV
 * leva a pasta e a aba que estão na tela, não a caixa inteira.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InboxPage, type MensagemInbox } from "./inbox-page";

const exportarArquivo = vi.fn();
const mocksAtivos = vi.fn(() => false);

vi.mock("../../csv", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../csv")>();
  return {
    ...real,
    exportarArquivo: (...args: unknown[]) => exportarArquivo(...args),
  };
});

vi.mock("../../mocks", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../mocks")>();
  return { ...real, mocksAtivos: () => mocksAtivos() };
});

const MENSAGENS: MensagemInbox[] = [
  {
    id: "m1",
    remetente: "Marina Prado",
    remetenteId: "u-1",
    iniciais: "MP",
    assunto: "Proposta da Aurora",
    previa: "Fechei o escopo",
    corpo: "Fechei o escopo com o cliente.\n\nFalta o aceite do jurídico.",
    quando: "10:20",
    pasta: "entrada",
    naoLida: true,
  },
  {
    id: "m2",
    remetente: "Bruno Salles",
    remetenteId: "u-2",
    iniciais: "BS",
    assunto: "Revisão de sexta",
    previa: "Podemos revisar",
    corpo: "Podemos revisar amanhã de manhã?",
    quando: "09:05",
    pasta: "entrada",
    naoLida: false,
  },
  {
    id: "m3",
    remetente: "Carla Dias",
    remetenteId: "u-3",
    iniciais: "CD",
    assunto: "Ok da Ana",
    previa: "Preciso do ok",
    corpo: "Ana, preciso do teu ok para publicar.",
    quando: "ontem",
    pasta: "entrada",
    naoLida: true,
    favorita: true,
  },
  {
    id: "m4",
    remetente: "Diego Sato",
    remetenteId: "u-4",
    iniciais: "DS",
    assunto: "Contrato antigo",
    previa: "Arquivado",
    corpo: "Contrato encerrado em novembro.",
    quando: "12 dez",
    pasta: "arquivadas",
  },
  {
    id: "m5",
    remetente: "Ana Ribeiro",
    iniciais: "AR",
    assunto: "Resposta enviada",
    previa: "Segue o material",
    corpo: "Segue o material combinado.",
    quando: "11 dez",
    pasta: "enviadas",
  },
];

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

function montar(props: Partial<Parameters<typeof InboxPage>[0]> = {}) {
  return renderTela(<InboxPage mensagens={MENSAGENS} {...props} />);
}

/** Os assuntos que estão na lista, na ordem em que aparecem. */
function assuntosNaLista() {
  return MENSAGENS.filter((m) => screen.queryAllByText(m.assunto).length > 0).map((m) => m.assunto);
}

async function abrirMenuDasCaixas() {
  await userEvent.click(screen.getByText(texto("inbox.todasAsCaixas")));
}

beforeEach(() => {
  exportarArquivo.mockReset();
  exportarArquivo.mockResolvedValue(null);
  mocksAtivos.mockReturnValue(false);
});

describe("Caixa de entrada — pastas", () => {
  it("abre na entrada e resume não lidas e conversas", () => {
    montar();

    expect(assuntosNaLista()).toEqual(["Proposta da Aurora", "Revisão de sexta", "Ok da Ana"]);
    expect(
      screen.getByText(texto("inbox.resumoConversas", undefined, { naoLidas: 2, conversas: 5 })),
    ).toBeInTheDocument();
  });

  it("o menu das caixas mostra as cinco pastas com as contagens", async () => {
    montar();
    await abrirMenuDasCaixas();

    expect(screen.getByText(`${texto("inbox.pasta.entrada")} (3)`)).toBeInTheDocument();
    expect(screen.getByText(`${texto("inbox.pasta.favoritas")} (1)`)).toBeInTheDocument();
    expect(screen.getByText(`${texto("inbox.pasta.enviadas")} (1)`)).toBeInTheDocument();
    expect(screen.getByText(`${texto("inbox.pasta.arquivadas")} (1)`)).toBeInTheDocument();
    expect(screen.getByText(`${texto("inbox.pasta.lixeira")} (0)`)).toBeInTheDocument();
  });

  it("escolher uma pasta troca a lista e abre a primeira conversa dela", async () => {
    montar();
    await abrirMenuDasCaixas();
    await userEvent.click(screen.getByText(`${texto("inbox.pasta.arquivadas")} (1)`));

    expect(assuntosNaLista()).toEqual(["Contrato antigo"]);
    expect(screen.getAllByText("Diego Sato").length).toBeGreaterThan(0);
  });

  /**
   * A lista saiu do login (#1206): a tela abre antes de a busca voltar. Nesse
   * intervalo ela não pode afirmar que não há conversa nenhuma.
   */
  it("com a lista ainda a caminho não diz que a pasta está vazia", () => {
    renderTela(<InboxPage mensagens={[]} carregando />);

    expect(screen.queryByText(texto("inbox.vazio"))).not.toBeInTheDocument();
  });

  it("sem carregando, caixa sem conversa diz que está vazia", () => {
    renderTela(<InboxPage mensagens={[]} />);

    expect(screen.getByText(texto("inbox.vazio"))).toBeInTheDocument();
  });

  it("pasta sem nenhuma conversa diz que está vazia", async () => {
    montar();
    await abrirMenuDasCaixas();
    await userEvent.click(screen.getByText(`${texto("inbox.pasta.lixeira")} (0)`));

    expect(assuntosNaLista()).toEqual([]);
    expect(screen.getByText(texto("inbox.vazio"))).toBeInTheDocument();
    expect(screen.getByText(texto("inbox.selecione"))).toBeInTheDocument();
  });
});

describe("Caixa de entrada — abas", () => {
  it("a aba de não lidas deixa só as não lidas da pasta", async () => {
    montar();
    await userEvent.click(screen.getByText(texto("inbox.aba.naoLidas")));

    expect(assuntosNaLista()).toEqual(["Proposta da Aurora", "Ok da Ana"]);
  });

  it("a aba de menções procura o primeiro nome de quem está logado no corpo", async () => {
    montar({ nomeDoUsuario: "Ana Ribeiro" });
    await userEvent.click(screen.getByText(texto("inbox.aba.mencoes")));

    expect(assuntosNaLista()).toEqual(["Ok da Ana"]);
  });

  it("sem nome de quem está logado, menções não tem o que procurar", async () => {
    montar();
    await userEvent.click(screen.getByText(texto("inbox.aba.mencoes")));

    expect(assuntosNaLista()).toEqual([]);
    expect(screen.getByText(texto("inbox.vazio"))).toBeInTheDocument();
  });

  it("o funil alterna entre todas e não lidas, e volta para a entrada", async () => {
    montar();
    await abrirMenuDasCaixas();
    await userEvent.click(screen.getByText(`${texto("inbox.pasta.arquivadas")} (1)`));

    const funil = screen.getByRole("button", { name: /Filtros/ });
    await userEvent.click(funil);
    expect(assuntosNaLista()).toEqual(["Proposta da Aurora", "Ok da Ana"]);
    expect(funil).toHaveAttribute("aria-pressed", "true");

    await userEvent.click(funil);
    expect(funil).toHaveAttribute("aria-pressed", "false");
    expect(assuntosNaLista()).toEqual(["Proposta da Aurora", "Revisão de sexta", "Ok da Ana"]);
  });
});

describe("Caixa de entrada — a conversa aberta", () => {
  it("escolher outra conversa troca o que está aberto", async () => {
    montar();

    await userEvent.click(screen.getByText("Revisão de sexta"));

    expect(screen.getAllByText("Bruno Salles").length).toBeGreaterThan(0);
    expect(screen.getByText("Podemos revisar amanhã de manhã?")).toBeInTheDocument();
  });

  it("sem as respostas de demonstração, a conversa é só o corpo da mensagem", () => {
    montar();

    expect(screen.getByText("Fechei o escopo com o cliente.")).toBeInTheDocument();
    expect(screen.getByText("Falta o aceite do jurídico.")).toBeInTheDocument();
    expect(screen.queryByText(texto("inbox.conversaDemo"))).not.toBeInTheDocument();
  });

  it("com as respostas de demonstração, a tela diz que elas são de demonstração", () => {
    mocksAtivos.mockReturnValue(true);
    montar();

    expect(screen.getByText(texto("inbox.conversaDemo"))).toBeInTheDocument();
  });

  it("responder pelo compositor envia e limpa o campo", async () => {
    const aoResponder = vi.fn();
    montar({ aoResponder });

    const campo = screen.getByLabelText(
      texto("inbox.responderPara", undefined, { nome: "Marina Prado" }),
    );
    await userEvent.type(campo, "Combinado, reviso hoje.");
    await userEvent.click(screen.getByRole("button", { name: texto("inbox.enviar") }));

    expect(aoResponder).toHaveBeenCalledTimes(1);
    expect(aoResponder.mock.calls[0][0]).toMatchObject({ id: "m1" });
    expect(campo).toHaveValue("");
  });

  it("ver tarefa abre o cartão de demonstração", async () => {
    montar();

    await userEvent.click(screen.getByRole("button", { name: texto("inbox.verTarefa") }));

    expect(await screen.findByText(texto("inbox.tarefaVinculada"))).toBeInTheDocument();
    expect(screen.getByText(texto("inbox.tarefaDemo"))).toBeInTheDocument();
  });
});

describe("Caixa de entrada — exportar", () => {
  it("o CSV leva o recorte da pasta e da aba, não a caixa inteira", async () => {
    montar();
    await userEvent.click(screen.getByText(texto("inbox.aba.naoLidas")));

    await userEvent.click(screen.getByRole("button", { name: texto("inbox.acoes") }));
    await userEvent.click(await screen.findByText(texto("inbox.exportarConversas")));

    expect(exportarArquivo).toHaveBeenCalledTimes(1);
    const [, colunas, linhas] = exportarArquivo.mock.calls[0];
    expect(colunas).toHaveLength(5);
    expect((linhas as MensagemInbox[]).map((m) => m.id)).toEqual(["m1", "m3"]);
  });
});

describe("Caixa de entrada — estados", () => {
  it("falha com conversas na mão mostra a faixa e mantém a caixa", () => {
    montar({ falha: true });

    expect(screen.getByText(texto("comum.apiIndisponivel"))).toBeInTheDocument();
    expect(assuntosNaLista()).toHaveLength(3);
  });

  it("falha sem nenhuma conversa troca a caixa pelo aviso", () => {
    renderTela(<InboxPage mensagens={[]} falha />);

    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
    expect(screen.queryByText(texto("inbox.vazio"))).not.toBeInTheDocument();
  });
});
