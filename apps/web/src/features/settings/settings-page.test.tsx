/**
 * A tela de preferências tem um menu de ações no topo. "Sair da conta" era um
 * item ligado a `() => undefined`: clicava e não acontecia nada. Este teste
 * prende o fio: o item chama o logout que a tela recebeu.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./settings-page";

/**
 * A tela abre uma seção por vez, como a referência. Teste que olha uma seção
 * específica abre ela primeiro.
 */
async function abrirSecao(nome: string) {
  await userEvent.click(screen.getByRole("button", { name: nome }));
}

describe("SettingsPage", () => {
  it("Sair de todos, na Zona de perigo, chama o logout recebido", async () => {
    const sair = vi.fn();
    render(<SettingsPage aoSair={sair} />);

    await userEvent.click(screen.getByRole("button", { name: "Sair de todos" }));

    expect(sair).toHaveBeenCalledTimes(1);
  });

  it("Salvar entrega o estado da tela para quem chamou", async () => {
    const salvar = vi.fn();
    render(<SettingsPage aoSalvar={salvar} />);

    await userEvent.click(screen.getByRole("button", { name: /Salvar/ }));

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

    await userEvent.click(screen.getByRole("button", { name: /Salvar/ }));

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent("A API não respondeu");
  });

  it("sem logout ligado, clicar em Sair de todos não quebra a tela", async () => {
    render(<SettingsPage />);

    await userEvent.click(screen.getByRole("button", { name: "Sair de todos" }));

    expect(screen.getByText("Configurações")).toBeInTheDocument();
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

  it("erro da atualização aparece, e a versão mais recente só é anunciada depois de verificar", async () => {
    const { rerender } = render(
      <SettingsPage atualizacao={{ erro: "Não foi possível falar com o servidor" }} aoVerificarAtualizacao={vi.fn()} />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Não foi possível falar com o servidor");
    expect(screen.queryByText("Você está usando a versão mais recente.")).not.toBeInTheDocument();

    rerender(<SettingsPage atualizacao={{ verificado: true }} aoVerificarAtualizacao={vi.fn()} />);
    expect(screen.getByText("Você está usando a versão mais recente.")).toBeInTheDocument();
  });

  it("sem os handlers de atualização, o bloco Sobre o app não aparece", () => {
    render(<SettingsPage versao="0.9.0" />);
    // O bloco se identifica pelo subtítulo; "Sobre o app" sozinho é o título.
    expect(screen.queryByText("Versão instalada e atualização")).not.toBeInTheDocument();
  });

  it("Alterar abre o modal de senha e entrega para o handler da tela", async () => {
    const alterarSenha = vi.fn().mockResolvedValue(undefined);
    render(<SettingsPage aoAlterarSenha={alterarSenha} />);

    await abrirSecao("Segurança");
    await userEvent.click(screen.getByRole("button", { name: "Alterar senha" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.type(modal.getByLabelText(/Senha atual/), "senha-velha");
    await userEvent.type(modal.getByLabelText(/Nova senha/), "senha-nova-1");
    await userEvent.type(modal.getByLabelText(/Confirmar nova senha/), "senha-nova-1");
    await userEvent.click(modal.getByRole("button", { name: "Alterar senha" }));

    await waitFor(() => expect(alterarSenha).toHaveBeenCalledTimes(1));
    expect(alterarSenha.mock.calls[0][0]).toEqual({ senhaAtual: "senha-velha", novaSenha: "senha-nova-1" });
  });

  it("sem handler de senha, o botão Alterar fica desligado", async () => {
    render(<SettingsPage />);
    await abrirSecao("Segurança");
    expect(screen.getByRole("button", { name: "Alterar senha" })).toBeDisabled();
  });

  it("Gerenciar abre o 2FA e ativar avisa a tela", async () => {
    const iniciar = vi.fn().mockResolvedValue({ qrCode: "data:image/png;base64,AAA" });
    const ativar = vi.fn().mockResolvedValue(undefined);
    render(<SettingsPage doisFatores={false} aoIniciar2FA={iniciar} aoAtivar2FA={ativar} aoDesativar2FA={vi.fn()} />);
    await abrirSecao("Segurança");

    // Dois "Gerenciar" na tela (2FA e IPs confiáveis): o primeiro é o do 2FA.
    const [gerenciar2FA] = screen.getAllByRole("button", { name: "Gerenciar" });
    await userEvent.click(gerenciar2FA);
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.click(modal.getByRole("button", { name: "Começar" }));
    await userEvent.type(await modal.findByLabelText(/Código de 6 dígitos/), "123456");
    await userEvent.click(modal.getByRole("button", { name: "Ativar" }));

    await waitFor(() => expect(ativar).toHaveBeenCalledWith("123456"));
    expect(iniciar).toHaveBeenCalledTimes(1);
  });

  it("sem os handlers de 2FA, Gerenciar fica desligado", async () => {
    render(<SettingsPage />);
    await abrirSecao("Segurança");
    // O primeiro "Gerenciar" é o do 2FA; o de IPs confiáveis ainda não tem handler (#396).
    const [gerenciar2FA] = screen.getAllByRole("button", { name: "Gerenciar" });
    expect(gerenciar2FA).toBeDisabled();
  });

  it("Encerrar outras abre as sessões e lista o que veio", async () => {
    const carregar = vi.fn().mockResolvedValue([
      { id: "s-1", browser: "Chrome", os: "macOS", current: true, lastUsed: new Date().toISOString() },
      { id: "s-2", browser: "Firefox", os: "Windows", current: false, lastUsed: new Date().toISOString() },
    ]);
    render(<SettingsPage aoCarregarSessoes={carregar} aoEncerrarSessao={vi.fn()} aoEncerrarTodasSessoes={vi.fn()} />);
    await abrirSecao("Segurança");

    await userEvent.click(screen.getByRole("button", { name: "Encerrar outras" }));
    const modal = within(await screen.findByRole("dialog"));

    expect(await modal.findByText(/Chrome · macOS/)).toBeInTheDocument();
    expect(carregar).toHaveBeenCalledTimes(1);
  });

  it("sem os handlers de sessão, Encerrar outras fica desligado", async () => {
    render(<SettingsPage />);
    await abrirSecao("Segurança");
    expect(screen.getByRole("button", { name: "Encerrar outras" })).toBeDisabled();
  });

  it("IPs confiáveis e integrações ficam desligados enquanto não houver backend", async () => {
    render(<SettingsPage />);
    await abrirSecao("Segurança");
    // Ordem da tela: 2FA, depois IPs confiáveis.
    const [, gerenciarIps] = screen.getAllByRole("button", { name: "Gerenciar" });
    expect(gerenciarIps).toBeDisabled();
    expect(gerenciarIps).toHaveAttribute("title", expect.stringContaining("Sem backend ainda"));

    await abrirSecao("Integrações");
    // O canal aberto por padrão é o GitHub. O botão do rodapé tem cara de ativo,
    // como no mockup, mas avisa que não há backend para salvar a conexão.
    const gerenciarCanal = screen.getByRole("button", { name: "Gerenciar" });
    expect(gerenciarCanal).toBeEnabled();
    expect(gerenciarCanal).toHaveAttribute("title", expect.stringContaining("Sem backend ainda"));
  });

  it("com handler, o botão de integração chama quem sabe conectar", async () => {
    const conectar = vi.fn();
    render(<SettingsPage aoGerenciarIntegracao={conectar} />);
    await abrirSecao("Integrações");

    await userEvent.click(screen.getByRole("button", { name: "Gerenciar" }));

    expect(conectar).toHaveBeenCalledTimes(1);
  });

  it("Excluir conta abre o modal e entrega para o handler da tela", async () => {
    const excluir = vi.fn().mockResolvedValue(undefined);
    render(<SettingsPage aoExcluirConta={excluir} />);
    await abrirSecao("Segurança");

    await userEvent.click(screen.getByRole("button", { name: "Excluir" }));
    const modal = within(await screen.findByRole("dialog"));
    await userEvent.type(modal.getByLabelText(/Confirmação/), "EXCLUIR");
    await userEvent.click(modal.getByRole("button", { name: "Excluir conta" }));

    await waitFor(() => expect(excluir).toHaveBeenCalledTimes(1));
  });

  it("sem handler, Excluir fica desligado", async () => {
    render(<SettingsPage />);
    await abrirSecao("Segurança");
    expect(screen.getByRole("button", { name: "Excluir" })).toBeDisabled();
  });
});

/**
 * Formato de data (#73). A linha existia como campo de texto com valor fixo:
 * aceitava digitação e descartava. Agora é escolha, e a lista traz só o que o
 * formatador sabe escrever.
 */
describe("SettingsPage · formato de data", () => {
  it("escolher um formato avisa quem grava a preferência", async () => {
    const mudar = vi.fn();
    render(<SettingsPage formatoDeData="padrao" aoMudarFormatoDeData={mudar} />);

    await userEvent.selectOptions(screen.getByLabelText("Formato de data"), "longo");

    expect(mudar).toHaveBeenCalledWith("longo");
  });

  it("a lista só oferece formato que o formatador escreve", () => {
    render(<SettingsPage />);

    const opcoes = within(screen.getByLabelText("Formato de data")).getAllByRole("option");
    expect(opcoes.map((o) => o.getAttribute("value"))).toEqual(["padrao", "curto", "longo", "iso"]);
  });

  it("Salvar leva o formato escolhido junto das outras preferências", async () => {
    const salvar = vi.fn();
    render(<SettingsPage aoSalvar={salvar} formatoDeData="iso" />);

    await userEvent.click(screen.getByRole("button", { name: /Salvar/ }));

    await waitFor(() => expect(salvar).toHaveBeenCalledTimes(1));
    expect(salvar.mock.calls[0][0]).toMatchObject({ formatoDeData: "iso" });
  });
});
