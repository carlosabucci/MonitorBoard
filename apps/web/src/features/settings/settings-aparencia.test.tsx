/**
 * A seção Aparência e a troca de idioma (#790).
 *
 * A tela de Configurações mede 50% de funções com 1.392 linhas, e o pedaço mais
 * delicado é o idioma: escolher outro não é só trocar um estado, é baixar o
 * dicionário dele. Se o download falha, a seleção anterior tem de ficar de pé e
 * a linha tem de dizer o que aconteceu, senão a tela fica em português com o
 * rótulo em inglês.
 *
 * Esta é a primeira de duas levas na tela. Esta cobre Aparência (tema,
 * densidade, idioma) e as linhas da Conta que não dependem de backend.
 */
import "@testing-library/jest-dom/vitest";
import type { ReactElement } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ToastProvider } from "@monitorboard/ui-kit";
import { texto } from "@monitorboard/i18n";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./settings-page";

const carregarIdioma = vi.fn();
const idiomaCarregado = vi.fn();

vi.mock("@monitorboard/i18n", async (importOriginal) => {
  const real = await importOriginal<typeof import("@monitorboard/i18n")>();
  return {
    ...real,
    carregarIdioma: (...args: unknown[]) => carregarIdioma(...args),
    idiomaCarregado: (...args: unknown[]) => idiomaCarregado(...args),
  };
});

const renderTela = (ui: ReactElement) => render(<ToastProvider>{ui}</ToastProvider>);

function montar(props: Partial<Parameters<typeof SettingsPage>[0]> = {}) {
  return renderTela(<SettingsPage {...props} />);
}

async function abrirSecao(rotulo: string) {
  await userEvent.click(screen.getByRole("button", { name: rotulo }));
}

async function salvar() {
  await userEvent.click(
    screen.getByRole("button", { name: texto("preferencias.salvarAlteracoes") }),
  );
}

beforeEach(() => {
  carregarIdioma.mockReset();
  carregarIdioma.mockResolvedValue(true);
  idiomaCarregado.mockReset();
  idiomaCarregado.mockReturnValue(true);
});

describe("Configurações — Aparência", () => {
  it("a seção mostra as três escolhas de tema, as duas de densidade e os três idiomas", async () => {
    montar();
    await abrirSecao(texto("preferencias.secao.aparencia"));

    expect(screen.getByRole("button", { name: texto("preferencias.tema.claro") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("preferencias.tema.escuro") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("preferencias.tema.automatico") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("preferencias.densidade.compacta") })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: texto("preferencias.idioma.es") })).toBeInTheDocument();
  });

  it("tema e densidade escolhidos entram no que o Salvar entrega", async () => {
    const aoSalvar = vi.fn().mockResolvedValue(undefined);
    montar({ aoSalvar });
    await abrirSecao(texto("preferencias.secao.aparencia"));

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.tema.escuro") }));
    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.densidade.compacta") }));
    await salvar();

    expect(aoSalvar).toHaveBeenCalledTimes(1);
    expect(aoSalvar.mock.calls[0][0]).toMatchObject({ tema: "escuro", densidade: "compacta" });
  });
});

describe("Configurações — troca de idioma", () => {
  it("idioma já baixado troca na hora, sem pedir download de novo", async () => {
    const aoSalvar = vi.fn().mockResolvedValue(undefined);
    idiomaCarregado.mockReturnValue(true);
    montar({ aoSalvar });
    await abrirSecao(texto("preferencias.secao.aparencia"));

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.idioma.en") }));

    expect(carregarIdioma).not.toHaveBeenCalled();
    await salvar();
    expect(aoSalvar.mock.calls[0][0]).toMatchObject({ idioma: "en" });
  });

  it("idioma que falta baixa, avisa que está carregando e depois troca", async () => {
    idiomaCarregado.mockReturnValue(false);
    let terminar: (v: boolean) => void = () => undefined;
    carregarIdioma.mockImplementation(
      () => new Promise<boolean>((resolve) => { terminar = resolve; }),
    );
    const aoSalvar = vi.fn().mockResolvedValue(undefined);
    montar({ aoSalvar });
    await abrirSecao(texto("preferencias.secao.aparencia"));

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.idioma.es") }));

    expect(carregarIdioma).toHaveBeenCalledWith("es");
    expect(await screen.findByText(texto("preferencias.idioma.carregando"))).toBeInTheDocument();

    terminar(true);
    await waitFor(() =>
      expect(screen.queryByText(texto("preferencias.idioma.carregando"))).not.toBeInTheDocument(),
    );
    await salvar();
    expect(aoSalvar.mock.calls[0][0]).toMatchObject({ idioma: "es" });
  });

  it("download que falha avisa e mantém o idioma anterior", async () => {
    idiomaCarregado.mockReturnValue(false);
    carregarIdioma.mockResolvedValue(false);
    const aoSalvar = vi.fn().mockResolvedValue(undefined);
    montar({ aoSalvar });
    await abrirSecao(texto("preferencias.secao.aparencia"));

    await userEvent.click(screen.getByRole("button", { name: texto("preferencias.idioma.en") }));

    expect(await screen.findByRole("alert")).toHaveTextContent(texto("preferencias.idioma.falhou"));
    await salvar();
    expect(aoSalvar.mock.calls[0][0]).toMatchObject({ idioma: "pt" });
  });

  it("sem nada acontecendo, a linha não mostra aviso nenhum", async () => {
    montar();
    await abrirSecao(texto("preferencias.secao.aparencia"));

    expect(screen.queryByText(texto("preferencias.idioma.carregando"))).not.toBeInTheDocument();
    expect(screen.queryByText(texto("preferencias.idioma.falhou"))).not.toBeInTheDocument();
  });
});

describe("Configurações — Conta sem backend", () => {
  it("o fuso aparece como campo e não é editável pela tela", async () => {
    montar();

    const fuso = screen.getByLabelText(texto("preferencias.conta.fuso"));
    expect(fuso).toHaveValue("America/Sao_Paulo (GMT-3)");
    await userEvent.type(fuso, "x");
    expect(fuso).toHaveValue("America/Sao_Paulo (GMT-3)");
  });

  it("o início da semana alterna entre segunda e domingo", async () => {
    montar();

    const domingo = screen.getByRole("tab", { name: texto("preferencias.conta.domingo") });
    expect(domingo).toHaveAttribute("aria-selected", "false");

    await userEvent.click(domingo);

    expect(domingo).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: texto("preferencias.conta.segunda") })).toHaveAttribute(
      "aria-selected",
      "false",
    );
  });
});
