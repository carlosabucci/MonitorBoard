import "@testing-library/jest-dom/vitest";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Feedback, type Relato } from "./Feedback";

// Sem relato a tela mostra o vazio, e vazio não tem linha para animar.
const RELATOS: Relato[] = [
  { id: "r1", titulo: "Filtro por pessoa", tipo: "sugestao", estado: "aberto", prioridade: "media", autor: "Ana", quando: "hoje" },
  { id: "r2", titulo: "Calendário cortando evento", tipo: "bug", estado: "analise", prioridade: "alta", autor: "Diego", quando: "ontem" },
];

/**
 * O CSS de movimento só vale se os seletores casarem com o que a tela
 * renderiza. Este teste monta a tela e confere a estrutura que as regras
 * `.mb-feedback-lista .mb-table__tabela tbody tr` e `.mb-feedback-lista .mb-badge`
 * pressupõem — um seletor que não casa é animação que ninguém vê.
 */
describe("estrutura que o movimento de Feedback precisa", () => {
  it("a lista tem a classe e as linhas de tabela dentro dela", () => {
    const { container } = render(
      <ToastProvider>
        <Feedback relatos={RELATOS} />
      </ToastProvider>,
    );

    const lista = container.querySelector(".mb-feedback-lista");
    expect(lista).not.toBeNull();
    expect(lista?.querySelector(".mb-table__tabela tbody tr")).not.toBeNull();
    expect(lista?.querySelector(".mb-badge")).not.toBeNull();
  });
});
