import type { Idioma } from "./i18n";

/**
 * Datas, números e moeda no idioma da pessoa (#180).
 *
 * O `i18n.ts` traduz texto; formato é outra coisa. Antes, cada tela chamava
 * `toLocaleString("pt-BR", …)` na mão — e o app tem três idiomas. Aqui fica a
 * única porta para formatar: quem escreve tela nova chama daqui.
 *
 * A moeda é parâmetro, não consequência do idioma: idioma é de quem lê, moeda é
 * do dinheiro. O padrão é o real, que é a moeda do produto hoje.
 */

export type OpcoesMoeda = {
  idioma?: Idioma;
  /** ISO 4217. Padrão: BRL. */
  moeda?: string;
  /** Sem centavos quando o valor é redondo — o jeito que o painel mostra. */
  semCentavos?: boolean;
};

const LOCALE: Record<Idioma, string> = {
  pt: "pt-BR",
  en: "en-US",
  es: "es-ES",
};

export function localeDe(idioma: Idioma = "pt"): string {
  return LOCALE[idioma] ?? LOCALE.pt;
}

/** "R$ 128.400", "US$ 12.90", "12,90 €" — depende do idioma e da moeda. */
export function formatarMoeda(valor: number, opcoes: OpcoesMoeda = {}): string {
  const { idioma = "pt", moeda = "BRL", semCentavos = true } = opcoes;
  const seguro = Number.isFinite(valor) ? valor : 0;
  return new Intl.NumberFormat(localeDe(idioma), {
    style: "currency",
    currency: moeda,
    maximumFractionDigits: semCentavos ? 0 : 2,
    minimumFractionDigits: semCentavos ? 0 : 2,
  }).format(seguro);
}

/** "1.284", "1,284", "1.284,5" — separador de milhar e decimal do idioma. */
export function formatarNumero(valor: number, idioma: Idioma = "pt", casas?: number): string {
  const seguro = Number.isFinite(valor) ? valor : 0;
  return new Intl.NumberFormat(localeDe(idioma), {
    maximumFractionDigits: casas ?? 0,
    minimumFractionDigits: casas ?? 0,
  }).format(seguro);
}

/** "30%" — porcentagem já em pontos (30, não 0,3). */
export function formatarPorcentagem(valor: number, idioma: Idioma = "pt", casas = 0): string {
  const seguro = Number.isFinite(valor) ? valor : 0;
  return `${formatarNumero(seguro, idioma, casas)}%`;
}

export type OpcoesData = {
  idioma?: Idioma;
  /** "curta" = 28/12/2026 · "longa" = 28 de dezembro de 2026 */
  estilo?: "curta" | "longa";
};

/** Aceita `Date`, ISO ou string que o `Date` entenda. Inválida vira "—". */
export function formatarData(quando: Date | string, opcoes: OpcoesData = {}): string {
  const { idioma = "pt", estilo = "curta" } = opcoes;
  const data = quando instanceof Date ? quando : new Date(quando);
  if (Number.isNaN(data.getTime())) return "—";
  const formato: Intl.DateTimeFormatOptions =
    estilo === "longa"
      ? { day: "numeric", month: "long", year: "numeric" }
      : { day: "2-digit", month: "2-digit", year: "numeric" };
  return new Intl.DateTimeFormat(localeDe(idioma), formato).format(data);
}

/** "28/12/2026 14:32" — hora no fuso de quem lê. */
export function formatarDataHora(quando: Date | string, idioma: Idioma = "pt"): string {
  const data = quando instanceof Date ? quando : new Date(quando);
  if (Number.isNaN(data.getTime())) return "—";
  return new Intl.DateTimeFormat(localeDe(idioma), {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(data);
}
