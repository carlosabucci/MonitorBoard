/**
 * O filtro da tela de Feedback: abas, tipo, números e o recorte do CSV (#790).
 *
 * O que já estava preso era a regra de demonstração (desenho cheio só com
 * `VITE_MOCKS`, dado de verdade vence, sem votos não há cartão). O que faltava é
 * o filtro, que é onde a tela erra calado: uma aba que deixa passar resolvido,
 * um tipo que esquece de combinar com a aba, um CSV que sai com a lista inteira
 * depois de filtrar.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Feedback, type Relato } from "./Feedback";

const exportarArquivo = vi.fn();

vi.mock("./csv", async (importOriginal) => {
  const real = await importOriginal<typeof import("./csv")>();
  return {
    ...real,
    exportarArquivo: (...args: unknown[]) => exportarArquivo(...args),
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const RELATOS: Relato[] = [
  { id: "r1", titulo: "Falha no login", tipo: "bug", estado: "aberto", prioridade: "alta", autor: "Ana", quando: "hoje", data: "26 dez", votos: 10 },
  { id: "r2", titulo: "Atalho novo", tipo: "sugestao", estado: "analise", prioridade: "media", autor: "Diego", quando: "ontem", votos: 4 },
  { id: "r3", titulo: "Tema escuro", tipo: "sugestao", estado: "resolvido", prioridade: "baixa", autor: "Carla", quando: "há 2 dias", votos: 6 },
  { id: "r4", titulo: "Sem data", tipo: "bug", estado: "aberto", prioridade: "alta", autor: "Bruno", quando: "há 1 hora" },
];

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

function montar(props: Partial<Parameters<typeof Feedback>[0]> = {}) {
  return renderTela(<Feedback relatos={RELATOS} resolvidosNoMes={9} {...props} />);
}

/** A tabela da lista: os títulos também aparecem em "Mais votados". */
function tabela() {
  return screen.queryByRole("table", { name: texto("feedback.lista.titulo") });
}

function titulosNaTela() {
  const naTela = tabela();
  if (!naTela) return [];
  const dentro = within(naTela);
  return RELATOS.filter((r) => dentro.queryAllByText(r.titulo).length > 0).map((r) => r.titulo);
}

function lateral() {
  return within(screen.getByRole("complementary", { name: texto("feedback.lateral") }));
}

function aba(nome: string) {
  return screen.getByRole("tab", { name: nome });
}

async function abrirMenuDoTipo(nome: string = texto("feedback.filtro.tipo")) {
  await userEvent.click(screen.getByRole("button", { name: nome }));
}

beforeEach(() => {
  exportarArquivo.mockReset();
  exportarArquivo.mockResolvedValue(null);
  // Sem demonstração: os relatos vêm por prop e são eles que valem.
  vi.stubEnv("VITE_MOCKS", "0");
});

describe("Feedback — abas", () => {
  it("abre em Abertos, que não inclui resolvido", () => {
    montar();

    expect(titulosNaTela()).toEqual(["Falha no login", "Atalho novo", "Sem data"]);
  });

  it("Todos traz também o resolvido", async () => {
    montar();
    await userEvent.click(aba(texto("feedback.filtro.todos")));

    expect(titulosNaTela()).toEqual([
      "Falha no login",
      "Atalho novo",
      "Tema escuro",
      "Sem data",
    ]);
  });

  it("Resolvidos deixa só o resolvido", async () => {
    montar();
    await userEvent.click(aba(texto("feedback.aba.resolvidos")));

    expect(titulosNaTela()).toEqual(["Tema escuro"]);
  });
});

describe("Feedback — filtro de tipo", () => {
  it("escolher Bug deixa só os bugs e o chip passa a dizer Bug", async () => {
    montar();
    await abrirMenuDoTipo();
    await userEvent.click(screen.getByRole("menuitem", { name: texto("feedback.tipo.bug") }));

    expect(titulosNaTela()).toEqual(["Falha no login", "Sem data"]);
    expect(screen.getByRole("button", { name: texto("feedback.tipo.bug") })).toBeInTheDocument();
  });

  it("tipo e aba valem juntos", async () => {
    montar();
    await userEvent.click(aba(texto("feedback.aba.resolvidos")));
    await abrirMenuDoTipo();
    await userEvent.click(screen.getByRole("menuitem", { name: texto("feedback.tipo.sugestao") }));

    expect(titulosNaTela()).toEqual(["Tema escuro"]);
  });

  it("combinação sem nenhum relato diz que não há nada naquele tipo", async () => {
    montar();
    await userEvent.click(aba(texto("feedback.aba.resolvidos")));
    await abrirMenuDoTipo();
    await userEvent.click(screen.getByRole("menuitem", { name: texto("feedback.tipo.bug") }));

    expect(titulosNaTela()).toEqual([]);
    expect(screen.getByText(texto("feedback.vazio"))).toBeInTheDocument();
  });

  it("voltar para Todos devolve os dois tipos", async () => {
    montar();
    await abrirMenuDoTipo();
    await userEvent.click(screen.getByRole("menuitem", { name: texto("feedback.tipo.bug") }));
    await abrirMenuDoTipo(texto("feedback.tipo.bug"));
    await userEvent.click(screen.getByRole("menuitem", { name: texto("feedback.filtro.todos") }));

    expect(titulosNaTela()).toHaveLength(3);
  });
});

