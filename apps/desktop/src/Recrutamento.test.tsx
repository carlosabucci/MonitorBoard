import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Recrutamento } from "./Recrutamento";

/** A tela usa `useToast`: monta com o provider, como o shell. */
const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

/**
 * Contratação não tem backend (é a #419). O conteúdo da referência só pode
 * aparecer no modo de demonstração do dev server: produção abre vazia, sem
 * candidato inventado e sem dizer que é demonstração.
 */
describe("Recrutamento", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("sem API e sem modo de demonstração, a tela nasce vazia", () => {
    renderTela(<Recrutamento />);

    expect(screen.queryByText(/dados de demonstração/)).not.toBeInTheDocument();
    expect(screen.queryByText("Backend júnior (Rust)")).not.toBeInTheDocument();
    expect(screen.queryByText("Frontend pleno")).not.toBeInTheDocument();
    // As quatro colunas continuam lá, cada uma dizendo que está vazia.
    expect(screen.getAllByText(/Nenhum candidato|Sem candidato/i).length).toBeGreaterThan(0);
  });

  it("com VITE_MOCKS, mostra o conteúdo da referência e o rótulo", () => {
    vi.stubEnv("VITE_MOCKS", "1");
    renderTela(<Recrutamento />);

    expect(screen.getByText(/dados de demonstração/)).toBeInTheDocument();
    // A mesma vaga aparece em duas etapas no conteúdo da referência.
    expect(screen.getAllByText("Backend júnior (Rust)").length).toBeGreaterThan(0);
  });

  it("com candidatos da API, mostra os candidatos e nada de demonstração", () => {
    renderTela(
      <Recrutamento
        candidatos={[
          {
            id: "1",
            vaga: "Vaga real",
            etapa: "triagem",
            meta: "3 candidatos",
            tags: ["Rust"],
            donoNome: "Ana Ribeiro",
            donoIniciais: "AR",
            status: "Triagem",
          },
        ]}
        vagasAbertas={1}
        tempoFechamentoDias={null}
      />,
    );

    expect(screen.getByText("Vaga real")).toBeInTheDocument();
    expect(screen.queryByText(/dados de demonstração/)).not.toBeInTheDocument();
  });
});
