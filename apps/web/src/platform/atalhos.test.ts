import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  ATALHOS_PADRAO,
  aplicarAtalho,
  atalhoDoEvento,
  atalhoSalvo,
  descreverAtalho,
  esquecerAtalho,
  guardarAtalho,
  papeisEmConflito,
  trocarNoCasco,
} from "./atalhos";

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

describe("preferência do atalho", () => {
  it("sem escolha, vale o padrão", () => {
    expect(atalhoSalvo("paleta")).toBe(ATALHOS_PADRAO.paleta);
  });

  it("guarda e lê a escolha por papel", () => {
    guardarAtalho("nova-tarefa", "Alt+F9");
    expect(atalhoSalvo("nova-tarefa")).toBe("Alt+F9");
    expect(atalhoSalvo("paleta")).toBe(ATALHOS_PADRAO.paleta);
  });

  it("esquecer volta ao padrão", () => {
    guardarAtalho("paleta", "Alt+P");
    esquecerAtalho("paleta");
    expect(atalhoSalvo("paleta")).toBe(ATALHOS_PADRAO.paleta);
  });
});

describe("tecla do evento vira atalho", () => {
  it("monta modificadores e tecla", () => {
    expect(atalhoDoEvento({ key: "m", ctrlKey: true, shiftKey: true })).toBe("CmdOrCtrl+Shift+M");
    expect(atalhoDoEvento({ key: "F9", altKey: true })).toBe("Alt+F9");
  });

  it("tecla sem modificador não é atalho global", () => {
    expect(atalhoDoEvento({ key: "k" })).toBeNull();
    expect(atalhoDoEvento({ key: "F9" })).toBeNull();
  });

  it("só modificador pressionado ainda não é atalho", () => {
    expect(atalhoDoEvento({ key: "Shift", shiftKey: true })).toBeNull();
    expect(atalhoDoEvento({ key: "Control", ctrlKey: true })).toBeNull();
  });

  it("teclas com nome próprio saem no formato do casco", () => {
    expect(atalhoDoEvento({ key: "ArrowUp", ctrlKey: true })).toBe("CmdOrCtrl+Up");
    expect(atalhoDoEvento({ key: " ", ctrlKey: true })).toBe("CmdOrCtrl+Space");
  });
});

describe("descrição para a tela", () => {
  it("mostra Ctrl no Windows/Linux e ⌘ no Mac", () => {
    expect(descreverAtalho("CmdOrCtrl+Shift+M")).toBe("Ctrl + Shift + M");
    expect(descreverAtalho("CmdOrCtrl+Shift+M", true)).toBe("⌘ + Shift + M");
  });
});

describe("conflito entre papéis", () => {
  it("acha o outro papel que já usa o atalho", () => {
    guardarAtalho("paleta", "Ctrl+Shift+M");
    // `atalhoSalvo` devolve o texto guardado; o padrão de `alternar-janela` é o mesmo texto.
    expect(papeisEmConflito(ATALHOS_PADRAO["alternar-janela"], "paleta")).toContain("alternar-janela");
  });

  it("atalho livre não conflita", () => {
    expect(papeisEmConflito("Alt+F12", "paleta")).toEqual([]);
  });
});

describe("troca no casco", () => {
  it("fora do Tauri avisa que só existe no app instalado", async () => {
    const r = await trocarNoCasco("paleta", "CmdOrCtrl+Shift+K", "Alt+P");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/app instalado/);
  });

  it("dentro do Tauri chama o comando com papel, antigo e novo", async () => {
    const invoke = vi.fn(async () => undefined);
    (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = { invoke };
    const r = await trocarNoCasco("paleta", "CmdOrCtrl+Shift+K", "Alt+P");
    expect(r).toEqual({ ok: true });
    expect(invoke).toHaveBeenCalledWith("trocar_atalho", {
      papel: "paleta",
      antigo: "CmdOrCtrl+Shift+K",
      novo: "Alt+P",
    });
  });

  it("erro do casco volta como motivo, sem lançar", async () => {
    const invoke = vi.fn(async () => {
      throw new Error("não foi possível registrar Alt+P");
    });
    (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = { invoke };
    const r = await trocarNoCasco("paleta", "CmdOrCtrl+Shift+K", "Alt+P");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.motivo).toMatch(/Alt\+P/);
  });
});

describe("aplicar atalho: registra antes de gravar", () => {
  it("quando o casco recusa, a preferência NÃO muda", async () => {
    const invoke = vi.fn(async () => {
      throw new Error("combinação já usada pelo sistema");
    });
    (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = { invoke };

    const r = await aplicarAtalho("paleta", "Alt+P");
    expect(r.ok).toBe(false);
    // O ponto do teste: nada gravado, então o padrão continua valendo.
    expect(atalhoSalvo("paleta")).toBe(ATALHOS_PADRAO.paleta);
  });

  it("quando o casco aceita, a preferência é gravada", async () => {
    const invoke = vi.fn(async () => undefined);
    (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = { invoke };

    const r = await aplicarAtalho("paleta", "Alt+P");
    expect(r).toEqual({ ok: true, antigo: ATALHOS_PADRAO.paleta });
    expect(atalhoSalvo("paleta")).toBe("Alt+P");
    expect(invoke).toHaveBeenCalledWith("trocar_atalho", {
      papel: "paleta",
      antigo: ATALHOS_PADRAO.paleta,
      novo: "Alt+P",
    });
  });

  it("fora do Tauri também não grava", async () => {
    const r = await aplicarAtalho("nova-tarefa", "Alt+N");
    expect(r.ok).toBe(false);
    expect(atalhoSalvo("nova-tarefa")).toBe(ATALHOS_PADRAO["nova-tarefa"]);
  });

  it("atalho igual ao atual não chama o casco nem regrava", async () => {
    const invoke = vi.fn(async () => undefined);
    (globalThis as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = { invoke };
    const r = await aplicarAtalho("paleta", ATALHOS_PADRAO.paleta);
    expect(r).toEqual({ ok: true, antigo: ATALHOS_PADRAO.paleta });
    expect(invoke).not.toHaveBeenCalled();
  });
});
