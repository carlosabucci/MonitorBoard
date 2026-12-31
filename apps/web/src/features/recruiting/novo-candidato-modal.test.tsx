import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NovoCandidatoModal } from "./novo-candidato-modal";

/**
 * O formulário de candidato (#963).
 *
 * O que importa aqui não é o desenho, é a regra de gravação: nada vai para a API
 * sem nome e e-mail, o modal só fecha quando a gravação dá certo, e o
 * consentimento vai como está na caixa — ele é o que autoriza guardar o
 * currículo por dois anos.
 */
function montar(aoSalvar: (dados: unknown) => Promise<void> = async () => undefined) {
  const onFechar = vi.fn();
  render(<NovoCandidatoModal aberto onFechar={onFechar} aoSalvar={aoSalvar} />);
  return { onFechar };
}

describe("Novo candidato", () => {
  it("sem nome e e-mail, não chama a API e avisa", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async () => undefined);
    montar(aoSalvar);

    await usuario.click(screen.getByRole("button", { name: "Cadastrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Nome e e-mail são obrigatórios.");
    expect(aoSalvar).not.toHaveBeenCalled();
  });

  it("com nome e e-mail, manda o candidato e fecha", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async () => undefined);
    const { onFechar } = montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Nome"), "  Ana Ribeiro  ");
    await usuario.type(screen.getByLabelText("E-mail"), " ana@exemplo.com ");
    await usuario.selectOptions(screen.getByLabelText("De onde veio"), "linkedin");
    await usuario.click(screen.getByLabelText(/autorizou guardar o currículo/));
    await usuario.click(screen.getByRole("button", { name: "Cadastrar" }));

    await waitFor(() => expect(aoSalvar).toHaveBeenCalledTimes(1));
    // Os espaços das pontas não vão para a API: nome e e-mail são gravados como
    // a pessoa escreveu, sem sobra de digitação.
    expect(aoSalvar).toHaveBeenCalledWith({
      name: "Ana Ribeiro",
      email: "ana@exemplo.com",
      source: "linkedin",
      consent: true,
    });
    expect(onFechar).toHaveBeenCalledTimes(1);
  });

  it("a origem padrão é o site", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async () => undefined);
    montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Nome"), "Bruno");
    await usuario.type(screen.getByLabelText("E-mail"), "bruno@exemplo.com");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar" }));

    await waitFor(() => expect(aoSalvar).toHaveBeenCalledTimes(1));
    expect(aoSalvar).toHaveBeenCalledWith(expect.objectContaining({ source: "site", consent: false }));
  });

  it("se a gravação falhar, o modal fica aberto e avisa", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async () => {
      throw new Error("500");
    });
    const { onFechar } = montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Nome"), "Carla");
    await usuario.type(screen.getByLabelText("E-mail"), "carla@exemplo.com");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível cadastrar o candidato agora.");
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("cancelar fecha sem gravar", async () => {
    const usuario = userEvent.setup();
    const aoSalvar = vi.fn(async () => undefined);
    const { onFechar } = montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Nome"), "Diego");
    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));

    expect(onFechar).toHaveBeenCalledTimes(1);
    expect(aoSalvar).not.toHaveBeenCalled();
  });

  it("enquanto grava, fechar não fecha nada", async () => {
    const usuario = userEvent.setup();
    let liberar: () => void = () => undefined;
    const aoSalvar = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          liberar = resolve;
        }),
    );
    const { onFechar } = montar(aoSalvar);

    await usuario.type(screen.getByLabelText("Nome"), "Elisa");
    await usuario.type(screen.getByLabelText("E-mail"), "elisa@exemplo.com");
    await usuario.click(screen.getByRole("button", { name: "Cadastrar" }));

    await usuario.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onFechar).not.toHaveBeenCalled();

    liberar();
    await waitFor(() => expect(onFechar).toHaveBeenCalledTimes(1));
  });
});
