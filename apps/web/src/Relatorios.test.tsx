import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Relatorios } from "./Relatorios";
import { montarRelatorios } from "./relatorios-dados";

/**
 * O estado de falha de Relatórios (#169).
 *
 * Era a única tela com dado que não sabia falhar: sem tarefa, sem equipe e sem
 * projeto ela desenhava o relatório vazio — zeros, "—" e tabela em branco — como
 * se a conta do mês fosse essa. O que os testes prendem: com a busca quebrada o
 * aviso entra no lugar do conteúdo, o cabeçalho continua de pé (é ele que diz
 * onde a pessoa está) e "Tentar de novo" refaz a busca.
 */
const dadosVazios = () => montarRelatorios([], [], []);

const renderTela = (falha: boolean, aoTentarDeNovo = () => undefined) =>
  render(
    <ToastProvider>
      <Relatorios {...dadosVazios()} falha={falha} aoTentarDeNovo={aoTentarDeNovo} />
    </ToastProvider>,
  );

describe("Relatorios · falha da busca (#169)", () => {
  it("a falha entra no lugar do conteúdo e o cabeçalho fica", () => {
    renderTela(true);

    expect(screen.getByRole("heading", { name: "Relatórios" })).toBeTruthy();
    expect(screen.getByText("Não foi possível carregar esta tela agora.")).toBeTruthy();
    // O que a falha tira: os cartões de número do relatório.
    expect(screen.queryByText("Concluídas no mês")).toBeNull();
  });

  it("Tentar de novo refaz a busca da tela", async () => {
    const tentar = vi.fn();
    renderTela(true, tentar);

    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));

    expect(tentar).toHaveBeenCalledTimes(1);
  });

  it("sem falha, o relatório aparece e o aviso não", () => {
    renderTela(false);

    expect(screen.getByText("Concluídas no mês")).toBeTruthy();
    expect(screen.queryByText("Não foi possível carregar esta tela agora.")).toBeNull();
  });
});
