/**
 * O CSV de Comunicados e o menu de ações.
 *
 * A suíte da lista prende o filtro de estado, os cartões e a lateral. Ficava de
 * fora o único caminho que monta o arquivo: as seis colunas do CSV e o recorte
 * de estado aplicado a elas. Como o hook de exportar é falso no teste, as
 * funções de valor de cada coluna precisam ser chamadas à mão — é nelas que o
 * estado vira palavra e a leitura ganha o "%".
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto, type ChaveSemVariaveis } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { AnnouncementsPage, type Comunicado } from "./announcements-page";

const exportar = vi.hoisted(() => vi.fn());
vi.mock("../../use-exportar", () => ({ useExportarCsv: () => exportar }));

const comunicados: Comunicado[] = [
  { id: "c1", titulo: "Novo escritório", autor: "Ana Ribeiro", area: "Produto", etiqueta: "Novidades", estado: "publicado", quando: "26 dez", leitura: 90, fixado: true },
  { id: "c2", titulo: "Recesso de janeiro", autor: "Bia Ferraz", area: "Pessoas", etiqueta: "Avisos", estado: "agendado", quando: "2 jan", leitura: 0, fixado: false },
  { id: "c3", titulo: "Rascunho do balanço", autor: "Rafael Nunes", area: "Financeiro", etiqueta: "Avisos", estado: "rascunho", quando: "—", leitura: 0, fixado: false },
];

const renderizar = (props: Parameters<typeof AnnouncementsPage>[0]) =>
  render(
    <ToastProvider>
      <AnnouncementsPage {...props} />
    </ToastProvider>,
  );

async function itemDoMenu(nomeMenu: string, item: string) {
  await userEvent.click(screen.getByRole("button", { name: nomeMenu }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

describe("AnnouncementsPage › exportar", () => {
  it("leva as seis colunas e só o que o filtro de estado mostra", async () => {
    renderizar({ comunicados });

    // A tela abre em "publicado": o arquivo tem de sair com um comunicado só.
    await itemDoMenu(texto("comunicados.acoes"), texto("comunicados.exportar"));

    await waitFor(() => expect(exportar).toHaveBeenCalledTimes(1));
    const [tela, colunas, linhas] = exportar.mock.calls[0] as [
      string,
      { titulo: string; valor: (c: Comunicado) => string }[],
      Comunicado[],
    ];

    expect(tela).toBe(texto("comunicados.titulo"));
    expect(colunas.map((c) => c.titulo)).toEqual([
      texto("comunicados.coluna.comunicado"),
      texto("comunicados.coluna.autor"),
      texto("comunicados.coluna.area"),
      texto("comunicados.coluna.estado"),
      texto("comunicados.coluna.quando"),
      texto("comunicados.coluna.leitura"),
    ]);
    expect(linhas.map((c) => c.id)).toEqual(["c1"]);

    const estados: Record<string, ChaveSemVariaveis> = {
      publicado: "comunicados.estado.publicado",
      agendado: "comunicados.estado.agendado",
      rascunho: "comunicados.estado.rascunho",
    };
    const alvo = linhas[0]!;
    expect(colunas.map((c) => c.valor(alvo))).toEqual([
      "Novo escritório",
      "Ana Ribeiro",
      "Produto",
      texto(estados[alvo.estado]!),
      "26 dez",
      "90%",
    ]);
  });

  it("trocando o filtro para Todos, o arquivo leva os três", async () => {
    renderizar({ comunicados });

    await itemDoMenu(texto("comunicados.filtro.canais"), texto("comunicados.filtro.todos"));
    await itemDoMenu(texto("comunicados.acoes"), texto("comunicados.exportar"));

    await waitFor(() => expect(exportar).toHaveBeenCalledTimes(1));
    const linhas = exportar.mock.calls[0]![2] as Comunicado[];
    expect(linhas.map((c) => c.id)).toEqual(["c1", "c2", "c3"]);
  });
});

describe("AnnouncementsPage › menu do cabeçalho", () => {
  it("modelos não derruba a tela", async () => {
    renderizar({ comunicados });

    await itemDoMenu(texto("comunicados.acoes"), texto("comunicados.modelos"));

    expect(screen.getByRole("heading", { name: texto("comunicados.titulo") })).toBeInTheDocument();
  });
});
