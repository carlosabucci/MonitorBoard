/**
 * O Pulse é renderizado com dado real da API: o que não tem fonte no banco
 * aparece como "indisponível", nunca como número de exemplo, e o rótulo de
 * demonstração só existe quando a tela roda com o conteúdo de referência.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pulse } from "./Pulse";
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
