/**
 * O caminho do arquivo até o disco, nos dois ambientes.
 *
 * Fora do app empacotado quem salva é o `<a download>` do navegador; dentro do
 * Tauri o `<a download>` do WebKitGTK não grava nada, então quem salva é o
 * comando `salvar_csv` do Rust, com o diálogo do sistema. Escolher o caminho
 * errado dá o pior defeito possível aqui: a tela diz "exportado" e não há
 * arquivo nenhum.
 */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const salvarArquivo = vi.fn();

vi.mock("./platform/tauri", () => ({ salvarArquivo }));

const colunas = [{ titulo: "Nome", valor: (l: { nome: string }) => l.nome }];
const linhas = [{ nome: "Revisar PR" }];

async function importar() {
  vi.resetModules();
  return await import("./csv");
}

let cliques: HTMLAnchorElement[] = [];

beforeEach(() => {
  salvarArquivo.mockReset();
  cliques = [];
  // Só os dois métodos do blob: trocar o `URL` inteiro quebra o jsdom, que usa
  // `new URL()` para resolver o `href` da âncora (era o que reprovava no CI).
  Object.defineProperty(URL, "createObjectURL", { value: () => "blob:fake", configurable: true, writable: true });
  Object.defineProperty(URL, "revokeObjectURL", { value: vi.fn(), configurable: true, writable: true });
  // Espiona o clique da âncora sem deixar o jsdom navegar.
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    cliques.push(this);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("exportarArquivo", () => {
  test("no navegador baixa pela âncora e devolve o nome", async () => {
    const { exportarArquivo } = await importar();
    const caminho = await exportarArquivo("Tarefas", colunas, linhas, new Date(2026, 11, 30));

    expect(caminho).toBe("tarefas-2026-12-30.csv");
    expect(salvarArquivo).not.toHaveBeenCalled();
    expect(cliques).toHaveLength(1);
    expect(cliques[0].download).toBe("tarefas-2026-12-30.csv");
    expect(cliques[0].rel).toBe("noopener");
    // A âncora sai do DOM depois do clique, senão fica lixo na página.
    expect(document.body.contains(cliques[0])).toBe(false);
  });

  test("nome pedido pela tela vence a data do dia (#877)", async () => {
    const { exportarArquivo } = await importar();
    const caminho = await exportarArquivo("Financeiro", colunas, linhas, new Date(2026, 11, 30), "financeiro-2026-12.csv");

    expect(caminho).toBe("financeiro-2026-12.csv");
    expect(cliques[0].download).toBe("financeiro-2026-12.csv");
  });

  test("dentro do Tauri quem salva é o Rust, e o caminho é o que ele devolveu", async () => {
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    salvarArquivo.mockResolvedValue("/home/carlos/tarefas renomeado.csv");

    const { exportarArquivo } = await importar();
    const caminho = await exportarArquivo("Tarefas", colunas, linhas, new Date(2026, 11, 30));

    // O caminho volta do diálogo: a pessoa pode renomear, e o aviso na tela
    // tem de falar do arquivo que existe.
    expect(caminho).toBe("/home/carlos/tarefas renomeado.csv");
    expect(salvarArquivo).toHaveBeenCalledWith("tarefas-2026-12-30.csv", expect.stringContaining("Revisar PR"));
    expect(cliques).toHaveLength(0);
  });

  test("cancelar no diálogo do sistema devolve null", async () => {
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    salvarArquivo.mockResolvedValue(null);

    const { exportarArquivo } = await importar();
    await expect(exportarArquivo("Tarefas", colunas, linhas)).resolves.toBeNull();
  });

  test("erro de escrita sobe como exceção, não como sucesso", async () => {
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    salvarArquivo.mockRejectedValue(new Error("sem permissão"));

    const { exportarArquivo } = await importar();
    await expect(exportarArquivo("Tarefas", colunas, linhas)).rejects.toThrow("sem permissão");
  });
});

describe("downloadConfiavel", () => {
  test("é confiável no navegador e não é dentro do Tauri", async () => {
    const navegador = await importar();
    expect(navegador.downloadConfiavel()).toBe(true);

    vi.stubGlobal("__TAURI_INTERNALS__", {});
    const casco = await importar();
    expect(casco.downloadConfiavel()).toBe(false);
  });
});
