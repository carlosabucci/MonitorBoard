/**
 * A lista de Comunicados: estado, cartões e os números da lateral (#790).
 *
 * A tela mede 32% de ramos e 34% de funções, a pior do relatório. O que já
 * estava preso era só a falha sem dado. O resto é estado de tela: o filtro de
 * estado (que abre em "publicado" e esconde rascunho e agendado), o que cada
 * cartão mostra quando o campo existe e quando não existe, e a lateral com
 * pendentes e a taxa de leitura.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AnnouncementsPage, type Comunicado } from "./announcements-page";

const exportarArquivo = vi.fn();

vi.mock("../../csv", async (importOriginal) => {
  const real = await importOriginal<typeof import("../../csv")>();
  return {
    ...real,
    exportarArquivo: (...args: unknown[]) => exportarArquivo(...args),
  };
});

const COMUNICADOS: Comunicado[] = [
  {
    id: "c1",
    titulo: "Novo escritório em Curitiba",
    autor: "Ana Ribeiro",
    area: "Produto",
    etiqueta: "Novidades",
    estado: "publicado",
    quando: "26 dez",
    leitura: 90,
    fixado: true,
    corpo: "A partir de janeiro o time de produto fica em Curitiba.",
    leituras: 40,
    comentarios: 3,
  },
  {
    id: "c2",
    titulo: "Fechamento do ano",
    autor: "Bruno Salles",
    area: "—",
    etiqueta: "",
    estado: "publicado",
    quando: "24 dez",
    leitura: 70,
    fixado: false,
    leituras: 20,
    comentarios: 0,
  },
  {
    id: "c3",
    titulo: "Retrospectiva de janeiro",
    autor: "Carla Dias",
    area: "Diretoria",
    etiqueta: "",
    estado: "agendado",
    quando: "12 jan · 09:00",
    leitura: 0,
    fixado: false,
  },
  {
    id: "c4",
    titulo: "Rascunho de metas",
    autor: "Diego Sato",
    area: "Diretoria",
    etiqueta: "",
    estado: "rascunho",
    quando: "ontem",
    leitura: 0,
    fixado: false,
  },
  {
    id: "c5",
    titulo: "Pesquisa de clima",
    autor: "Elisa Prado",
    area: "Pessoas",
    etiqueta: "",
    estado: "publicado",
    quando: "20 dez",
    leitura: 50,
    fixado: false,
  },
];

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

function montar(props: Partial<Parameters<typeof AnnouncementsPage>[0]> = {}) {
  return renderTela(<AnnouncementsPage comunicados={COMUNICADOS} {...props} />);
}

/** Só os cartões da coluna principal: a lateral também repete títulos. */
function titulosNaTela() {
  const cartoes = Array.from(document.querySelectorAll(".mb-comunicado-card"));
  return COMUNICADOS.filter((c) => cartoes.some((el) => el.textContent?.includes(c.titulo))).map(
    (c) => c.titulo,
  );
}

function lateral() {
  return within(screen.getByRole("complementary", { name: texto("comunicados.lateral") }));
}

async function escolherEstado(nome: string) {
  await userEvent.click(screen.getByRole("button", { name: texto("comunicados.filtro.canais") }));
  await userEvent.click(screen.getByRole("menuitem", { name: nome }));
}

beforeEach(() => {
  exportarArquivo.mockReset();
  exportarArquivo.mockResolvedValue(null);
  vi.stubEnv("VITE_MOCKS", "0");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Comunicados — filtro de estado", () => {
  it("abre nos publicados e esconde agendado e rascunho", () => {
    montar();

    expect(titulosNaTela()).toEqual([
      "Novo escritório em Curitiba",
      "Fechamento do ano",
      "Pesquisa de clima",
    ]);
  });

  it("Todos mostra os cinco", async () => {
    montar();
    await escolherEstado(texto("comunicados.filtro.todos"));

    expect(titulosNaTela()).toHaveLength(5);
  });

  it("Agendado mostra só o agendado e Rascunho só o rascunho", async () => {
    montar();
    await escolherEstado(texto("comunicados.estado.agendado"));
    expect(titulosNaTela()).toEqual(["Retrospectiva de janeiro"]);

    await escolherEstado(texto("comunicados.estado.rascunho"));
    expect(titulosNaTela()).toEqual(["Rascunho de metas"]);
  });

  it("estado sem nenhum comunicado diz que está vazio", async () => {
    renderTela(
      <AnnouncementsPage comunicados={[COMUNICADOS[0]]} />,
    );
    await escolherEstado(texto("comunicados.estado.rascunho"));

    expect(screen.getAllByText(texto("comunicados.vazio")).length).toBeGreaterThan(0);
  });

  it("o cabeçalho conta publicados e agendados", () => {
    montar();

    // 3 publicados · 1 agendado: o número 1 vai no singular, o resto no plural.
    expect(
      screen.getByText(
        `3 ${texto("comunicados.contagem.publicados")} · 1 ${texto("comunicados.contagem.agendado")}`,
      ),
    ).toBeInTheDocument();
  });
});

