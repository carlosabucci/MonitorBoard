/**
 * "Marcar todas como lidas" existia e o App não passava o callback (#384,
 * auditoria final): a lista ficava marcada só na tela e voltava ao recarregar.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { texto } from "@monitorboard/i18n";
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
  it("o ícone que a API nomeia vira desenho, não texto", () => {
    const { container } = render(
      <NotificationsPage
        notificacoes={[
          { id: "n3", tipo: "tarefa", titulo: "Com glifo", corpo: "x", quando: "agora", grupo: "Hoje", icone: "task" },
          { id: "n4", tipo: "sistema", titulo: "Nome estranho", corpo: "y", quando: "ontem", grupo: "Ontem", icone: "nome-que-nao-existe" },
        ]}
      />,
    );

    // Um svg por notificação, e o nome do ícone não aparece como texto na tela.
    expect(container.querySelectorAll("svg").length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText("task")).not.toBeInTheDocument();
    expect(screen.queryByText("nome-que-nao-existe")).not.toBeInTheDocument();
  });
});

/** Estado de erro (#169): cabeçalho de pé, aviso no lugar do conteúdo. */
describe("NotificationsPage — falha sem dado", () => {
  it("mantém o cabeçalho e põe o aviso no lugar da lista", () => {
    render(<NotificationsPage notificacoes={[]} falha aoTentarDeNovo={() => undefined} />);

    expect(screen.getByRole("heading", { name: texto("notificacoes.titulo") })).toBeInTheDocument();
    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("comum.tentarDeNovo") })).toBeInTheDocument();
  });

  /**
   * O estado de "lida" nascia vazio e só olhava o que a tela marcou, então a
   * notificação que já chegava lida da API aparecia como não lida — no filtro
   * e no contador (#auditoria).
   */
  it("notificação que já vem lida da API não conta como não lida", async () => {
    render(
      <NotificationsPage
        notificacoes={[
          { id: "l1", tipo: "tarefa", titulo: "Lida no servidor", corpo: "x", quando: "agora", grupo: "Hoje", lida: true },
          { id: "l2", tipo: "tarefa", titulo: "Ainda não lida", corpo: "y", quando: "agora", grupo: "Hoje", lida: false },
        ]}
      />,
    );

    await userEvent.click(screen.getByRole("tab", { name: texto("notificacoes.filtro.naoLidas") }));

    expect(screen.queryByText("Lida no servidor")).not.toBeInTheDocument();
    expect(screen.getByText("Ainda não lida")).toBeInTheDocument();
  });

  /**
   * O resumo mostrava "Esta semana" com um número inventado (o tamanho da
   * lista mais onze). A linha fica, como no mockup, mas com o rótulo honesto
   * e o total que a tela realmente tem.
   */
  it("o resumo mostra o total da lista, não um número inventado", () => {
    render(<NotificationsPage notificacoes={notificacoes} />);

    const linha = screen.getByText(texto("notificacoes.resumo.periodo")).parentElement;

    expect(linha).toHaveTextContent(String(notificacoes.length));
    expect(linha).not.toHaveTextContent(String(notificacoes.length + 11));
  });
});
