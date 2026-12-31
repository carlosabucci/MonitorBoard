/**
 * A conta e a segurança nas Preferências: foto, descartar e os modais.
 *
 * A suíte da tela prende o salvar, o sair e a atualização. Ficava de fora tudo
 * que só existe quando a tela recebe os handlers de verdade: trocar e remover a
 * foto, descartar o que foi digitado, e os cinco modais (perfil, senha, 2FA,
 * sessões e exclusão da conta). Sem handler, esses botões ficam desligados e o
 * caminho nunca roda — é o tipo de furo que passa despercebido porque a tela
 * "parece" certa.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { texto } from "@monitorboard/i18n";
import { describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./settings-page";

const renderizar = (props: Parameters<typeof SettingsPage>[0]) => render(<SettingsPage {...props} />);

/** Fecha o modal aberto pelo X e confirma que ele saiu da tela. */
async function fecharModal() {
  const modal = within(await screen.findByRole("dialog"));
  // Alguns modais têm dois "Fechar" (o X do canto e o do rodapé): o X é o primeiro.
  await userEvent.click(modal.getAllByRole("button", { name: "Fechar" })[0]!);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
}

async function abrirSeguranca() {
  await userEvent.click(screen.getByRole("button", { name: texto("preferencias.secao.seguranca") }));
}

describe("SettingsPage › foto do perfil", () => {
  it("escolher um arquivo entrega a imagem como data URL", async () => {
    const trocar = vi.fn();
    renderizar({ aoTrocarFoto: trocar });

    const arquivo = new File(["conteudo"], "foto.png", { type: "image/png" });
    await userEvent.upload(screen.getByLabelText(texto("preferencias.conta.escolherFoto")), arquivo);

    await waitFor(() => expect(trocar).toHaveBeenCalledTimes(1));
    expect(String(trocar.mock.calls[0]![0])).toMatch(/^data:image\/png;base64,/);
  });

  it("com foto salva, o botão de remover entrega null", async () => {
    const trocar = vi.fn();
    renderizar({ aoTrocarFoto: trocar, foto: "data:image/png;base64,AAAA" });

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.conta.removerFoto") }));

    expect(trocar).toHaveBeenCalledWith(null);
  });
});

describe("SettingsPage › descartar", () => {
  it("devolve os campos do perfil ao que veio por prop", async () => {
    renderizar({ nome: "Ana Ribeiro", email: "ana@exemplo.com", cargo: "Designer" });

    const nome = screen.getByLabelText(texto("preferencias.conta.nome"));
    await userEvent.clear(nome);
    await userEvent.type(nome, "Outro nome");
    expect(nome).toHaveValue("Outro nome");

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.descartar") }));

    expect(screen.getByLabelText(texto("preferencias.conta.nome"))).toHaveValue("Ana Ribeiro");
  });
});

describe("SettingsPage › modais da conta e da segurança", () => {
  it("Editar abre o perfil, quando a tela sabe salvar o perfil", async () => {
    renderizar({ aoSalvarPerfil: vi.fn() });

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.conta.editar") }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await fecharModal();
  });

  it("Gerenciar abre a verificação em duas etapas", async () => {
    renderizar({
      aoIniciar2FA: vi.fn().mockResolvedValue({ qrCode: "data:image/png;base64,AAAA" }),
      aoAtivar2FA: vi.fn(),
      aoDesativar2FA: vi.fn(),
    });
    await abrirSeguranca();

    // O primeiro "Gerenciar" é o do 2FA; o segundo é o dos IPs confiáveis.
    await userEvent.click(screen.getAllByRole("button", { name: texto("preferencias.gerenciar") })[0]!);

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await fecharModal();
  });

  it("Encerrar outras abre a lista de sessões e pede as sessões a quem sabe", async () => {
    const carregar = vi.fn().mockResolvedValue([]);
    renderizar({
      aoCarregarSessoes: carregar,
      aoEncerrarSessao: vi.fn(),
      aoEncerrarTodasSessoes: vi.fn(),
    });
    await abrirSeguranca();

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.seguranca.encerrar") }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await waitFor(() => expect(carregar).toHaveBeenCalled());
    await fecharModal();
  });

  it("Alterar senha e Excluir conta abrem os seus modais", async () => {
    renderizar({ aoAlterarSenha: vi.fn(), aoExcluirConta: vi.fn().mockResolvedValue(undefined) });
    await abrirSeguranca();

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.conta.alterar") }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await fecharModal();

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.conta.excluirAcao") }));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    await fecharModal();
  });

  it("Exportar dados chama quem exporta", async () => {
    const exportar = vi.fn();
    renderizar({ aoExportar: exportar });
    await abrirSeguranca();

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.privacidade.exportarAcao") }));

    expect(exportar).toHaveBeenCalledTimes(1);
  });
});
