/**
 * Troca de idioma com o dicionário sob demanda (#1035).
 *
 * Inglês e espanhol são arquivos separados: escolher um deles pede o arquivo
 * antes de trocar a seleção. O que este teste prende é o comportamento quando
 * o download falha — a seleção anterior fica de pé e a tela avisa, em vez de
 * trocar o rótulo e continuar escrevendo em português.
 */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "./settings-page";

const carregarIdioma = vi.fn();
const idiomaCarregado = vi.fn();

vi.mock("@monitorboard/i18n", async (importOriginal) => {
  const real = await importOriginal<typeof import("@monitorboard/i18n")>();
  return { ...real, carregarIdioma: (...args: unknown[]) => carregarIdioma(...args), idiomaCarregado: (...args: unknown[]) => idiomaCarregado(...args) };
});

async function abrirAparencia() {
  render(<SettingsPage />);
  await userEvent.click(screen.getByRole("button", { name: "Aparência" }));
}

describe("Configurações › idioma sob demanda", () => {
  afterEach(() => {
    carregarIdioma.mockReset();
    idiomaCarregado.mockReset();
  });

  it("idioma que falha ao carregar não troca a seleção e avisa na tela", async () => {
    idiomaCarregado.mockReturnValue(false);
    carregarIdioma.mockResolvedValue(false);
    await abrirAparencia();

    await userEvent.click(screen.getByRole("button", { name: "Inglês" }));

    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent(/Não foi possível carregar o idioma/);
    expect(carregarIdioma).toHaveBeenCalledWith("en");
    // O aviso some quando a seleção muda de verdade; aqui ela não mudou.
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("idioma que já está na memória troca sem baixar de novo", async () => {
    idiomaCarregado.mockReturnValue(true);
    await abrirAparencia();

    await userEvent.click(screen.getByRole("button", { name: "Espanhol" }));

    await waitFor(() => expect(carregarIdioma).not.toHaveBeenCalled());
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
