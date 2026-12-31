/**
 * O CSV do quadro de Contratação coluna por coluna, e o cartão que abre a vaga.
 *
 * A suíte do quadro prende os números, o menu e o mover pelo teclado. Dois
 * caminhos ficavam de fora: as funções que montam cada célula do arquivo (o
 * teste de lá só conta as colunas, não chama nenhuma) e o clique no cartão que
 * abre a vaga. Sem eles, um CSV com "entrevista" cru no lugar da etapa traduzida
 * passaria despercebido.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { Recrutamento, type Candidato } from "./Recrutamento";

const exportar = vi.hoisted(() => vi.fn());
vi.mock("./use-exportar", () => ({ useExportarCsv: () => exportar }));

const candidatos: Candidato[] = [
  { id: "c1", vaga: "Pessoa desenvolvedora", etapa: "entrevista", status: "entrevista técnica", meta: "marcada para quinta", tags: [], donoNome: "Ana Ribeiro", donoIniciais: "AR" },
  { id: "c2", vaga: "Pessoa designer", etapa: "contratado", status: "", meta: "começa em janeiro", tags: [], donoNome: "Bruno Salles", donoIniciais: "BS" },
];

const renderizar = (props: Parameters<typeof Recrutamento>[0]) =>
  render(
    <ToastProvider>
      <Recrutamento {...props} />
    </ToastProvider>,
  );

describe("Recrutamento › CSV", () => {
  it("cada coluna leva o valor certo, com a etapa traduzida", async () => {
    renderizar({ candidatos });

    await userEvent.click(screen.getByRole("button", { name: texto("contratacao.maisOpcoes") }));
    await userEvent.click(await screen.findByRole("menuitem", { name: texto("contratacao.exportarCandidatos") }));

    await waitFor(() => expect(exportar).toHaveBeenCalledTimes(1));
    const [tela, colunas, linhas] = exportar.mock.calls[0] as [
      string,
      { titulo: string; valor: (c: Candidato) => string }[],
      Candidato[],
    ];

    expect(tela).toBe(texto("contratacao.titulo"));
    expect(colunas.map((c) => c.titulo)).toEqual([
      texto("contratacao.coluna.vaga"),
      texto("contratacao.coluna.etapa"),
      texto("contratacao.coluna.dono"),
      texto("contratacao.coluna.status"),
      texto("contratacao.coluna.contexto"),
    ]);

    const etapas: Record<string, ChaveSemVariaveis> = {
      triagem: "contratacao.etapa.triagem",
      entrevista: "contratacao.etapa.entrevista",
      proposta: "contratacao.etapa.proposta",
      contratado: "contratacao.etapa.contratado",
    };
    const alvo = linhas[0]!;
    expect(colunas.map((c) => c.valor(alvo))).toEqual([
      "Pessoa desenvolvedora",
      texto(etapas[alvo.etapa]!),
      "Ana Ribeiro",
      "entrevista técnica",
      "marcada para quinta",
    ]);
    // A etapa vai traduzida, não como a chave interna do quadro.
    expect(colunas[1]!.valor(alvo)).not.toBe(alvo.etapa);
  });
});

describe("Recrutamento › abrir a vaga", () => {
  it("clicar no cartão abre a vaga daquele candidato", async () => {
    const abrir = vi.fn();
    renderizar({ candidatos, aoAbrirVaga: abrir });

    // Com `aoAbrirVaga`, o título do cartão vira botão.
    await userEvent.click(screen.getByRole("button", { name: "Pessoa designer" }));

    expect(abrir).toHaveBeenCalledWith("c2");
  });
});

describe("Recrutamento › teclado na última etapa", () => {
  it("seta para a direita no fim do quadro não move ninguém", async () => {
    const mover = vi.fn();
    renderizar({ candidatos, aoMover: mover });

    const cartao = screen.getByText("Pessoa designer").closest(".mb-kanban-cartao") as HTMLElement;
    cartao.focus();
    await userEvent.keyboard(" ");
    await userEvent.keyboard("[ArrowRight]");

    // "contratado" é a última etapa: não há coluna vizinha para onde ir.
    expect(mover).not.toHaveBeenCalled();
  });
});
