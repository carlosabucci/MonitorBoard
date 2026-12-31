import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Relatorios } from "./Relatorios";
import { montarRelatorios } from "./relatorios-dados";
import type { Project, Task, TeamMember } from "./api";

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

/**
 * O relatório com dado de verdade. Os testes acima usam a lista vazia, o que
 * deixa de fora justamente o que a tela faz com os números: as colunas das
 * tabelas, o gráfico das doze semanas, a comparação com a semana anterior e o
 * selo de situação de cada projeto.
 */
const HOJE = new Date("2026-12-20T12:00:00-03:00");

const equipe: TeamMember[] = [
  { id: "u1", name: "Ana Ribeiro", initials: "AR", role: "Design", roleBg: "", roleColor: "", dept: "Produto", status: "online", avatarGradient: "" },
  { id: "u2", name: "Bruno Salles", initials: "BS", role: "Dev", roleBg: "", roleColor: "", dept: "Engenharia", status: "away", avatarGradient: "" },
];

const tarefas: Task[] = [
  { id: "t1", title: "Fechar relatório", tag: "", tagClass: "", date: "", assigneeInitials: "AR", assigneeColor: "", done: true, assigneeId: "u1", completedAt: "2026-12-10T12:00:00Z" },
  { id: "t2", title: "Revisar contrato", tag: "", tagClass: "", date: "", assigneeInitials: "BS", assigneeColor: "", done: true, assigneeId: "u2", completedAt: "2026-12-12T12:00:00Z" },
  { id: "t3", title: "Sem responsável", tag: "", tagClass: "", date: "", assigneeInitials: "", assigneeColor: "", done: true, completedAt: "2026-12-13T12:00:00Z" },
  { id: "t4", title: "Ainda em aberto", tag: "", tagClass: "", date: "", assigneeInitials: "BS", assigneeColor: "", done: false, assigneeId: "u2" },
];

const projetos: Project[] = [
  { id: "p1", name: "Redesign do app", color: "", progress: 60, team: [], deadline: "2027-01-10", status: "No prazo", statusBg: "", statusColor: "" },
  { id: "p2", name: "Migração do banco", color: "", progress: 30, team: [], deadline: "2026-12-01", status: "Em risco", statusBg: "", statusColor: "" },
];

function telaComDado(aoAbrirQuadro?: () => void) {
  return render(
    <ToastProvider>
      <Relatorios {...montarRelatorios(tarefas, equipe, projetos, HOJE)} onAbrirQuadro={aoAbrirQuadro} />
    </ToastProvider>,
  );
}

describe("Relatórios com dado", () => {
  it("conta as concluídas do mês e mostra os projetos na tabela", () => {
    telaComDado();

    expect(screen.getByText("Concluídas no mês")).toBeTruthy();
    // Três tarefas concluídas em dezembro: as duas com dono e a sem responsável.
    expect(screen.getAllByText("3").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("Redesign do app")).toBeTruthy();
    expect(screen.getByText("Migração do banco")).toBeTruthy();
    expect(screen.getByText("No prazo")).toBeTruthy();
    expect(screen.getByText("Em risco")).toBeTruthy();
  });

  it("o recorte por área usa o departamento de quem concluiu", () => {
    telaComDado();

    expect(screen.getByText("Produto")).toBeTruthy();
    expect(screen.getByText("Engenharia")).toBeTruthy();
    // Tarefa concluída sem dono não vira área inventada.
    expect(screen.getByText("Sem área")).toBeTruthy();
  });

  it("comparar liga e desliga a série da semana anterior", async () => {
    telaComDado();

    expect(screen.getByText("Semana anterior")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Comparar" }));
    expect(screen.queryByText("Semana anterior")).toBeNull();
  });

  it("abrir quadro avisa a tela", async () => {
    const abrir = vi.fn();
    telaComDado(abrir);

    await userEvent.click(screen.getByRole("button", { name: /Abrir quadro/ }));
    expect(abrir).toHaveBeenCalledTimes(1);
  });

  it("exportar CSV não derruba a tela", async () => {
    telaComDado();

    await userEvent.click(screen.getByRole("button", { name: /Ações dos relatórios/ }));
    await userEvent.click(await screen.findByRole("menuitem", { name: "Exportar CSV" }));

    expect(screen.getByText("Redesign do app")).toBeTruthy();
  });
});
