import type { ReactElement } from "react";
import { ToastProvider } from "@monitorboard/ui-kit";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Gestao } from "./Gestao";
import type { MembroEquipe } from "./features/team/team-page";

/**
 * Os itens "Acesso" e "Remover" do menu da Gestão (#877).
 *
 * Eles existiam e não faziam nada. O que os testes prendem: cada um abre o que
 * promete (escolher papel, confirmar a remoção), o diálogo só existe quando há
 * quem grave — o mesmo recorte de permissão que o `App` faz com
 * `manage:roles`/`offboard:member` — e a remoção não acontece sem confirmação,
 * porque é destrutiva.
 */
const membros: MembroEquipe[] = [
  {
    id: "u-001",
    nome: "Ana Ribeiro",
    iniciais: "AR",
    cargo: "Product Designer",
    departamento: "Design",
    papel: "membro",
    email: "ana@exemplo.com",
    ultimoAcesso: "há 2 horas",
    situacao: "ativo",
  },
];

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

const abrirMenuDaPessoa = async () => {
  await userEvent.click(screen.getByRole("button", { name: /Ações dos convites · Ana Ribeiro/ }));
  return screen.getByRole("menu");
};

describe("Gestao · menu da pessoa (#877)", () => {
  it("Acesso abre o diálogo com o papel atual e grava o escolhido", async () => {
    const mudar = vi.fn();
    renderTela(<Gestao membros={membros} aoMudarAcesso={mudar} />);

    const menu = await abrirMenuDaPessoa();
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Alterar acesso" }));

    const dialogo = screen.getByRole("dialog");
    expect(within(dialogo).getByText("Acesso de Ana Ribeiro")).toBeInTheDocument();

    const escolha = within(dialogo).getByRole("combobox");
    // O diálogo abre no papel que a pessoa tem hoje, não num padrão qualquer.
    expect(escolha).toHaveValue("membro");

    await userEvent.selectOptions(escolha, "admin");
    await userEvent.click(within(dialogo).getByRole("button", { name: "Salvar" }));

    expect(mudar).toHaveBeenCalledWith(expect.objectContaining({ id: "u-001" }), "admin");
  });

  it("Remover pede confirmação e só remove depois dela", async () => {
    const remover = vi.fn();
    renderTela(<Gestao membros={membros} aoRemoverPessoa={remover} />);

    const menu = await abrirMenuDaPessoa();
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Remover da empresa" }));

    const dialogo = screen.getByRole("dialog");
    // O diálogo diz quem sai e o que se perde, antes de qualquer coisa acontecer.
    expect(within(dialogo).getByText(/Ana Ribeiro perde o acesso/)).toBeInTheDocument();
    expect(remover).not.toHaveBeenCalled();

    await userEvent.click(within(dialogo).getByRole("button", { name: "Remover" }));
    expect(remover).toHaveBeenCalledWith(expect.objectContaining({ id: "u-001" }));
  });

  it("cancelar a remoção não remove ninguém", async () => {
    const remover = vi.fn();
    renderTela(<Gestao membros={membros} aoRemoverPessoa={remover} />);

    const menu = await abrirMenuDaPessoa();
    await userEvent.click(within(menu).getByRole("menuitem", { name: "Remover da empresa" }));
    const dialogo = screen.getByRole("dialog");
    // O modal tem o "Cancelar" das ações e o X do cabeçalho: fica o das ações.
    await userEvent.click(within(dialogo).getAllByRole("button", { name: "Cancelar" })[0]);

    expect(remover).not.toHaveBeenCalled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  /**
   * O recorte de permissão: quem não pode, não vê item aceso. O `App` só passa
   * o handler quando `hasPermission` deixa (`manage:roles`, `offboard:member`),
   * então "sem handler" é o mesmo que "sem permissão" nesta tela.
   */
  it("sem permissão, os itens ficam desligados e não abrem diálogo", async () => {
    renderTela(<Gestao membros={membros} />);

    const menu = await abrirMenuDaPessoa();
    expect(within(menu).getByRole("menuitem", { name: "Alterar acesso" })).toBeDisabled();
    expect(within(menu).getByRole("menuitem", { name: "Remover da empresa" })).toBeDisabled();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("cada permissão abre só o seu item: com Acesso, Remover continua desligado", async () => {
    renderTela(<Gestao membros={membros} aoMudarAcesso={vi.fn()} />);

    const menu = await abrirMenuDaPessoa();
    expect(within(menu).getByRole("menuitem", { name: "Alterar acesso" })).not.toBeDisabled();
    expect(within(menu).getByRole("menuitem", { name: "Remover da empresa" })).toBeDisabled();
  });
});
