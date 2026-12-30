/**
 * Os quatro cartões de Tarefas mostram a faísca do mockup (#149).
 *
 * O traço é desenho, não dado: cada path aqui tem de ser o mesmo que está em
 * `docs/design/mockups/tasks.html`. Por isso o teste lê o mockup e procura os
 * paths no DOM, em vez de repetir as strings do componente — se alguém trocar o
 * desenho, o teste acusa.
 */
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TodoPage, type TarefaItem } from "./todo-page";

const MOCKUP = resolve(__dirname, "../../../../../docs/design/mockups/tasks.html");

/** Os quatro `d` dos cartões `.spark` do mockup, na ordem em que aparecem. */
function pathsDoMockup(): string[] {
  const html = readFileSync(MOCKUP, "utf8");
  return [...html.matchAll(/class="spark[^"]*"[^>]*>\s*<path d="([^"]+)"/gu)].map((m) => m[1]);
}

const tarefas: TarefaItem[] = [
  { id: "t1", titulo: "Revisar proposta", projeto: "Aurora", responsavel: "Marina", prazo: "hoje", prioridade: "alta", status: "emAndamento" },
];

describe("faíscas dos cartões de Tarefas", () => {
  it("usa o traço de cada um dos quatro cartões do mockup", () => {
    const esperados = pathsDoMockup();
    expect(esperados).toHaveLength(4);

    const { container } = render(
      <ToastProvider>
        <TodoPage tarefas={tarefas} />
      </ToastProvider>,
    );

    const desenhados = [...container.querySelectorAll("svg path")].map((p) => p.getAttribute("d"));
    for (const path of esperados) {
      expect(desenhados).toContain(path);
    }
  });
});
