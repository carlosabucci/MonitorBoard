/**
 * O "Abrir" do menu da Gestão cai na página da pessoa (#877).
 *
 * A tela de Equipe é dona de qual pessoa está aberta; o que o teste prende é
 * que ela aceita abrir já numa pessoa quando chega com `pessoaInicialId` — sem
 * isso o item do menu só trocava de tela e mostrava a lista.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { describe, expect, it, vi } from "vitest";
import { TeamPage, type MembroEquipe } from "./team-page";

const membros: MembroEquipe[] = [
  {
    id: "u-001",
    nome: "Ana Ribeiro",
    iniciais: "AR",
    cargo: "Product Designer",
    departamento: "Design",
    papel: "admin",
    email: "ana@exemplo.com",
    ultimoAcesso: "hoje",
    situacao: "ativo",
  },
  {
    id: "u-002",
    nome: "Bruno Salles",
    iniciais: "BS",
    cargo: "Engenheiro",
    departamento: "Engenharia",
    papel: "membro",
    email: "bruno@exemplo.com",
    ultimoAcesso: "ontem",
    situacao: "ativo",
  },
];

const renderTela = (ui: React.ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe("TeamPage", () => {
  it("abre direto na pessoa quando chega com pessoaInicialId", async () => {
    // A página da pessoa busca as notas de RH; sem API o bloco mostra o erro,
    // que não interessa aqui — o alvo é o cabeçalho com o nome.
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("sem api")));

    renderTela(<TeamPage membros={membros} pessoaInicialId="u-002" />);

    expect(await screen.findByRole("heading", { name: "Bruno Salles" })).toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("sem pessoaInicialId, mostra a lista", () => {
    renderTela(<TeamPage membros={membros} />);
    expect(screen.queryByRole("heading", { name: "Bruno Salles" })).not.toBeInTheDocument();
    expect(screen.getAllByText("Ana Ribeiro").length).toBeGreaterThan(0);
  });
});
