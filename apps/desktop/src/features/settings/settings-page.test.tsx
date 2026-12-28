/**
 * A tela de preferências tem um menu de ações no topo. "Sair da conta" era um
 * item ligado a `() => undefined`: clicava e não acontecia nada. Este teste
 * prende o fio: o item chama o logout que a tela recebeu.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./settings-page";

describe("SettingsPage", () => {
  it("o item Sair da conta chama o logout recebido", async () => {
    const sair = vi.fn();
    render(<SettingsPage aoSair={sair} />);

    await userEvent.click(screen.getByRole("button", { name: "Ações das preferências" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sair da conta" }));

    expect(sair).toHaveBeenCalledTimes(1);
  });

  it("Salvar entrega o estado da tela para quem chamou", async () => {
    const salvar = vi.fn();
    render(<SettingsPage aoSalvar={salvar} />);

    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    expect(salvar.mock.calls[0][0]).toMatchObject({
      tema: "claro",
      densidade: "confortavel",
      idioma: "pt",
      notificacoes: { push: true, email: true, tarefas: true },
    });
    expect(await screen.findByRole("button", { name: "Salvo" })).toBeInTheDocument();
  });

  it("falha ao salvar aparece na tela, em vez de sumir", async () => {
    const salvar = vi.fn().mockRejectedValue(new Error("A API não respondeu"));
    render(<SettingsPage aoSalvar={salvar} />);

    await userEvent.click(screen.getByRole("button", { name: "Salvar" }));

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("A API não respondeu");
  });

  it("sem logout ligado, clicar em Sair não quebra a tela", async () => {
    render(<SettingsPage />);

    await userEvent.click(screen.getByRole("button", { name: "Ações das preferências" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Sair da conta" }));

    expect(screen.getByText("Preferências")).toBeInTheDocument();
  });

  it("trocar a foto entrega a imagem lida para quem chamou", async () => {
    const trocar = vi.fn();
    render(<SettingsPage aoTrocarFoto={trocar} />);

    const arquivo = new File(["conteudo"], "eu.png", { type: "image/png" });
    await userEvent.upload(screen.getByLabelText("Escolher foto do perfil"), arquivo);

    await waitFor(() => expect(trocar).toHaveBeenCalledTimes(1));
    expect(String(trocar.mock.calls[0][0])).toMatch(/^data:image\/png/);
  });

  it("remover a foto manda null, e o botão só existe quando há foto", async () => {
    const trocar = vi.fn();
    render(<SettingsPage foto="data:image/png;base64,AAA" aoTrocarFoto={trocar} />);

    await userEvent.click(screen.getByRole("button", { name: "Remover foto" }));

    expect(trocar).toHaveBeenCalledWith(null);
    expect(screen.queryByRole("button", { name: "Adicionar foto" })).not.toBeInTheDocument();
  });

  it("sem a troca de foto ligada, a tela não oferece o botão", () => {
    render(<SettingsPage />);
    expect(screen.queryByRole("button", { name: "Adicionar foto" })).not.toBeInTheDocument();
  });

  it("Verificar atualizações chama o verificador e mostra o estado", async () => {
    const verificar = vi.fn();
    render(<SettingsPage versao="0.9.0" aoVerificarAtualizacao={verificar} />);

    expect(screen.getByText("Versão 0.9.0")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Verificar atualizações" }));
    expect(verificar).toHaveBeenCalledTimes(1);
  });

  it("com atualização disponível, o botão vira Instalar e chama o instalador", async () => {
    const instalar = vi.fn();
    const verificar = vi.fn();
    render(
      <SettingsPage
        versao="0.9.0"
        atualizacao={{ disponivel: true, novaVersao: "1.0.0" }}
        aoVerificarAtualizacao={verificar}
        aoInstalarAtualizacao={instalar}
      />,
    );

    await userEvent.click(screen.getByRole("button", { name: "Instalar 1.0.0" }));

    expect(instalar).toHaveBeenCalledTimes(1);
    expect(verificar).not.toHaveBeenCalled();
  });

  it("erro da atualização aparece, e a versão mais recente só é anunciada depois de verificar", () => {
    const { rerender } = render(
      <SettingsPage atualizacao={{ erro: "Não foi possível falar com o servidor" }} aoVerificarAtualizacao={vi.fn()} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível falar com o servidor");
    expect(screen.queryByText("Você está usando a versão mais recente.")).not.toBeInTheDocument();

    rerender(<SettingsPage atualizacao={{ verificado: true }} aoVerificarAtualizacao={vi.fn()} />);
    expect(screen.getByText("Você está usando a versão mais recente.")).toBeInTheDocument();
  });

  it("sem os handlers de atualização, o cartão Sobre o app não aparece", () => {
    render(<SettingsPage versao="0.9.0" />);
    expect(screen.queryByText("Sobre o app")).not.toBeInTheDocument();
  });
});
