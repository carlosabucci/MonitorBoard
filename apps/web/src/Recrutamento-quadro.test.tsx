/**
 * O quadro de Contratação: números, CSV e o mover pelo teclado (#790).
 *
 * A tela mede 58,62% de funções, e o que faltava é justamente o que ela faz
 * além de desenhar: as contas do cabeçalho (que são duas contagens diferentes de
 * propósito), o arquivo que sai pelo menu e o caminho de teclado do cartão, que
 * existe para quem não usa mouse.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Recrutamento, type Candidato } from "./Recrutamento";

const exportarArquivo = vi.fn();

vi.mock("./csv", async (importOriginal) => {
  const real = await importOriginal<typeof import("./csv")>();
  return {
    ...real,
    exportarArquivo: (...args: unknown[]) => exportarArquivo(...args),
  };
});

const CANDIDATOS: Candidato[] = [
  {
    id: "c1",
    vaga: "Pessoa desenvolvedora",
    etapa: "triagem",
    status: "",
    meta: "currículo recebido ontem",
    tags: [],
    donoNome: "Ana",
    donoIniciais: "AN",
  },
  {
    id: "c2",
    vaga: "Pessoa designer",
    etapa: "entrevista",
    status: "",
    meta: "entrevista marcada",
    tags: [],
    donoNome: "Bruno",
    donoIniciais: "BR",
  },
  {
    id: "c3",
    vaga: "Pessoa gerente",
    etapa: "contratado",
    status: "",
    meta: "começa em janeiro",
    tags: [],
    donoNome: "Carla",
    donoIniciais: "CD",
  },
];

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

function montar(props: Partial<Parameters<typeof Recrutamento>[0]> = {}) {
  return renderTela(<Recrutamento candidatos={CANDIDATOS} vagasAbertas={3} {...props} />);
}

function cartao(vaga: string) {
  const alvo = screen.getByText(vaga).closest(".mb-kanban-cartao");
  if (!alvo) throw new Error(`cartão de ${vaga} não encontrado`);
  return alvo as HTMLElement;
}

beforeEach(() => {
  exportarArquivo.mockReset();
  exportarArquivo.mockResolvedValue(null);
});

describe("Contratação — números do cabeçalho", () => {
  it("em processo não conta quem já foi contratado, e o resumo diz as vagas", () => {
    montar();

    // Três candidatos, um contratado: dois em processo.
    expect(
      screen.getByText(new RegExp(texto("contratacao.resumo", undefined, { processo: 2, vagas: 3 }))),
    ).toBeInTheDocument();
  });

  it("carregando não mostra resumo nem pílulas, porque ainda não sabe os números", () => {
    montar({ estado: "carregando" });

    expect(screen.getByText(texto("comum.carregando"))).toBeInTheDocument();
    expect(screen.queryByText(new RegExp("em processo"))).not.toBeInTheDocument();
    expect(screen.queryByText(texto("contratacao.recrutadores"))).not.toBeInTheDocument();
  });

  it("sem tempo de fechamento, o cartão mostra traço e diz que está indisponível", () => {
    montar({ tempoFechamentoDias: null });

    expect(screen.getByText("—")).toBeInTheDocument();
    expect(screen.getAllByText(texto("relatorios.indisponivel")).length).toBeGreaterThan(0);
  });
});

describe("Contratação — exportar", () => {
  it("o CSV leva os candidatos com as cinco colunas do quadro", async () => {
    montar();

    await userEvent.click(screen.getByRole("button", { name: texto("contratacao.maisOpcoes") }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: texto("contratacao.exportarCandidatos") }),
    );

    expect(exportarArquivo).toHaveBeenCalledTimes(1);
    const [, colunas, linhas] = exportarArquivo.mock.calls[0];
    expect(colunas).toHaveLength(5);
    expect((linhas as Candidato[]).map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
  });
});

describe("Contratação — mover pelo teclado", () => {
  it("seta para a direita move o cartão para a etapa seguinte", async () => {
    const aoMover = vi.fn();
    montar({ aoMover });

    // O cartão se pega com espaço e só então a seta move: é o mesmo modelo do
    // arrastar, e sem pegar a seta não faz nada.
    cartao("Pessoa desenvolvedora").focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("[ArrowRight]");

    expect(aoMover).toHaveBeenCalledWith("c1", "entrevista");
  });

  it("seta para a esquerda na primeira etapa não move ninguém", async () => {
    const aoMover = vi.fn();
    montar({ aoMover });

    cartao("Pessoa desenvolvedora").focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("[ArrowLeft]");

    expect(aoMover).not.toHaveBeenCalled();
  });

  it("seta para a direita na última etapa também não move", async () => {
    const aoMover = vi.fn();
    montar({ aoMover });

    cartao("Pessoa gerente").focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("[ArrowRight]");

    expect(aoMover).not.toHaveBeenCalled();
  });

  it("solta com Escape não move nada", async () => {
    const aoMover = vi.fn();
    montar({ aoMover });

    cartao("Pessoa desenvolvedora").focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("[Escape]");
    await userEvent.keyboard("[ArrowRight]");

    expect(aoMover).not.toHaveBeenCalled();
  });

  it("sem quem grave o movimento, o cartão nem entra na ordem de tabulação", () => {
    montar();

    expect(cartao("Pessoa desenvolvedora")).not.toHaveAttribute("tabindex");
  });

  it("com quem grave, o cartão é focável", () => {
    montar({ aoMover: vi.fn() });

    expect(cartao("Pessoa desenvolvedora")).toHaveAttribute("tabindex", "0");
  });
});
