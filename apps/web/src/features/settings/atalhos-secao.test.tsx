import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { AtalhosSecao } from "./atalhos-secao";
import { ATALHOS_PADRAO, atalhoSalvo, guardarAtalho } from "../../platform/atalhos";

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

/**
 * O casco é o sistema operacional: em teste ele é este `invoke` falso. Sem
 * ele, a tela está fora do app e `aplicarAtalho` recusa tudo por definição —
 * é o que os testes acima cobrem. Com ele dá para ver os dois desfechos que
 * importam: o sistema aceitou, e o sistema recusou.
 */
function cascoFalso(invoke: (cmd: string, args: unknown) => Promise<unknown>): void {
  Object.defineProperty(globalThis, "__TAURI_INTERNALS__", {
    value: { invoke },
    configurable: true,
    writable: true,
  });
}

describe("Configurações › Atalhos dentro do app", () => {
  it("dentro do app a nota fala do atalho com a janela fechada", () => {
    cascoFalso(async () => undefined);
    render(<AtalhosSecao />);
    expect(screen.getByText(/Funcionam com a janela fechada/)).toBeInTheDocument();
    expect(screen.queryByText(/só existe no app instalado/i)).toBeNull();
  });

  it("o casco aceitou: registra antes de gravar e a tela mostra o atalho novo", async () => {
    const chamadas: { cmd: string; args: unknown }[] = [];
    cascoFalso(async (cmd, args) => {
      chamadas.push({ cmd, args });
    });
    render(<AtalhosSecao />);
    const usuario = userEvent.setup();

    await usuario.click(screen.getAllByRole("button", { name: "Alterar" })[0]);
    await usuario.keyboard("{Control>}{Shift>}j{/Shift}{/Control}");

    await waitFor(() => expect(atalhoSalvo("alternar-janela")).toBe("CmdOrCtrl+Shift+J"));
    // A ordem é a regra: o casco registrou primeiro, a preferência veio depois.
    expect(chamadas[0]).toEqual({
      cmd: "trocar_atalho",
      args: { papel: "alternar-janela", antigo: "CmdOrCtrl+Shift+M", novo: "CmdOrCtrl+Shift+J" },
    });
    expect(screen.getByLabelText(/Atalho de Mostrar ou esconder a janela/)).toHaveTextContent("Ctrl + Shift + J");
    expect(screen.queryByText("Aperte a combinação…")).toBeNull();
  });

  it("o casco recusou: mostra o motivo e não grava nada", async () => {
    cascoFalso(async () => {
      throw new Error("Combinação tomada pelo sistema.");
    });
    render(<AtalhosSecao />);
    const usuario = userEvent.setup();

    await usuario.click(screen.getAllByRole("button", { name: "Alterar" })[0]);
    await usuario.keyboard("{Control>}{Shift>}j{/Shift}{/Control}");

    expect(await screen.findByRole("alert")).toHaveTextContent(/tomada pelo sistema/i);
    expect(atalhoSalvo("alternar-janela")).toBe(ATALHOS_PADRAO["alternar-janela"]);
  });

  it("voltar ao padrão registra no casco antes de esquecer a escolha", async () => {
    guardarAtalho("paleta", "CmdOrCtrl+Alt+P");
    const chamadas: { cmd: string; args: unknown }[] = [];
    cascoFalso(async (cmd, args) => {
      chamadas.push({ cmd, args });
    });
    render(<AtalhosSecao />);
    const usuario = userEvent.setup();

    await usuario.click(screen.getByRole("button", { name: "Voltar ao padrão" }));

    await waitFor(() => expect(atalhoSalvo("paleta")).toBe(ATALHOS_PADRAO.paleta));
    expect(chamadas[0]).toEqual({
      cmd: "trocar_atalho",
      args: { papel: "paleta", antigo: "CmdOrCtrl+Alt+P", novo: "CmdOrCtrl+Shift+K" },
    });
    // Voltou ao padrão, então o botão de voltar some.
    expect(screen.queryByRole("button", { name: "Voltar ao padrão" })).toBeNull();
  });

  it("se o casco recusar o padrão, a escolha antiga fica", async () => {
    guardarAtalho("paleta", "CmdOrCtrl+Alt+P");
    cascoFalso(async () => {
      throw new Error("Ocupado.");
    });
    render(<AtalhosSecao />);
    const usuario = userEvent.setup();

    await usuario.click(screen.getByRole("button", { name: "Voltar ao padrão" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Ocupado/);
    expect(atalhoSalvo("paleta")).toBe("CmdOrCtrl+Alt+P");
  });
});