describe("Feedback — números", () => {
  it("o resumo do cabeçalho conta abertos e resolvidos do mês", () => {
    montar();

    expect(
      screen.getByText(
        texto("feedback.resumoMes", undefined, {
          abertos: 3,
          resolvidos: 9,
          rotulo: texto("feedback.rotulo.itensAbertos"),
        }),
      ),
    ).toBeInTheDocument();
  });

  it("com um relato aberto só, o resumo diz \"1 item aberto\"", () => {
    // A concordância do cabeçalho é o que ninguém olha: com um item só,
    // "1 itens abertos" passava batido pelo teste que usava 3.
    montar({ relatos: [RELATOS[0]], resolvidosNoMes: 1 });

    expect(
      screen.getByText(
        texto("feedback.resumoMes", undefined, {
          abertos: 1,
          resolvidos: 1,
          rotulo: texto("feedback.rotulo.itemAberto"),
        }),
      ),
    ).toBeInTheDocument();
  });

  it("tempo médio de 1,5 dia fica no plural", () => {
    // O singular só vale quando o número que aparece é exatamente 1: com
    // `dias < 2`, um dia e meio saía "1,5 dia".
    montar({
      relatos: [
        {
          ...RELATOS[2],
          criadoEm: "2026-12-01T09:00:00.000Z",
          resolvidoEm: "2026-12-02T21:00:00.000Z",
        },
      ],
    });

    expect(screen.getByText(`1,5 ${texto("feedback.dias")}`)).toBeInTheDocument();
  });

  it("o cartão Por tipo conta cada tipo e fecha no total da lista", () => {
    montar();

    const resumo = lateral();
    expect(resumo.getByText(texto("feedback.tipo.sugestao"))).toBeInTheDocument();
    expect(resumo.getByText(texto("feedback.tipo.total"))).toBeInTheDocument();
    // 4 relatos: 2 sugestões e 2 bugs, com o total repetindo o 4.
    expect(resumo.getAllByText("2")).toHaveLength(2);
    expect(resumo.getAllByText("4").length).toBeGreaterThanOrEqual(1);
  });

  it("sem demonstração, tempo de resposta fica indisponível e os votos vêm da lista", () => {
    montar();

    expect(screen.getByText(texto("feedback.kpi.resposta"))).toBeInTheDocument();
    expect(screen.getAllByText(texto("feedback.indisponivel")).length).toBeGreaterThan(0);
    // 10 + 4 + 6 + 0.
    expect(screen.getAllByText("20").length).toBeGreaterThan(0);
  });

  it("Mais votados ordena pelos votos e corta em três", () => {
    montar();

    const resumo = lateral();
    expect(resumo.getByText(texto("feedback.maisVotados"))).toBeInTheDocument();
    // Os três mais votados entram; o relato sem voto fica de fora.
    expect(resumo.getByText("Falha no login")).toBeInTheDocument();
    expect(resumo.getByText("Tema escuro")).toBeInTheDocument();
    expect(resumo.getByText("Atalho novo")).toBeInTheDocument();
    expect(resumo.queryByText("Sem data")).not.toBeInTheDocument();
  });

  it("a data sai como o mockup escreve e cai no `quando` quando não há data", () => {
    montar();

    expect(screen.getByText("26 dez")).toBeInTheDocument();
    expect(screen.getByText("há 1 hora")).toBeInTheDocument();
  });
});

describe("Feedback — ações", () => {
  it("o menu exporta o recorte da aba e do tipo", async () => {
    montar();
    await userEvent.click(aba(texto("feedback.aba.resolvidos")));

    await userEvent.click(screen.getByRole("button", { name: texto("feedback.acoes") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("feedback.exportar") }));

    expect(exportarArquivo).toHaveBeenCalledTimes(1);
    const [, colunas, linhas] = exportarArquivo.mock.calls[0];
    expect(colunas).toHaveLength(7);
    expect((linhas as Relato[]).map((r) => r.id)).toEqual(["r3"]);
  });

  it("o menu abre o gerenciamento de acesso", async () => {
    const aoGerenciarAcesso = vi.fn();
    montar({ aoGerenciarAcesso });

    await userEvent.click(screen.getByRole("button", { name: texto("feedback.acoes") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("feedback.acesso") }));

    expect(aoGerenciarAcesso).toHaveBeenCalledTimes(1);
  });

  it("o botão do topo e o do cartão abrem o relato novo", async () => {
    const aoNovoRelato = vi.fn();
    montar({ aoNovoRelato });

    await userEvent.click(screen.getByRole("button", { name: texto("feedback.novoItem") }));
    await userEvent.click(screen.getByRole("button", { name: texto("feedback.verTodos") }));

    expect(aoNovoRelato).toHaveBeenCalledTimes(2);
  });

  it("o cartão de acesso mostra quem tem e quem não tem, e o botão gerencia", async () => {
    const aoGerenciarAcesso = vi.fn();
    montar({
      aoGerenciarAcesso,
      acessos: [
        { id: "a1", nome: "Ana", temAcesso: true },
        { id: "a2", nome: "Bruno", temAcesso: false },
      ],
    });

    const resumo = lateral();
    expect(resumo.getByText("Ana")).toBeInTheDocument();
    expect(resumo.getByText("Bruno")).toBeInTheDocument();
    expect(resumo.getByText(texto("feedback.acesso.tem"))).toBeInTheDocument();
    expect(resumo.getByText(texto("feedback.acesso.sem"))).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: texto("feedback.acesso.gerenciar") }));
    expect(aoGerenciarAcesso).toHaveBeenCalledTimes(1);
  });
});

describe("Feedback — estado de falha", () => {
  it("falha troca o conteúdo pelo aviso e mantém o cabeçalho", () => {
    montar({ falha: true });

    expect(screen.getByRole("heading", { name: texto("feedback.titulo") })).toBeInTheDocument();
    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
    expect(titulosNaTela()).toEqual([]);
  });
});
