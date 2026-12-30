/**
 * A fronteira nativa (`src/platform/`) nos dois mundos.
 *
 * Fora do Tauri — navegador, `npm run dev:mock`, print — cada função tem de
 * degradar em silêncio: um `listen` ou `getVersion` sem casco estoura com
 * `transformCallback` indefinido e derruba a tela inteira. Dentro do casco,
 * cada uma tem de chamar a API certa. Os dois lados são testados aqui: o
 * módulo é reimportado com `__TAURI_INTERNALS__` presente ou ausente, porque
 * `emTauri` é calculado uma vez, na carga do módulo.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const janela = { minimize: vi.fn(), toggleMaximize: vi.fn(), close: vi.fn() };
const invoke = vi.fn();
const listen = vi.fn();
const check = vi.fn();
const relaunch = vi.fn();
const getVersion = vi.fn();

vi.mock("@tauri-apps/api/window", () => ({ getCurrentWindow: () => janela }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen }));
vi.mock("@tauri-apps/api/app", () => ({ getVersion }));
vi.mock("@tauri-apps/plugin-process", () => ({ relaunch }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check }));

/** Importa `platform/` de novo, com ou sem o runtime do casco no `window`. */
async function importar(dentroDoTauri: boolean) {
  vi.resetModules();
  if (dentroDoTauri) vi.stubGlobal("__TAURI_INTERNALS__", {});
  else vi.unstubAllGlobals();
  const tauri = await import("./tauri");
  const updater = await import("./updater");
  return { ...tauri, ...updater };
}

beforeEach(() => {
  for (const fn of [janela.minimize, janela.toggleMaximize, janela.close, invoke, listen, check, relaunch, getVersion]) {
    fn.mockReset();
  }
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fora do Tauri", () => {
  test("emTauri é falso e nada toca o casco", async () => {
    const p = await importar(false);
    expect(p.emTauri).toBe(false);

    await p.acaoJanela("minimize");
    await p.acaoJanela("toggleMaximize");
    await p.acaoJanela("close");
    expect(janela.minimize).not.toHaveBeenCalled();
    expect(janela.toggleMaximize).not.toHaveBeenCalled();
    expect(janela.close).not.toHaveBeenCalled();

    expect(await p.salvarArquivo("tarefas.csv", "a,b")).toBeNull();
    expect(invoke).not.toHaveBeenCalled();

    await p.abrirDevtools();
    expect(invoke).not.toHaveBeenCalled();

    // `check()` sem casco estoura; a função tem de devolver null antes disso.
    expect(await p.verificarAtualizacao()).toBeNull();
    expect(check).not.toHaveBeenCalled();
  });
});

describe("dentro do Tauri", () => {
  test("emTauri é verdadeiro", async () => {
    const p = await importar(true);
    expect(p.emTauri).toBe(true);
  });

  test("cada ação de janela chama o método dela", async () => {
    const p = await importar(true);
    await p.acaoJanela("minimize");
    await p.acaoJanela("toggleMaximize");
    await p.acaoJanela("close");
    expect(janela.minimize).toHaveBeenCalledTimes(1);
    expect(janela.toggleMaximize).toHaveBeenCalledTimes(1);
    expect(janela.close).toHaveBeenCalledTimes(1);
  });

  test("salvarArquivo devolve o caminho que o diálogo escolheu", async () => {
    const p = await importar(true);
    invoke.mockResolvedValue("/home/carlos/tarefas renomeado.csv");
    expect(await p.salvarArquivo("tarefas.csv", "a,b\n1,2")).toBe("/home/carlos/tarefas renomeado.csv");
    expect(invoke).toHaveBeenCalledWith("salvar_csv", { nome: "tarefas.csv", conteudo: "a,b\n1,2" });
  });

  test("salvarArquivo aceita o cancelamento do diálogo", async () => {
    const p = await importar(true);
    invoke.mockResolvedValue(null);
    expect(await p.salvarArquivo("tarefas.csv", "")).toBeNull();
  });

  test("abrirDevtools invoca o comando do Rust", async () => {
    const p = await importar(true);
    invoke.mockResolvedValue(undefined);
    await p.abrirDevtools();
    expect(invoke).toHaveBeenCalledWith("open_devtools");
  });

  test("verificarAtualizacao devolve só quando há versão nova", async () => {
    const p = await importar(true);
    check.mockResolvedValueOnce({ available: false });
    expect(await p.verificarAtualizacao()).toBeNull();

    const atualizacao = { available: true, version: "0.5.0", downloadAndInstall: vi.fn(), relaunch: vi.fn() };
    check.mockResolvedValueOnce(atualizacao);
    expect(await p.verificarAtualizacao()).toBe(atualizacao);

    check.mockResolvedValueOnce(null);
    expect(await p.verificarAtualizacao()).toBeNull();
  });

  test("instalarAtualizacao baixa, instala e reinicia", async () => {
    const p = await importar(true);
    const atualizacao = { downloadAndInstall: vi.fn(), relaunch: vi.fn() };
    await p.instalarAtualizacao(atualizacao as never);
    expect(atualizacao.downloadAndInstall).toHaveBeenCalledTimes(1);
    expect(relaunch).toHaveBeenCalledTimes(1);
  });

  test("versaoAtual vem do casco", async () => {
    const p = await importar(true);
    getVersion.mockResolvedValue("0.4.2");
    expect(await p.versaoAtual()).toBe("0.4.2");
  });

  test("aoPedirVerificacao escuta o menu da bandeja e devolve a desinscrição", async () => {
    const p = await importar(true);
    const desinscrever = vi.fn();
    let ouvinte: (() => void) | undefined;
    listen.mockImplementation(async (evento: string, cb: () => void) => {
      expect(evento).toBe("check-updates");
      ouvinte = cb;
      return desinscrever;
    });

    const chamado = vi.fn();
    const devolvido = await p.aoPedirVerificacao(chamado);
    expect(devolvido).toBe(desinscrever);

    ouvinte?.();
    expect(chamado).toHaveBeenCalledTimes(1);
  });
});

describe("TokenStore", () => {
  test("guarda, lê, limpa e lembra a sessão", async () => {
    const { TokenStore } = await import("./token-store");

    expect(TokenStore.isLoggedIn()).toBe(false);
    expect(TokenStore.hasSession()).toBe(false);

    TokenStore.setTokens("acesso", "renova");
    expect(TokenStore.getAccess()).toBe("acesso");
    expect(TokenStore.getRefresh()).toBe("renova");
    expect(TokenStore.isLoggedIn()).toBe(true);
    expect(TokenStore.hasSession()).toBe(true);

    TokenStore.setRememberMe(true);
    expect(TokenStore.isRemembered()).toBe(true);
    TokenStore.setRememberMe(false);
    expect(TokenStore.isRemembered()).toBe(false);

    TokenStore.clearTokens();
    expect(TokenStore.getAccess()).toBeNull();
    expect(TokenStore.getRefresh()).toBeNull();
    expect(TokenStore.hasSession()).toBe(false);

    // Só o refresh (sessão antiga sem access) ainda conta como sessão.
    TokenStore.setRefresh("renova");
    expect(TokenStore.hasSession()).toBe(true);
  });
});
