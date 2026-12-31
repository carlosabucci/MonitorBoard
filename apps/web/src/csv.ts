/**
 * Exportação em CSV das telas.
 *
 * Um só caminho para todas: separador `,`, UTF-8 com BOM (sem o BOM o Excel em
 * pt-BR abre os acentos como lixo), aspas dobradas nos campos que precisam e
 * nome de arquivo `<tela>-<data>.csv`. Cada tela só declara as colunas e o que
 * vai em cada linha; o resto é aqui.
 */

import { salvarArquivo } from "./platform/tauri";

export type ColunaCsv<T> = {
  /** Cabeçalho da coluna, já traduzido pela tela. */
  titulo: string;
  /** Valor daquela linha. `null` e `undefined` saem vazios. */
  valor: (linha: T) => string | number | null | undefined;
};

/**
 * O que faz Excel, Sheets e afins tratarem a célula como fórmula. `=`, `+`,
 * `-`, `@`, tabulação e CR no começo de um campo de texto digitado pelo usuário
 * viram execução: `=HYPERLINK(...)` e `=cmd|...` já foram usados para isso.
 */
const COMECA_COMO_FORMULA = /^[=+\-@\t\r]/;

/** Número puro (`-5`, `+3,5`): é dado, não fórmula. */
const NUMERO = /^[+-]?\d+([.,]\d+)?$/;

/**
 * Um campo do CSV: aspas quando tem separador, aspas ou quebra de linha, e um
 * apóstrofo na frente quando o texto começa como fórmula. O apóstrofo é o que o
 * próprio Excel usa para dizer "isto é texto"; sem ele, abrir o arquivo executa.
 */
function campo(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return "";
  const bruto = typeof valor === "number" ? String(valor) : valor;
  const seguro = COMECA_COMO_FORMULA.test(bruto) && !NUMERO.test(bruto) ? `'${bruto}` : bruto;
  return /[",\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

/** O conteúdo do arquivo, com BOM e uma linha por registro. */
export function paraCsv<T>(colunas: ColunaCsv<T>[], linhas: T[]): string {
  const cabecalho = colunas.map((c) => campo(c.titulo)).join(",");
  const corpo = linhas.map((linha) => colunas.map((c) => campo(c.valor(linha))).join(","));
  return "\uFEFF" + [cabecalho, ...corpo].join("\r\n");
}

/** `<tela>-<data>.csv`, com a data em ISO (ordena sozinha na pasta). */
export function nomeDoArquivoCsv(tela: string, data: Date = new Date()): string {
  const iso = `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
  const nome = tela
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `${nome}-${iso}.csv`;
}

/** Dispara o download local. Devolve o nome do arquivo, para o toast. */
export function baixarCsv(nome: string, conteudo: string): string {
  const blob = new Blob([conteudo], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Sem o revoke o blob fica preso na memória da janela até recarregar.
  setTimeout(() => URL.revokeObjectURL(url), 0);
  return nome;
}

/** Junta as três: monta, baixa e devolve o nome do arquivo. */
export function exportarCsv<T>(tela: string, colunas: ColunaCsv<T>[], linhas: T[], data: Date = new Date()): string {
  return baixarCsv(nomeDoArquivoCsv(tela, data), paraCsv(colunas, linhas));
}

/**
 * O download por âncora só é confiável fora do app empacotado.
 *
 * No Tauri quem salva é o comando `salvar_csv` do Rust (diálogo do sistema):
 * o `<a download>` do WebKitGTK não grava nada sem handler de download.
 */
export function downloadConfiavel(): boolean {
  const ambiente = globalThis as { __TAURI_INTERNALS__?: unknown; isTauri?: boolean };
  return !(ambiente.__TAURI_INTERNALS__ || ambiente.isTauri);
}

/**
 * Salva o arquivo da tela, do jeito que o ambiente permite.
 *
 * Devolve o caminho do arquivo quando salvou (no navegador, o nome baixado) e
 * `null` quando a pessoa cancelou o diálogo do sistema. Erro de escrita sobe
 * como exceção, para a tela avisar em vez de dizer que salvou.
 */
export async function exportarArquivo<T>(
  tela: string,
  colunas: ColunaCsv<T>[],
  linhas: T[],
  data: Date = new Date(),
  /** Nome pronto, quando a tela tem uma convenção própria (período, versão). */
  nomePedido?: string,
): Promise<string | null> {
  const nome = nomePedido ?? nomeDoArquivoCsv(tela, data);
  const conteudo = paraCsv(colunas, linhas);

  if (downloadConfiavel()) {
    baixarCsv(nome, conteudo);
    return nome;
  }

  // A chamada nativa mora em `platform/` (regra 1 do ADR 0009). O caminho volta
  // do Rust, e não o nome pedido: o diálogo deixa a pessoa renomear, e o aviso
  // na tela tem de falar do arquivo que existe.
  return await salvarArquivo(nome, conteudo);
}