describe("Comunicados — o cartão", () => {
  it("mostra o corpo quando existe e a etiqueta quando existe", () => {
    montar();

    expect(
      screen.getByText("A partir de janeiro o time de produto fica em Curitiba."),
    ).toBeInTheDocument();
    expect(screen.getByText("Novidades")).toBeInTheDocument();
  });

  it("não mostra área quando ela é o traço do vazio", () => {
    montar();

    expect(screen.queryByText("—")).not.toBeInTheDocument();
  });

  it("leituras e comentários só aparecem quando o dado existe", () => {
    montar();

    expect(screen.getByText(texto("comunicados.leituras", undefined, { n: 40 }))).toBeInTheDocument();
    expect(screen.getByText(texto("comunicados.comentarios", undefined, { n: 3 }))).toBeInTheDocument();
    // O comunicado sem o campo não ganha a linha: só o que tem `comentarios`
    // definido aparece, inclusive quando o número é zero.
    expect(screen.getAllByText(texto("comunicados.comentarios", undefined, { n: 0 }))).toHaveLength(1);
  });

  it("a porcentagem de leitura é só de comunicado publicado", async () => {
    montar();
    await escolherEstado(texto("comunicados.filtro.todos"));

    expect(screen.getAllByText(texto("comunicados.leituraPct", undefined, { n: 90 }))).toHaveLength(1);
    // Agendado e rascunho têm `leitura: 0` e não mostram porcentagem nenhuma.
    expect(screen.queryByText(texto("comunicados.leituraPct", undefined, { n: 0 }))).not.toBeInTheDocument();
  });

  it("o fixado ganha o selo", () => {
    montar();

    expect(screen.getByLabelText(texto("comunicados.fixado"))).toBeInTheDocument();
  });
});

describe("Comunicados — a lateral", () => {
  it("lista os pendentes, com agendado dizendo a data e rascunho dizendo rascunho", () => {
    montar();

    const pendentes = lateral();
    expect(pendentes.getByText("Retrospectiva de janeiro")).toBeInTheDocument();
    expect(pendentes.getByText("Rascunho de metas")).toBeInTheDocument();
    expect(
      pendentes.getByText(`${texto("comunicados.agendadoEm")} 12 jan`),
    ).toBeInTheDocument();
    expect(pendentes.getByText(texto("comunicados.rascunho"))).toBeInTheDocument();
  });

  it("a taxa média é a média dos publicados, arredondada", () => {
    montar();

    // (90 + 70 + 50) / 3 = 70.
    expect(lateral().getByText("70%")).toBeInTheDocument();
  });

  it("a taxa vinda da API vence a conta da tela", () => {
    montar({ leituraMedia: 88 });

    expect(lateral().getByText("88%")).toBeInTheDocument();
  });

  it("sem nenhum publicado, a taxa fica em vez de zero", () => {
    renderTela(<AnnouncementsPage comunicados={[COMUNICADOS[2]]} />);

    expect(lateral().getByText("—")).toBeInTheDocument();
  });

  it("a lateral soma leituras e comentários de todos os comunicados", () => {
    montar();

    const resumo = lateral();
    expect(resumo.getByText(texto("comunicados.kpi.publicados"))).toBeInTheDocument();
    // 40 + 20, e 3 + 0. O "3" aparece duas vezes: publicados e comentários.
    expect(resumo.getByText("60")).toBeInTheDocument();
    expect(resumo.getAllByText("3")).toHaveLength(2);
  });
});

describe("Comunicados — ações", () => {
  it("o CSV leva o recorte do estado escolhido", async () => {
    montar();
    await escolherEstado(texto("comunicados.estado.rascunho"));

    await userEvent.click(screen.getByRole("button", { name: texto("comunicados.acoes") }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: texto("comunicados.exportar") }),
    );

    expect(exportarArquivo).toHaveBeenCalledTimes(1);
    const [, colunas, linhas] = exportarArquivo.mock.calls[0];
    expect(colunas).toHaveLength(6);
    expect((linhas as Comunicado[]).map((c) => c.id)).toEqual(["c4"]);
  });

  it("novo comunicado chama quem a tela recebeu", async () => {
    const aoCriar = vi.fn();
    montar({ aoCriar });

    await userEvent.click(screen.getByRole("button", { name: texto("comunicados.novo") }));

    expect(aoCriar).toHaveBeenCalledTimes(1);
  });
});
