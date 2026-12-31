import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AtalhosSecao } from "./atalhos-secao";
import { ATALHOS_PADRAO, atalhoSalvo } from "../../platform/atalhos";

function memoria(): Storage {
  const dados = new Map<string, string>();
  return {
    get length() {
      return dados.size;
    },
    clear: () => dados.clear(),
    getItem: (c: string) => dados.get(c) ?? null,
    key: (i: number) => [...dados.keys()][i] ?? null,
    removeItem: (c: string) => void dados.delete(c),
    setItem: (c: string, v: string) => void dados.set(c, v),
  } as Storage;
}

beforeEach(() => {
  Object.defineProperty(globalThis, "localStorage", { value: memoria(), configurable: true, writable: true });
  delete (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
});

describe("Configurações › Atalhos (#868)", () => {
  it("lista os três papéis com o atalho padrão", () => {
    render(<AtalhosSecao />);
    expect(screen.getByText("Mostrar ou esconder a janela")).toBeInTheDocument();
    expect(screen.getByText("Nova tarefa")).toBeInTheDocument();
    expect(screen.getByText("Paleta de comandos")).toBeInTheDocument();
    expect(screen.getByLabelText(/Atalho de Mostrar ou esconder a janela/)).toHaveTextContent("Ctrl + Shift + M");
  });

  it("fora do app avisa que o atalho global só existe no app instalado", () => {
    render(<AtalhosSecao />);
    expect(screen.getByText(/só existe no app instalado/i)).toBeInTheDocument();
  });

  it("combinação já usada por outro papel não vira escolha", async () => {
    render(<AtalhosSecao />);
    const usuario = userEvent.setup();
    // "Alterar" da paleta; depois aperta a combinação do atalho de mostrar/esconder.
    await usuario.click(screen.getAllByRole("button", { name: "Alterar" })[2]);
    await usuario.keyboard("{Control>}{Shift>}m{/Shift}{/Control}");

    expect(await screen.findByRole("alert")).toHaveTextContent(/já é de outro atalho do app/i);
    // E nada foi gravado: o padrão continua.
    expect(atalhoSalvo("paleta")).toBe(ATALHOS_PADRAO.paleta);
  });

  it("tecla sem modificador não é aceita como atalho", async () => {
    render(<AtalhosSecao />);
    const usuario = userEvent.setup();
    await usuario.click(screen.getAllByRole("button", { name: "Alterar" })[0]);
    await usuario.keyboard("k");
    // Continua no modo de gravação, sem aviso: a tecla solta é do sistema.
    expect(screen.getByText("Aperte a combinação…")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("Esc sai da gravação sem gravar nada", async () => {
    render(<AtalhosSecao />);
    const usuario = userEvent.setup();
    await usuario.click(screen.getAllByRole("button", { name: "Alterar" })[0]);
    await usuario.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByText("Aperte a combinação…")).toBeNull());
    expect(atalhoSalvo("alternar-janela")).toBe(ATALHOS_PADRAO["alternar-janela"]);
  });
});
