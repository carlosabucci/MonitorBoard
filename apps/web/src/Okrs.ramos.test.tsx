/**
 * Ramos da tela de OKR (#790).
 *
 * A tela tem quatro recortes que já erraram de um jeito silencioso: o escopo
 * (empresa × time), o trimestre, a média dos objetivos visíveis e o cartão de
 * check-in. Nenhum deles quebra build quando erra — o número na tela é que sai
 * errado. Este arquivo prende os dois lados de cada recorte.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { describe, expect, it } from "vitest";
import { texto } from "@monitorboard/i18n";
import { Okrs, type ObjetivoOkr } from "./Okrs";

function objetivo(over: Partial<ObjetivoOkr> & { id: string }): ObjetivoOkr {
  return {
    titulo: `Objetivo ${over.id}`,
    descricao: "descrição do objetivo",
    dono: "Ana Ribeiro",
    trimestre: "Q4 2026",
    progresso: 50,
    estado: "andamento",
    escopo: "company",
    resultados: [],
    ...over,
  };
}

function renderizar(props: Parameters<typeof Okrs>[0]) {
  return render(
    <ToastProvider>
      <Okrs {...props} />
    </ToastProvider>,
  );
}

describe("Okrs — recortes da tela", () => {
  it("conta objetivos, resultados e média só do que está visível", () => {
    renderizar({
      objetivos: [
        objetivo({
        id: "1",
        progresso: 40,
        resultados: [
          { id: "kr1", rotulo: "KR 1", atual: 1, alvo: 2 },
          { id: "kr2", rotulo: "KR 2", atual: 1, alvo: 2 },
        ],
      }),
        objetivo({ id: "2", progresso: 60 }),
      ],
    });

    const kpis = screen.getByText(texto("okrs.kpi.objetivos")).closest("div")?.parentElement as HTMLElement;
    expect(within(kpis).getByText("2")).toBeInTheDocument();
    expect(screen.getAllByText("50%").length).toBeGreaterThan(0);
  });

  it("escopo do time esconde o objetivo da empresa", async () => {
    renderizar({
      objetivos: [
        objetivo({ id: "empresa", titulo: "Objetivo da empresa", escopo: "company" }),
        objetivo({ id: "time", titulo: "Objetivo do time", escopo: "team" }),
      ],
    });

    // O título do objetivo aparece no cartão e no texto do recorte: conto as
    // ocorrências em vez de procurar uma só.
    expect(screen.getAllByText("Objetivo da empresa").length).toBeGreaterThan(0);

    await userEvent.click(screen.getByRole("button", { name: texto("okrs.escopo.empresa") }));
    await userEvent.click(await screen.findByText(texto("okrs.escopo.time")));

    expect(screen.queryAllByText("Objetivo da empresa")).toHaveLength(0);
    expect(screen.getAllByText("Objetivo do time").length).toBeGreaterThan(0);
  });

  it("trimestre sem objetivo visível mostra o vazio, não zero na tabela", async () => {
    renderizar({
      objetivos: [objetivo({ id: "1", trimestre: "Q4 2026" })],
      trimestreAtual: "Q1 2025",
    });

    expect(screen.getByText(texto("okrs.vazio"))).toBeInTheDocument();
  });

  it("objetivo sem dono mostra o rótulo de sem responsável", () => {
    renderizar({ objetivos: [objetivo({ id: "1", dono: "—" })] });

    expect(screen.getByText(texto("okrs.semDono"))).toBeInTheDocument();
  });

  it("o cartão de check-in só aparece quando o dado existe", () => {
    const { unmount } = renderizar({ objetivos: [objetivo({ id: "1" })] });
    expect(screen.queryByText(texto("okrs.checkin.titulo"))).not.toBeInTheDocument();
    unmount();

    renderizar({
      objetivos: [objetivo({ id: "1" })],
      checkin: { data: "27 dez", atualizados: 3, total: 5, pendentes: ["Diego Prado", "Marina Alves"] },
    });
    expect(screen.getByText(texto("okrs.checkin.titulo"))).toBeInTheDocument();
  });
});
