import { describe, expect, it } from "vitest";
import { nomeDoArquivoCsv, paraCsv, type ColunaCsv } from "./csv";

describe("csv", () => {
  const colunas: ColunaCsv<{ titulo: string; prazo: string | null | undefined }>[] = [
    { titulo: "Tarefa", valor: (l: { titulo: string }) => l.titulo },
    { titulo: "Prazo", valor: (l: { prazo: string | null }) => l.prazo },
  ];

  it("põe o cabeçalho e uma linha por registro", () => {
    const csv = paraCsv(colunas, [
      { titulo: "Revisar tokens", prazo: "28 dez" },
      { titulo: "Publicar release", prazo: null },
    ]);
    expect(csv).toBe("\uFEFFTarefa,Prazo\r\nRevisar tokens,28 dez\r\nPublicar release,");
  });

  it("começa com BOM, para o Excel em pt-BR ler os acentos", () => {
    expect(paraCsv(colunas, []).charCodeAt(0)).toBe(0xfeff);
  });

  it("usa vírgula como separador e CRLF entre linhas", () => {
    const csv = paraCsv(colunas, [{ titulo: "a", prazo: "b" }]);
    expect(csv).toContain("Tarefa,Prazo");
    expect(csv).toContain("\r\n");
  });

  it("põe aspas no campo que tem vírgula, aspas ou quebra de linha", () => {
    const csv = paraCsv(colunas, [
      { titulo: "Revisar, publicar", prazo: 'diz "oi"' },
      { titulo: "linha\nquebrada", prazo: "ok" },
    ]);
    expect(csv).toContain('"Revisar, publicar"');
    expect(csv).toContain('"diz ""oi"""');
    expect(csv).toContain('"linha\nquebrada"');
  });

  it("campo vazio para nulo e indefinido", () => {
    const csv = paraCsv(colunas, [{ titulo: "x", prazo: undefined as unknown as null }]);
    expect(csv.endsWith("x,")).toBe(true);
  });

  it("nome do arquivo é <tela>-<data>.csv, sem acento", () => {
    expect(nomeDoArquivoCsv("Relatórios", new Date(2026, 11, 30))).toBe("relatorios-2026-12-30.csv");
    expect(nomeDoArquivoCsv("Contratação", new Date(2026, 0, 5))).toBe("contratacao-2026-01-05.csv");
  });
});
