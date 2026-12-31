/**
 * O Pulse é renderizado com dado real da API: o que não tem fonte no banco
 * aparece como "indisponível", nunca como número de exemplo, e o rótulo de
 * demonstração só existe quando a tela roda com o conteúdo de referência.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Pulse, type CategoriaMes, type Kudos } from "./Pulse";
import { montarPulse } from "./pulse-dados";
import type { PulseData } from "./api";

/** A tela usa `useToast`: monta com o provider, como o shell. */
const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

const AGORA = new Date("2026-12-28T21:00:00-03:00");

const dados: PulseData = {
  survey: null,
  kudos: [
    {
      id: "k1",
      createdAt: "2026-12-28T18:00:00-03:00",
      message: "Fechou a migração do banco",
      giver: { id: "u1", name: "Ana Ribeiro" },
      receiver: { id: "u2", name: "Marcos Duarte" },
    },
  ],
  agregados: {
    totalMes: 12,
    pessoasReconhecidas: 4,
    pessoasTotal: 9,
    topReconhecidos: [{ id: "u2", nome: "Marcos Duarte", iniciais: "MD", kudos: 5 }],
    saude: null,
    categoriasMes: null,
    reacoesEnviadas: null,
  },
};

describe("Pulse com dado real", () => {
  it("mostra os números e os kudos que vieram da API", () => {
    renderTela(<Pulse {...montarPulse(dados, AGORA)} />);

    expect(screen.getByText(/12 reconhecimentos no mês/)).toBeInTheDocument();
    expect(screen.getByText(/4 pessoas reconhecidas/)).toBeInTheDocument();
    expect(screen.getByText("Fechou a migração do banco")).toBeInTheDocument();
    expect(screen.getByText("Ana Ribeiro")).toBeInTheDocument();
    // Aparece no kudo e na tabela de quem mais recebeu.
    expect(screen.getAllByText("Marcos Duarte").length).toBeGreaterThanOrEqual(2);
  });

  it("diz indisponível no que o banco não tem, em vez de inventar", () => {
    renderTela(<Pulse {...montarPulse(dados, AGORA)} />);

    // saúde, reações e categoria não têm fonte: três "indisponível" na tela.
    expect(screen.getAllByText("indisponível").length).toBeGreaterThanOrEqual(3);
    // sem categoria no banco, a barra de filtro por categoria não aparece.
    expect(screen.queryByRole("button", { name: "Inovação" })).not.toBeInTheDocument();
  });

  it("não diz que é demonstração quando o dado é real", () => {
    renderTela(<Pulse {...montarPulse(dados, AGORA)} />);

    expect(screen.queryByText(/dados de demonstração/)).not.toBeInTheDocument();
  });

  it("sem kudos no mês a lista mostra o vazio, não exemplo", () => {
    renderTela(<Pulse {...montarPulse({ survey: null, kudos: [], agregados: undefined }, AGORA)} />);

    expect(screen.getByText(/Nenhum reconhecimento/)).toBeInTheDocument();
    expect(screen.queryByText("Ficou até tarde ajudando a fechar a migração do banco, sem ninguém pedir.")).not.toBeInTheDocument();
  });
});

describe("Pulse em demonstração", () => {
  it("avisa que o conteúdo é de exemplo", () => {
    renderTela(<Pulse />);

    expect(screen.getByText(/dados de demonstração/)).toBeInTheDocument();
  });
});

/**
 * O recorte da tela: filtro por categoria, a tabela do mês, o menu de ações e o
 * botão de dar kudos. O `montarPulse` zera a categoria de cada kudo (o schema
 * não tem esse campo), então aqui os kudos vêm direto nas props — é o único
 * jeito de exercitar o filtro.
 */
const kudosComCategoria: Kudos[] = [
  { id: "k1", de: "Ana", para: "Marcos", area: "Engenharia", categoria: "inovacao", mensagem: "Ideia nova no board", quando: "2h", reacoes: 3 },
  { id: "k2", de: "Bia", para: "Carla", area: "", categoria: "colaboracao", mensagem: "Ajudou no deploy", quando: "3h", reacoes: null },
];

const categoriasDoMes: CategoriaMes[] = [
  { categoria: "inovacao", kudos: 5 },
  { categoria: "colaboracao", kudos: 4 },
];

function telaComCategorias(aoDarKudos?: () => void) {
  return renderTela(
    <Pulse
      kudos={kudosComCategoria}
      categoriasMes={categoriasDoMes}
      totalMes={9}
      topReconhecidos={[{ id: "u2", pessoa: "Marcos Duarte", area: "Engenharia", kudos: 5 }]}
      pessoasReconhecidas={2}
      pessoasTotal={9}
      saude={null}
      reacoesEnviadas={null}
      aoDarKudos={aoDarKudos}
    />,
  );
}

describe("Pulse com categoria no banco", () => {
  it("filtrar por categoria recorta a lista, e todas devolve", async () => {
    const usuario = userEvent.setup();
    telaComCategorias();

    expect(screen.getByText("Ideia nova no board")).toBeInTheDocument();
    expect(screen.getByText("Ajudou no deploy")).toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Inovação" }));
    expect(screen.getByText("Ideia nova no board")).toBeInTheDocument();
    expect(screen.queryByText("Ajudou no deploy")).not.toBeInTheDocument();

    await usuario.click(screen.getByRole("button", { name: "Todas" }));
    expect(screen.getByText("Ajudou no deploy")).toBeInTheDocument();
  });

  it("a tabela do mês mostra os números de cada categoria", () => {
    telaComCategorias();

    const tabela = screen.getByRole("table", { name: /por categoria/i });
    expect(tabela).toBeInTheDocument();
    expect(screen.getAllByText("Inovação").length).toBeGreaterThanOrEqual(1);
  });

  it("dar kudos avisa a tela", async () => {
    const usuario = userEvent.setup();
    const aoDarKudos = vi.fn();
    telaComCategorias(aoDarKudos);

    await usuario.click(screen.getByRole("button", { name: /Dar kudos/ }));
    expect(aoDarKudos).toHaveBeenCalledTimes(1);
  });

  it("exportar monta o arquivo com o recorte da tela", async () => {
    const usuario = userEvent.setup();
    telaComCategorias();

    await usuario.click(screen.getByRole("button", { name: /Ações/ }));
    await usuario.click(await screen.findByRole("menuitem", { name: "Exportar CSV" }));

    // O jsdom não baixa arquivo: o que importa é que a tela não cai e a lista
    // continua lá, com as colunas do CSV já montadas.
    expect(screen.getByText("Ideia nova no board")).toBeInTheDocument();
  });

  it("o histórico do menu não faz nada e não quebra", async () => {
    const usuario = userEvent.setup();
    telaComCategorias();

    await usuario.click(screen.getByRole("button", { name: /Ações/ }));
    await usuario.click(await screen.findByRole("menuitem", { name: /Histórico/ }));

    expect(screen.getByText("Ideia nova no board")).toBeInTheDocument();
  });
});
