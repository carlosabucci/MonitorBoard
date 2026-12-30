/**
 * A tela nova de Pulse é o ciclo de eNPS, e não existe endpoint de pesquisa:
 * os números são os da referência. Ela tem de dizer isso na tela, e a navegação
 * tem de montá-la sem desligar o rótulo.
 */
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pulse } from "./PulseEnps";

describe("Pulse (eNPS)", () => {
  it("diz que o ciclo é de demonstração quando ninguém passa nada", () => {
    render(
      <ToastProvider>
        <Pulse />
      </ToastProvider>,
    );

    expect(screen.getByText(/dados de demonstração/)).toBeInTheDocument();
  });

  it("é montada pelo App sem desligar o rótulo", () => {
    const app = readFileSync(resolve(__dirname, "App.tsx"), "utf8");

    // O rótulo some quando alguém passa `demonstracao={false}`; a navegação
    // monta a tela sem props, que é o que mantém o aviso na tela.
    expect(app).toContain("<Pulse />");
    expect(app).not.toMatch(/<Pulse\s+demonstracao/);
  });
});
