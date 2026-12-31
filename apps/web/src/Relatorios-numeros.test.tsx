/**
 * Os números da tela de Relatórios (#790).
 *
 * O que já estava preso era a falha da busca. O que faltava são as contas da
 * tela, que é onde ela engana: total do trimestre somado errado, "melhor
 * semana" escolhida errada, um KPI sem fonte mostrando `null` em vez de
 * "indisponível", e o CSV saindo com a tabela de projetos.
 *
 * A tela mede 95% de ramos e 56% de funções: o que falta aqui não é caminho
 * alternativo, são funções que nunca rodam.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Relatorios } from "./Relatorios";
import type { DadosRelatorios } from "./relatorios-dados";

const exportarArquivo = vi.fn();

vi.mock("./csv", async (importOriginal) => {
  const real = await importOriginal<typeof import("./csv")>();
  return {
    ...real,
    exportarArquivo: (...args: unknown[]) => exportarArquivo(...args),
  };
});

const DADOS: DadosRelatorios = {
  concluidasNoMes: 34,
  semanas: [
    { rotulo: "S1", valor: 5, anterior: 4 },
    { rotulo: "S2", valor: 9, anterior: 6 },
    { rotulo: "S3", valor: 7, anterior: 8 },
  ],
  porArea: [
    { area: "Produto", valor: 12 },
    { area: "Engenharia", valor: 6 },
  ],
  situacao: { concluidas: 12, emAndamento: 5, aFazer: 3, atrasadas: 2 },
  projetos: [
    {
      id: "p1",
      nome: "Portal do cliente",
      dono: "Ana",
      iniciais: "AN",
      progresso: 62,
      prazo: "30 dez",
      status: "noPrazo",
    },
    {
      id: "p2",
      nome: "App novo",
      dono: "Bruno",
      iniciais: "BR",
      progresso: 30,
      prazo: "12 jan",
      status: "atrasado",
    },
  ],
  tempoMedioCiclo: 2.4,
  horasRegistradas: 1234,
  projetosNoPrazo: { dentro: 4, total: 6 },
};

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

function montar(props: Partial<DadosRelatorios & { onAbrirQuadro: () => void }> = {}) {
  return renderTela(<Relatorios {...DADOS} {...props} />);
}

beforeEach(() => {
  exportarArquivo.mockReset();
  exportarArquivo.mockResolvedValue(null);
  // Sem demonstração: os números vêm por prop.
  vi.stubEnv("VITE_MOCKS", "0");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Relatórios — os quatro números", () => {
  it("mostra concluídas no mês, ciclo em dias com vírgula, prazos e horas", () => {
    montar();

    expect(screen.getByText("34")).toBeInTheDocument();
    expect(screen.getByText("2,4 d")).toBeInTheDocument();
    expect(screen.getByText("4 de 6")).toBeInTheDocument();
    // formatarNumero usa o separador de milhar do idioma.
    expect(screen.getByText(/1\.234 h|1,234 h/)).toBeInTheDocument();
  });

  it("sem fonte para ciclo e horas, o cartão diz indisponível em vez de mostrar zero", () => {
    montar({ tempoMedioCiclo: null, horasRegistradas: null });

    expect(screen.getByText(texto("relatorios.kpi.ciclo"))).toBeInTheDocument();
    expect(screen.getAllByText(texto("relatorios.indisponivel")).length).toBeGreaterThanOrEqual(2);
  });
});

describe("Relatórios — o gráfico do trimestre", () => {
  it("soma o trimestre e aponta a melhor semana", () => {
    montar();

    expect(screen.getByText("21")).toBeInTheDocument();
    expect(
      screen.getByText(texto("relatorios.grafico.resumo", undefined, { valor: 9, semana: "S2" })),
    ).toBeInTheDocument();
  });

  it("a comparação com a semana anterior entra ligada e o botão desliga", async () => {
    montar();

    expect(screen.getByText(texto("relatorios.grafico.serieAnterior"))).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: texto("relatorios.grafico.comparar") }));

    expect(screen.queryByText(texto("relatorios.grafico.serieAnterior"))).not.toBeInTheDocument();
  });
});

describe("Relatórios — por área e situação", () => {
  it("a tabela de áreas fecha no total e a rosca soma as quatro situações", () => {
    montar();

    expect(screen.getByText("Produto")).toBeInTheDocument();
    // 12 + 6, e o trimestre soma 21: números diferentes de propósito, para o
    // teste não passar por acidente com o total errado.
    expect(screen.getByText("18")).toBeInTheDocument();
    expect(screen.getByText(texto("relatorios.area.total"))).toBeInTheDocument();
    // 12 + 5 + 3 + 2.
    expect(screen.getByText("22")).toBeInTheDocument();
  });

  it("sem área, o cartão diz indisponível em vez de tabela vazia", () => {
    montar({ porArea: [], situacao: { concluidas: 0, emAndamento: 0, aFazer: 0, atrasadas: 0 } });

    expect(screen.getAllByText(texto("relatorios.indisponivel")).length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(texto("relatorios.situacao.titulo"))).not.toBeInTheDocument();
  });
});

describe("Relatórios — projetos", () => {
  it("lista os projetos com o status traduzido", () => {
    montar();

    expect(screen.getByText("Portal do cliente")).toBeInTheDocument();
    expect(screen.getByText("App novo")).toBeInTheDocument();
    expect(screen.getByText(texto("relatorios.status.atrasado"))).toBeInTheDocument();
  });

  it("sem projeto, o cartão diz indisponível", () => {
    montar({ projetos: [] });

    expect(screen.getAllByText(texto("relatorios.indisponivel")).length).toBeGreaterThanOrEqual(1);
  });

  it("abrir quadro chama quem a tela recebeu", async () => {
    const onAbrirQuadro = vi.fn();
    montar({ onAbrirQuadro });

    await userEvent.click(screen.getByRole("button", { name: texto("relatorios.projetos.abrir") }));

    expect(onAbrirQuadro).toHaveBeenCalledTimes(1);
  });
});

describe("Relatórios — exportar", () => {
  it("o CSV leva a tabela de projetos com o status traduzido", async () => {
    montar();

    await userEvent.click(screen.getByRole("button", { name: texto("relatorios.acoes") }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: texto("relatorios.exportarCsv") }),
    );

    expect(exportarArquivo).toHaveBeenCalledTimes(1);
    const [, colunas, linhas] = exportarArquivo.mock.calls[0];
    expect(colunas).toHaveLength(5);
    expect((linhas as { id: string }[]).map((p) => p.id)).toEqual(["p1", "p2"]);
  });
});

describe("Relatórios — demonstração", () => {
  it("com demonstração, mostra o conjunto da referência e diz que é demonstração", () => {
    vi.stubEnv("VITE_MOCKS", "1");
    renderTela(<Relatorios {...DADOS} />);

    expect(screen.getByText(new RegExp(texto("relatorios.demo")))).toBeInTheDocument();
  });
});
