import type { Idioma } from "@monitorboard/i18n";

/**
 * Idioma e tema guardados no navegador, para a primeira tela já sair certa.
 *
 * A preferência de verdade vive na API (`/users/me/preferences`), mas ela chega
 * depois do primeiro render: até lá o app abria em português e no tema padrão, e
 * quem escolheu inglês ou tema claro via a tela trocar na frente. Aqui fica uma
 * cópia local, gravada quando a escolha é aplicada, que a API confirma (ou
 * corrige) quando responde.
 */

export const CHAVE_IDIOMA = "inserth:idioma";
export const CHAVE_TEMA = "inserth:tema";
/** Modo silencioso das notificações do sistema (#867). */
export const CHAVE_SILENCIO = "inserth:notificacoes-silenciosas";
/** Formato de data escolhido em Configurações (`padrao`, `curto`, `longo`, `iso`). */
export const CHAVE_FORMATO_DATA = "inserth:formato-de-data";

/** Idioma do primeiro render: o guardado, se for um dos três que o app tem. */
export function idiomaSalvo(): Idioma {
  try {
    const guardado = localStorage.getItem(CHAVE_IDIOMA);
    return guardado === "pt" || guardado === "en" || guardado === "es" ? guardado : "pt";
  } catch {
    // Navegador com armazenamento bloqueado: o padrão do app resolve.
    return "pt";
  }
}

/** Tema do primeiro render: o guardado, ou o padrão do app (escuro). */
export function temaSalvo(): boolean {
  try {
    const guardado = localStorage.getItem(CHAVE_TEMA);
    return guardado === null ? true : guardado === "escuro";
  } catch {
    return true;
  }
}

/** Grava o idioma aplicado. Falha de armazenamento não pode derrubar a tela. */
export function guardarIdioma(idioma: Idioma): void {
  try {
    localStorage.setItem(CHAVE_IDIOMA, idioma);
  } catch {
    // sem armazenamento, a próxima abertura volta ao padrão
  }
}

/** Grava o tema aplicado. */
export function guardarTema(escuro: boolean): void {
  try {
    localStorage.setItem(CHAVE_TEMA, escuro ? "escuro" : "claro");
  } catch {
    // idem
  }
}

/**
 * Silêncio das notificações nativas (#867): com ele ligado, nada vai para o
 * sistema operacional — a central de notificações continua recebendo.
 * Quem escreve é a tela de Configurações › Notificações.
 */
export function silencioLigado(): boolean {
  try {
    return localStorage.getItem(CHAVE_SILENCIO) === "1";
  } catch {
    return false;
  }
}

export function guardarSilencio(ligado: boolean): void {
  try {
    localStorage.setItem(CHAVE_SILENCIO, ligado ? "1" : "0");
  } catch {
    // Sem armazenamento, o silêncio vale só nesta sessão — e não pode derrubar a tela.
  }
}

/**
 * Formato de data do primeiro render: o guardado, se for um dos que o app sabe
 * escrever. Sem nada guardado, o app fica no padrão e nenhum print muda.
 */
export function formatoDeDataSalvo(): string | null {
  try {
    return localStorage.getItem(CHAVE_FORMATO_DATA);
  } catch {
    return null;
  }
}

/** Grava o formato de data aplicado. */
export function guardarFormatoDeData(formato: string): void {
  try {
    localStorage.setItem(CHAVE_FORMATO_DATA, formato);
  } catch {
    // sem armazenamento, a próxima abertura volta ao padrão
  }
}
