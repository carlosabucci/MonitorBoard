import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { texto } from "@monitorboard/i18n";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Painel } from "./Painel";

/**
 * O painel consumindo o dado que o App busca (#169).
 *
 * Antes a tela ignorava tudo o que chegava e mostrava número do desenho. O que
 * estes testes prendem: o que a API entrega aparece, o que ela não entrega
 * continua vindo do desenho (e está marcado com TODO no componente), e a falha
 * sem dado mostra o aviso sem tirar o cabeçalho da tela.
 */
const tarefas = [
  { id: "t1", titulo: "Revisar tokens do ui-kit", projeto: "Redesign do app", responsavel: "Ana Ribeiro", prazo: "2026-12-28", status: "Em andamento" },
  { id: "t2", titulo: "Fechar folha de dezembro", projeto: "Financeiro 2.0", responsavel: "Carla Nunes", prazo: "ontem", status: "Atrasada" },
];

describe("Painel: dado real", () => {
  it("os números que a API entrega aparecem no lugar do desenho", () => {
    render(<Painel pendentes={7} reunioes={2} projetos={3} tarefas={tarefas} />);

    // Sete tarefas pendentes e três projetos abertos: os dois vêm de `stats`.
    // O número pode aparecer em mais de um lugar (cartão e resumo), então a
    // conferência é "aparece", não "aparece uma vez só".
    expect(screen.getAllByText("7").length).toBeGreaterThan(0);
    expect(screen.getAllByText("3").length).toBeGreaterThan(0);
    expect(screen.getAllByText("2").length).toBeGreaterThan(0);
  });

  it("a tabela de recentes mostra as tarefas da API, não as do desenho", () => {
    render(<Painel pendentes={7} tarefas={tarefas} />);

    expect(screen.getByText("Revisar tokens do ui-kit")).toBeInTheDocument();
    expect(screen.getByText("Fechar folha de dezembro")).toBeInTheDocument();
    // Tarefa que só existe no desenho não pode aparecer quando há dado real.
    expect(screen.queryByText("Migrar auth para Rust")).not.toBeInTheDocument();
  });

  it("o prazo em texto da API é mostrado como veio, e o ISO vira data curta", () => {
    render(<Painel pendentes={7} tarefas={tarefas} />);

    expect(screen.getByText("ontem")).toBeInTheDocument();
    expect(screen.getAllByText(/28/).length).toBeGreaterThan(0);
  });

  it("sem dado e com falha, o aviso entra no lugar do conteúdo e o cabeçalho fica", () => {
    render(<Painel falha aoTentarDeNovo={() => undefined} aoNovaTarefa={() => undefined} />);

    expect(screen.getByRole("button", { name: texto("painel.novaTarefa") })).toBeInTheDocument();
    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
  });

  it("com dado em cache e falha, o conteúdo continua e a faixa avisa que ele pode estar velho", () => {
    render(<Painel falha pendentes={7} tarefas={tarefas} />);

    expect(screen.getByText("Revisar tokens do ui-kit")).toBeInTheDocument();
    // O aviso de "esta tela não carregou" não entra: a tela está ali. O que
    // entra é a faixa de "não carregou tudo", acima do conteúdo.
    expect(screen.queryByText(texto("comum.telaIndisponivel"))).not.toBeInTheDocument();
    expect(screen.getByText(texto("comum.apiIndisponivel"))).toBeInTheDocument();
  });
});

/**
 * O que a API não entrega não pode aparecer como dado real (#169, #1034).
 *
 * No modo de demonstração os números do desenho continuam — é o que vai para
 * print. Fora dele, cartão e linha sem fonte dizem "—".
 */
describe("Painel: número sem fonte", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("fora do modo de demonstração, concluídas e horas aparecem como indisponíveis", () => {
    vi.stubEnv("VITE_MOCKS", "0");
    render(<Painel pendentes={7} />);

    // Os dois cartões sem fonte não mostram número nenhum.
    expect(screen.queryByText("62")).not.toBeInTheDocument();
    expect(screen.queryByText("1.284 h")).not.toBeInTheDocument();
    // Os números de `stats` também não podem cair no valor do desenho quando a
    // API não respondeu: sem `stats`, o cartão e a linha dizem que não há dado.
    expect(screen.queryByText("148")).not.toBeInTheDocument();
    expect(screen.queryByText("12")).not.toBeInTheDocument();
    expect(screen.queryByText("6")).not.toBeInTheDocument();
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
  });

  it("no modo de demonstração, o número do desenho continua", () => {
    vi.stubEnv("VITE_MOCKS", "1");
    render(<Painel pendentes={7} />);

    expect(screen.getAllByText("62").length).toBeGreaterThan(0);
    expect(screen.getAllByText("1.284 h").length).toBeGreaterThan(0);
  });
});
