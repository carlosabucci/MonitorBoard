/**
 * "Marcar todas como lidas" existia e o App não passava o callback (#384,
 * auditoria final): a lista ficava marcada só na tela e voltava ao recarregar.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NotificationsPage, type Notificacao } from "./notifications-page";

const notificacoes: Notificacao[] = [
  { id: "n1", tipo: "tarefa", titulo: "Tarefa atribuída", corpo: "Revisar proposta", quando: "agora", grupo: "Hoje", lida: false },
  { id: "n2", tipo: "sistema", titulo: "Backup concluído", corpo: "Sem erros", quando: "ontem", grupo: "Ontem", lida: false },
];

describe("NotificationsPage", () => {
  it("marcar todas avisa quem persiste", async () => {
    const marcarTodas = vi.fn();
    render(<NotificationsPage notificacoes={notificacoes} aoMarcarTodas={marcarTodas} />);

    await userEvent.click(screen.getByRole("button", { name: /Marcar todas/ }));

    expect(marcarTodas).toHaveBeenCalledTimes(1);
  });

  it("sem handler, a tela continua marcando localmente", async () => {
    render(<NotificationsPage notificacoes={notificacoes} />);

    await userEvent.click(screen.getByRole("button", { name: /Marcar todas/ }));

    expect(screen.getByText("Tarefa atribuída")).toBeInTheDocument();
  });
});
