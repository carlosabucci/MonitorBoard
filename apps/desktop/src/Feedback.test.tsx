/**
 * O mockup tem seis relatos, coluna de votos e o cartão "Mais votados"; a API
 * não manda votos. A saída é a mesma das outras telas: desenho cheio só no modo
 * de demonstração, com o rótulo na faixa, e produção sem relato de exemplo.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Feedback, type Relato } from "./Feedback";

/** A tela usa `useToast`: monta com o provider, como o shell. */
const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

afterEach(() => {
  vi.unstubAllEnvs();
});

const semVotos: Relato[] = [
  { id: "r1", titulo: "Relato de verdade", tipo: "bug", estado: "aberto", prioridade: "alta", autor: "Ana", quando: "hoje" },
];

describe("Feedback", () => {
  it("sem API e sem demonstração, a lista nasce vazia", () => {
    vi.stubEnv("VITE_MOCKS", "0");
    renderTela(<Feedback />);

    expect(screen.queryByText(/dados de demonstração/)).not.toBeInTheDocument();
    expect(screen.queryByText("Mais votados")).not.toBeInTheDocument();
    expect(screen.getByText("Nenhum relato nesse tipo")).toBeInTheDocument();
  });

  it("com demonstração, mostra os relatos da referência e o rótulo", () => {
    vi.stubEnv("VITE_MOCKS", "1");
    renderTela(<Feedback />);

    expect(screen.getByText(/dados de demonstração/)).toBeInTheDocument();
    // Aparece na tabela e no cartão dos mais votados.
    expect(screen.getAllByText("Filtro de tarefas por pessoa").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Mais votados")).toBeInTheDocument();
    // Os votos da referência somam 48, como o cartão.
    expect(screen.getByText("48")).toBeInTheDocument();
  });

  it("dado de verdade vence a demonstração e sem votos não há cartão", () => {
    vi.stubEnv("VITE_MOCKS", "1");
    renderTela(<Feedback relatos={semVotos} />);

    expect(screen.getByText("Relato de verdade")).toBeInTheDocument();
    expect(screen.queryByText(/dados de demonstração/)).not.toBeInTheDocument();
    expect(screen.queryByText("Mais votados")).not.toBeInTheDocument();
    expect(screen.queryByText("Filtro de tarefas por pessoa")).not.toBeInTheDocument();
  });
});
