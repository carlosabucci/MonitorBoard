/**
 * O cartão de projeto não tinha ação nenhuma (#384). Estes testes prendem a
 * exclusão com confirmação e o caminho de erro.
 *
 * O projeto aparece duas vezes na tela (cartão e linha da tabela "Todos os
 * projetos"), então cada teste pega o primeiro botão de ações do projeto.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { type ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { ProjectsPage, type ProjetoItem } from "./projects-page";

const projetos: ProjetoItem[] = [
  { id: "p1", nome: "Redesign do painel", cliente: "Aurora", progresso: 62, status: "emDia", prazo: "12 jan", equipe: ["MP"] },
  { id: "p2", nome: "App de campo", cliente: "Norte", progresso: 41, status: "pausado", prazo: "—", equipe: ["RN"] },
];

/** As telas usam `useToast`, que precisa do provider do kit. */
const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

describe("ProjectsPage — chegada pelo \"Ver projeto\" (#827)", () => {
  it("realça o cartão do projeto pedido", () => {
    renderTela(<ProjectsPage projetos={projetos} destaque={{ id: "p2", vez: 1 }} />);

    // O cartão do p2 fica marcado; o do p1 não.
    const cartao = document.querySelector('[data-em-destaque="true"]');
    expect(cartao).not.toBeNull();
    expect(within(cartao as HTMLElement).getByText("App de campo")).toBeInTheDocument();
  });

  it("clicar de novo no mesmo projeto realça outra vez", async () => {
    // O id sozinho não muda, então o efeito não rodaria: é o contador do
    // pedido (`vez`) que faz o mesmo projeto voltar a ser realçado.
    // Duração curta com timers reais: com timers falsos o `setRealcado(null)`
    // disparava fora do `act` e o React avisava "not configured to support
    // act(...)" a cada execução.
    const { rerender } = renderTela(
      <ProjectsPage projetos={projetos} destaque={{ id: "p2", vez: 1 }} duracaoDoDestaqueMs={80} />,
    );
    expect(document.querySelector('[data-em-destaque="true"]')).not.toBeNull();

    await waitFor(() => expect(document.querySelector('[data-em-destaque="true"]')).toBeNull());

    rerender(
      <ToastProvider>
        <ProjectsPage projetos={projetos} destaque={{ id: "p2", vez: 2 }} duracaoDoDestaqueMs={80} />
      </ToastProvider>,
    );
    expect(document.querySelector('[data-em-destaque="true"]')).not.toBeNull();
  });

  it("sem destaque, nenhum cartão fica marcado", () => {
    renderTela(<ProjectsPage projetos={projetos} />);
    expect(document.querySelector('[data-em-destaque="true"]')).toBeNull();
  });
});

describe("ProjectsPage — excluir", () => {
  it("excluir passa pela confirmação e chama a ação com o projeto certo", async () => {
    const excluir = vi.fn().mockResolvedValue(undefined);
    renderTela(<ProjectsPage projetos={projetos} aoExcluir={excluir} />);

    await userEvent.click(screen.getAllByRole("button", { name: "Ações do projeto Redesign do painel" })[0]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Excluir projeto" }));
    expect(excluir).not.toHaveBeenCalled();

    const modal = within(await screen.findByRole("dialog"));
    expect(modal.getByText(/Redesign do painel/)).toBeInTheDocument();
    await userEvent.click(modal.getByRole("button", { name: "Excluir" }));

    await waitFor(() => expect(excluir).toHaveBeenCalledTimes(1));
    expect(excluir.mock.calls[0][0].id).toBe("p1");
  });

  it("cancelar não exclui", async () => {
    const excluir = vi.fn();
    renderTela(<ProjectsPage projetos={projetos} aoExcluir={excluir} />);

    await userEvent.click(screen.getAllByRole("button", { name: "Ações do projeto App de campo" })[0]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Excluir projeto" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.click(modal.getByRole("button", { name: "Cancelar" }));

    expect(excluir).not.toHaveBeenCalled();
  });

  it("erro ao excluir aparece e o modal continua aberto", async () => {
    const excluir = vi.fn().mockRejectedValue(new Error("Projeto tem tarefas abertas"));
    renderTela(<ProjectsPage projetos={projetos} aoExcluir={excluir} />);

    await userEvent.click(screen.getAllByRole("button", { name: "Ações do projeto Redesign do painel" })[0]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Excluir projeto" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.click(modal.getByRole("button", { name: "Excluir" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Projeto tem tarefas abertas");
  });

  it("sem handler, o cartão não oferece excluir", () => {
    renderTela(<ProjectsPage projetos={projetos} />);
    expect(screen.queryByRole("button", { name: /Ações do projeto/ })).not.toBeInTheDocument();
  });
});

describe("ProjectsPage — vazio", () => {
  it("sem nenhum projeto, o vazio pede para criar o primeiro e a ação existe", async () => {
    const criar = vi.fn();
    renderTela(<ProjectsPage projetos={[]} aoCriar={criar} />);

    expect(screen.getAllByText("Nenhum projeto ainda.").length).toBeGreaterThan(0);
    expect(screen.getByText(/Crie o primeiro projeto/)).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Novo projeto" })[0]);
    expect(criar).toHaveBeenCalled();
  });

  it("filtro sem resultado oferece voltar para Todos em vez de criar", async () => {
    renderTela(<ProjectsPage projetos={projetos} aoCriar={() => undefined} />);

    // O filtro virou menu, como no mockup: abre e escolhe o item.
    // O primeiro "Status" da página é o gatilho do filtro; o outro é o
    // cabeçalho ordenável da tabela.
    await userEvent.click(screen.getAllByRole("button", { name: "Status" })[0]);
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Concluídos" }));
    // Um vazio por resultado: o cartão com o EmptyState. A tabela de baixo sai,
    // senão a tela repete o mesmo "nenhum projeto" duas vezes.
    expect(screen.getAllByText("Nenhum projeto neste filtro.")).toHaveLength(1);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    await userEvent.click(screen.getAllByRole("button", { name: "Ver todos" })[0]);
    expect(screen.getAllByText("Redesign do painel").length).toBeGreaterThan(0);
  });
});

/**
 * Estado de erro da tela (#169).
 *
 * A regra: o cabeçalho fica (título, pílulas, "Novo projeto") e o aviso entra no
 * lugar do conteúdo. Antes a tela inteira era trocada pelo aviso, e quem perdia
 * a busca perdia também a referência de onde estava.
 */
describe("ProjectsPage — falha sem dado", () => {
  it("mantém o cabeçalho e põe o aviso no lugar do conteúdo", () => {
    renderTela(<ProjectsPage projetos={[]} falha aoTentarDeNovo={() => undefined} />);

    expect(screen.getByRole("heading", { name: texto("projetos.titulo") })).toBeInTheDocument();
    expect(screen.getByText(texto("comum.telaIndisponivel"))).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("comum.tentarDeNovo") })).toBeInTheDocument();
  });

  it("com projeto em cache, a lista continua na tela e o aviso não aparece", () => {
    renderTela(<ProjectsPage projetos={projetos} falha aoTentarDeNovo={() => undefined} />);

    // O projeto aparece no cartão e na linha da tabela: qualquer um dos dois serve.
    expect(screen.getAllByText("Redesign do painel").length).toBeGreaterThan(0);
    expect(screen.queryByText(texto("comum.telaIndisponivel"))).not.toBeInTheDocument();
  });
});
