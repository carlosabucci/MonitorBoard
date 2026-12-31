/**
 * O hook que as telas usam para exportar: guarda o quê, avisa como.
 *
 * O que interessa aqui são os três desfechos que a tela nunca testa: salvou
 * (toast com o nome do arquivo, não o caminho inteiro), cancelou no diálogo
 * (silêncio) e falhou (toast de erro). Errar o do meio é o pior: um toast de
 * erro depois de a pessoa cancelar de propósito.
 */
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

const show = vi.fn();
const exportarArquivo = vi.fn();

vi.mock("@monitorboard/ui-kit", () => ({ useToast: () => ({ show }) }));
vi.mock("./csv", () => ({ exportarArquivo }));

async function usarHook() {
  const { useExportarCsv } = await import("./use-exportar");
  return renderHook(() => useExportarCsv()).result.current;
}

const colunas = [{ titulo: "Nome", valor: (l: { nome: string }) => l.nome }];

beforeEach(() => {
  show.mockReset();
  exportarArquivo.mockReset();
});

afterEach(() => {
  vi.resetModules();
});

describe("useExportarCsv", () => {
  test("avisa com o nome do arquivo quando salvou", async () => {
    exportarArquivo.mockResolvedValue("/home/carlos/Documentos/tarefas-2026-12-30.csv");
    const exportar = await usarHook();

    await exportar("Tarefas", colunas, [{ nome: "Revisar PR" }]);

    // A assinatura ganhou data e nome opcional (#877): os três primeiros
    // argumentos continuam sendo o que a tela escolhe.
    expect(exportarArquivo).toHaveBeenCalledWith("Tarefas", colunas, [{ nome: "Revisar PR" }], expect.any(Date), undefined);
    expect(show).toHaveBeenCalledTimes(1);
    // Só o nome: o caminho inteiro no toast não cabe nem ajuda.
    expect(show.mock.calls[0][0].title).toContain("tarefas-2026-12-30.csv");
    expect(show.mock.calls[0][0].title).not.toContain("/home/carlos");
    expect(show.mock.calls[0][0].tone).toBeUndefined();
  });

  test("o nome pedido pela tela chega ao exportador (#877)", async () => {
    exportarArquivo.mockResolvedValue("financeiro-2026-12.csv");
    const exportar = await usarHook();

    await exportar("Financeiro", colunas, [], { nome: "financeiro-2026-12.csv" });

    expect(exportarArquivo).toHaveBeenCalledWith("Financeiro", colunas, [], expect.any(Date), "financeiro-2026-12.csv");
  });

  test("cancelar no diálogo do sistema não avisa nada", async () => {
    exportarArquivo.mockResolvedValue(null);
    const exportar = await usarHook();

    await exportar("Tarefas", colunas, []);

    expect(exportarArquivo).toHaveBeenCalledTimes(1);
    expect(show).not.toHaveBeenCalled();
  });

  test("erro de escrita vira aviso de falha, não de sucesso", async () => {
    exportarArquivo.mockRejectedValue(new Error("disco cheio"));
    const exportar = await usarHook();

    await exportar("Tarefas", colunas, []);

    expect(show).toHaveBeenCalledTimes(1);
    expect(show.mock.calls[0][0].tone).toBe("danger");
    expect(show.mock.calls[0][0].title).not.toContain("tarefas-");
  });
});
