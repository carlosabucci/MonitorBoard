/**
 * Exportação em CSV das telas.
 *
 * Um só caminho para todas: separador `,`, UTF-8 com BOM (sem o BOM o Excel em
 * pt-BR abre os acentos como lixo), aspas dobradas nos campos que precisam e
 * nome de arquivo `<tela>-<data>.csv`. Cada tela só declara as colunas e o que
 * vai em cada linha; o resto é aqui.
 */

export type ColunaCsv<T> = {
  /** Cabeçalho da coluna, já traduzido pela tela. */
  titulo: string;
  /** Valor daquela linha. `null` e `undefined` saem vazios. */
  valor: (linha: T) => string | number | null | undefined;
};

/** Um campo do CSV: aspas quando tem separador, aspas ou quebra de linha. */
function campo(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return "";
  const bruto = typeof valor === "number" ? String(valor) : valor;
  return /[",\n\r]/.test(bruto) ? `"${bruto.replace(/"/g, '""')}"` : bruto;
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
