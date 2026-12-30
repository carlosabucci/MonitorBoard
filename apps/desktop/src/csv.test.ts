import { describe, expect, it } from "vitest";
import { downloadConfiavel, nomeDoArquivoCsv, paraCsv, type ColunaCsv } from "./csv";

describe("csv", () => {
  type Linha = { titulo: string; prazo: string | null | undefined };
  const colunas: ColunaCsv<Linha>[] = [
    { titulo: "Tarefa", valor: (l: Linha) => l.titulo },
    { titulo: "Prazo", valor: (l: Linha) => l.prazo },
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

  it("neutraliza campo que começa como fórmula", () => {
    type L = { v: string };
    const umaColuna: ColunaCsv<L>[] = [{ titulo: "T", valor: (l: L) => l.v }];
    const linhas = paraCsv(umaColuna, [{ v: "=1+1" }, { v: "@SUM(A1)" }, { v: "+R$ 10" }, { v: "\tcmd" }])
      .split("\r\n")
      .slice(1);
    expect(linhas).toEqual(["'=1+1", "'@SUM(A1)", "'+R$ 10", "'\tcmd"]);
  });

  it("número negativo não ganha apóstrofo", () => {
    type L = { v: string };
    const umaColuna: ColunaCsv<L>[] = [{ titulo: "T", valor: (l: L) => l.v }];
    expect(paraCsv(umaColuna, [{ v: "-5" }, { v: "+3.5" }]).split("\r\n").slice(1)).toEqual(["-5", "+3.5"]);
  });

  it("campo vazio para nulo e indefinido", () => {
    const csv = paraCsv(colunas, [{ titulo: "x", prazo: undefined }]);
    expect(csv.endsWith("x,")).toBe(true);
  });

  it("nome do arquivo é <tela>-<data>.csv, sem acento", () => {
    expect(nomeDoArquivoCsv("Relatórios", new Date(2026, 11, 30))).toBe("relatorios-2026-12-30.csv");
    expect(nomeDoArquivoCsv("Contratação", new Date(2026, 0, 5))).toBe("contratacao-2026-01-05.csv");
  });

  it("só promete arquivo salvo fora do app empacotado", () => {
    expect(downloadConfiavel()).toBe(true);
    (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__ = {};
    expect(downloadConfiavel()).toBe(false);
    delete (window as unknown as { __TAURI_INTERNALS__?: unknown }).__TAURI_INTERNALS__;
  });
});
