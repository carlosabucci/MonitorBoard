/**
 * As novidades da versão (#876).
 *
 * O manifesto do GitHub Releases traz as notas da versão (o `releaseBody` sai do
 * `scripts/changelog.mjs`). O aviso de atualização mostrava só "versão X → Y";
 * agora as notas aparecem no aviso e, depois de instalar, uma vez por versão,
 * num diálogo "O que mudou".
 *
 * Tudo aqui é função pura sobre `localStorage`: dá para testar sem casco.
 */

/** Canal de atualização, derivado da versão instalada. */
export type Canal = "estavel" | "beta";

/** `1.2.0-beta.1` é canal beta; qualquer outra coisa é estável. */
export function canalDaVersao(versao: string | null | undefined): Canal {
  return versao && /-beta\./i.test(versao) ? "beta" : "estavel";
}

const PREFIXO_NOTAS = "mb:novidades:";
const CHAVE_ULTIMA_VISTA = "mb:novidades:ultima-vista";

function armazem(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // Navegador com armazenamento bloqueado: sem novidades, sem quebrar a tela.
    return null;
  }
}

/**
 * Guarda as notas antes de instalar: depois do reinício o app já está na versão
 * nova e não tem mais o objeto da atualização para ler as notas.
 */
export function guardarNovidades(versao: string, notas: string | null | undefined): void {
  if (!versao || !notas) return;
  try {
    armazem()?.setItem(PREFIXO_NOTAS + versao, notas);
  } catch {
    // Cota cheia: a tela de novidades é acessório, não pode derrubar a atualização.
  }
}

/** As notas guardadas de uma versão, se houver. */
export function novidadesDaVersao(versao: string | null | undefined): string | null {
  if (!versao) return null;
  try {
    return armazem()?.getItem(PREFIXO_NOTAS + versao) ?? null;
  } catch {
    return null;
  }
}

/** As notas da versão instalada, só se ela ainda não foi mostrada. */
export function novidadesNaoVistas(versao: string | null | undefined): string | null {
  if (!versao) return null;
  try {
    if (armazem()?.getItem(CHAVE_ULTIMA_VISTA) === versao) return null;
  } catch {
    return null;
  }
  return novidadesDaVersao(versao);
}

/** Marca a versão como vista: o diálogo abre uma vez por versão, não a cada abertura. */
export function marcarNovidadesVistas(versao: string): void {
  try {
    armazem()?.setItem(CHAVE_ULTIMA_VISTA, versao);
  } catch {
    // Sem armazenamento o diálogo volta na próxima abertura; é o pior caso aceitável.
  }
}

/** Uma linha do changelog, já classificada para a tela. */
export type LinhaNovidade = { tipo: "titulo" | "item" | "texto"; texto: string };

/**
 * Lê o markdown do changelog no suficiente para a tela: título, item de lista e
 * parágrafo. Não é renderizador de markdown — é o recorte que as notas usam.
 */
export function linhasDasNovidades(notas: string): LinhaNovidade[] {
  const linhas: LinhaNovidade[] = [];

  for (const bruta of notas.split(/\r?\n/)) {
    const linha = bruta.trim();
    if (!linha) continue;
    if (linha.startsWith("### ")) linhas.push({ tipo: "titulo", texto: linha.slice(4).trim() });
    else if (linha.startsWith("## ")) linhas.push({ tipo: "titulo", texto: linha.slice(3).trim() });
    else if (linha.startsWith("# ")) linhas.push({ tipo: "titulo", texto: linha.slice(2).trim() });
    else if (/^[-*] /.test(linha)) linhas.push({ tipo: "item", texto: linha.slice(2).trim() });
    else linhas.push({ tipo: "texto", texto: linha });
  }

  return linhas;
}
