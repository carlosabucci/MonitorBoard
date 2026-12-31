import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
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

  it("com quem grava a vaga, o botão Nova vaga abre o formulário", async () => {
    renderTela(<Recrutamento aoCriarVaga={async () => undefined} />);

    await userEvent.click(screen.getByRole("button", { name: /Nova vaga/ }));

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("Título da vaga")).toBeInTheDocument();
  });

  it("sem quem grava a vaga, o botão Nova vaga não aparece", () => {
    renderTela(<Recrutamento />);

    expect(screen.queryByRole("button", { name: /Nova vaga/ })).not.toBeInTheDocument();
  });
});

/**
 * "Convidar recrutador" existia no menu e não fazia nada (#877). O item agora
 * abre o mesmo convite da Equipe — e fica desligado quando não há quem abra,
 * em vez de um item aceso que não leva a lugar nenhum.
 */
describe("Recrutamento · convidar recrutador (#877)", () => {
  const abrirMenu = async () => {
    // O gatilho do ⋯ se chama "Mais opções da página", não o título da tela:
    // quem usa leitor de tela precisa ouvir o que o botão faz.
    await userEvent.click(screen.getByRole("button", { name: "Mais opções da página" }));
    return screen.getByRole("menu");
  };

  it("chama o convite quando há quem abra", async () => {
    const convidar = vi.fn();
    renderTela(<Recrutamento aoConvidarRecrutador={convidar} />);

    const menu = await abrirMenu();
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Convidar recrutador" }));

    expect(convidar).toHaveBeenCalledTimes(1);
  });

  it("sem o convite, o item fica desligado", async () => {
    renderTela(<Recrutamento />);

    const menu = await abrirMenu();
    expect(within(menu).getByRole("menuitem", { name: "Convidar recrutador" })).toBeDisabled();
  });
});

/**
 * A busca do quadro falhando (#169).
 *
 * Antes, quando a API não respondia, a tela inteira virava uma frase solta: sem
 * título, sem pílula, sem ⋯ — a pessoa perdia a referência de onde estava. O
 * cabeçalho agora fica, e o que troca é o conteúdo. Nos estados sem resposta,
 * o resumo e as pílulas saem: "0 candidatos" seria mentira, e "não sei" é
 * outra coisa.
 */
describe("Recrutamento · a busca do quadro falhou (#169)", () => {
  it("com falha, o aviso entra no lugar do quadro e o cabeçalho fica", () => {
    renderTela(<Recrutamento estado="falha" />);

    expect(screen.getByRole("heading", { name: "Contratação" })).toBeInTheDocument();
    expect(screen.getByText("Não foi possível carregar esta tela agora.")).toBeInTheDocument();
    expect(screen.queryByText(/Nenhum candidato|Sem candidato/i)).not.toBeInTheDocument();
  });

  it("Tentar de novo refaz a busca do quadro", async () => {
    const tentar = vi.fn();
    renderTela(<Recrutamento estado="falha" aoTentarDeNovo={tentar} />);

    await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));

    expect(tentar).toHaveBeenCalledTimes(1);
  });

  it("carregando diz que está carregando, em vez de mostrar quadro vazio", () => {
    renderTela(<Recrutamento estado="carregando" />);

    expect(screen.getByText("Carregando…")).toBeInTheDocument();
    expect(screen.queryByText(/Nenhum candidato|Sem candidato/i)).not.toBeInTheDocument();
  });

  it("sem acesso mostra o motivo, sem o quadro", () => {
    renderTela(<Recrutamento estado="sem_acesso" />);

    expect(screen.getByText("Seu cargo não tem acesso ao RH.")).toBeInTheDocument();
    expect(screen.queryByText(/Nenhum candidato|Sem candidato/i)).not.toBeInTheDocument();
  });
});
