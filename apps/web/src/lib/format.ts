/**
 * Formatação de data, número e moeda — a única fonte do app.
 *
 * Regra do projeto: nada de `toLocaleDateString` espalhado por tela. Duas
 * formatações na mesma tela é o que aparece quando cada arquivo resolve do seu
 * jeito, e nenhuma delas sabe que existe inglês e espanhol.
 *
 * Os formatters do `Intl` são caros de criar (a primeira chamada compila dados
 * de locale), então ficam em cache por combinação de idioma e opções: criar um
 * `Intl.DateTimeFormat` por render de tabela com 300 linhas é trabalho perdido.
 *
 * Fuso: `America/Sao_Paulo` é o padrão do app (o calendário declara o fuso na
 * topbar). Quem quiser o fuso do sistema passa `fuso` explicitamente.
 */
import { definirIdiomaAtivo, idiomaEmUso, type Idioma } from "@monitorboard/i18n";

export { definirIdiomaAtivo, idiomaEmUso };

const LOCALES: Record<Idioma, string> = { pt: "pt-BR", en: "en-US", es: "es-ES" };

export const FUSO_PADRAO = "America/Sao_Paulo";

/** Moeda dos dados. O app formata; não converte valor. */
export const MOEDA_PADRAO = "BRL";

type OpcoesData = Intl.DateTimeFormatOptions;

/**
 * O idioma que está valendo na interface.
 *
 * A tela não recebe idioma por prop: quem sabe o idioma é a preferência salva, e
 * ela chega aqui por `definirIdiomaAtivo` quando o app carrega ou quando a pessoa
 * troca em Configurações. Sem isto, cada formatação caía em "pt-BR" fixo e o app
 * tinha três idiomas só no texto.
 */
const cacheData = new Map<string, Intl.DateTimeFormat>();
const cacheNumero = new Map<string, Intl.NumberFormat>();

function localeDe(idioma: Idioma): string {
  return LOCALES[idioma] ?? LOCALES.pt;
}

function chave(idioma: Idioma, opcoes: unknown): string {
  return `${idioma}|${JSON.stringify(opcoes)}`;
}

function dataFormatter(idioma: Idioma, opcoes: OpcoesData): Intl.DateTimeFormat {
  const k = chave(idioma, opcoes);
  let f = cacheData.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(localeDe(idioma), opcoes);
    cacheData.set(k, f);
  }
  return f;
}

function numeroFormatter(idioma: Idioma, opcoes: Intl.NumberFormatOptions): Intl.NumberFormat {
  const k = chave(idioma, opcoes);
  let f = cacheNumero.get(k);
  if (!f) {
    f = new Intl.NumberFormat(localeDe(idioma), opcoes);
    cacheNumero.set(k, f);
  }
  return f;
}

function paraData(valor: string | number | Date): Date {
  return valor instanceof Date ? valor : new Date(valor);
}

/**
 * Os formatos de data que o app sabe escrever.
 *
 * `padrao` não é um formato: é "o de sempre", o que cada lugar já escrevia antes
 * de a preferência existir — `28/12/2026` na data curta e `28 dez 2026` no
 * prazo. É o valor inicial justamente para nenhum print mudar sozinho.
 *
 * - `curto`: `28/12/2026` (no inglês, `12/28/2026` — quem manda é o idioma)
 * - `longo`: `28 dez 2026`, o jeito que o mockup escreve prazo
 * - `iso`: `2026-12-28`, para quem lê log ou exporta
 */
export type FormatoDeData = "padrao" | "curto" | "longo" | "iso";

export const FORMATOS_DE_DATA: FormatoDeData[] = ["padrao", "curto", "longo", "iso"];

export const FORMATO_DE_DATA_PADRAO: FormatoDeData = "padrao";

let formatoDeDataAtivo: FormatoDeData = FORMATO_DE_DATA_PADRAO;

/** Diz se o valor é um dos formatos que o formatador realmente sabe escrever. */
export function formatoDeDataValido(valor: unknown): valor is FormatoDeData {
  return valor === "padrao" || valor === "curto" || valor === "longo" || valor === "iso";
}

/**
 * O formato que está valendo.
 *
 * Igual ao idioma: a tela não recebe formato por prop. Quem sabe a preferência
 * salva é o app, que avisa aqui quando carrega ou quando a pessoa troca em
 * Configurações. Valor desconhecido cai no padrão em vez de quebrar a data.
 */
export function definirFormatoDeData(formato: FormatoDeData): void {
  formatoDeDataAtivo = formatoDeDataValido(formato) ? formato : FORMATO_DE_DATA_PADRAO;
}

export function formatoDeDataEmUso(): FormatoDeData {
  return formatoDeDataAtivo;
}

/**
 * A data como o formato escolhido escreve.
 *
 * O `iso` é montado à mão a partir das partes no fuso pedido: `toISOString`
 * converte para UTC e, perto da meia-noite, devolveria o dia anterior.
 */
function escreverData(d: Date, idioma: Idioma, fuso: string | undefined, comAno: boolean, papel: "data" | "prazo"): string {
  // Sem fuso explícito vale o do sistema, que é o que `formatarComFormato` já
  // fazia: quem migrou para cá não pode mudar de dia.
  const opcoesDeFuso = fuso ? { timeZone: fuso } : {};
  // "padrão" resolve para o que aquele lugar já escrevia: a data curta era
  // numérica e o prazo era por extenso.
  const formato = formatoDeDataAtivo === "padrao" ? (papel === "prazo" ? "longo" : "curto") : formatoDeDataAtivo;

  if (formato === "iso") {
    const partes = dataFormatter(idioma, { day: "2-digit", month: "2-digit", year: "numeric", ...opcoesDeFuso }).formatToParts(d);
    const valor = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
    const ano = valor("year");
    const mes = valor("month");
    const dia = valor("day");
    return comAno ? `${ano}-${mes}-${dia}` : `${mes}-${dia}`;
  }

  if (formato === "longo") {
    // Mesmo recorte do `prazoDoProjeto`: o ponto da abreviação sai e o "de" do
    // pt-BR também, porque a referência escreve "28 dez 2026".
    return formatarComFormato(
      d,
      { day: "numeric", month: "short", ...(comAno ? { year: "numeric" as const } : {}), ...opcoesDeFuso },
      idioma,
    )
      .replace(".", "")
      .replace(/ de /g, " ");
  }

  return dataFormatter(idioma, { day: "2-digit", month: "2-digit", ...(comAno ? { year: "numeric" as const } : {}), ...opcoesDeFuso }).format(d);
}

/** Data curta: `28/12/2026`, `12/28/2026`, `28/12/2026` — ou o formato escolhido. */
export function formatarData(valor: string | number | Date, idioma: Idioma = idiomaEmUso(), fuso: string = FUSO_PADRAO): string {
  const d = paraData(valor);
  if (Number.isNaN(d.getTime())) return "—";
  return escreverData(d, idioma, fuso, true, "data");
}

/**
 * Data de prazo, no formato escolhido: `28/12/2026`, `28 dez 2026` ou `2026-12-28`.
 *
 * Existe para a preferência de formato alcançar o prazo, que é onde a referência
 * mostra a data escrita por extenso. Sem ano, a tabela fica com `28/12`, `28 dez`
 * ou `12-28`.
 */
export function formatarDataDePrazo(valor: string | number | Date, idioma: Idioma = idiomaEmUso(), comAno = true, fuso?: string): string {
  const d = paraData(valor);
  if (Number.isNaN(d.getTime())) return "—";
  return escreverData(d, idioma, fuso, comAno, "prazo");
}

/** Data e hora: `28/12/2026 14:30`. */
export function formatarDataHora(valor: string | number | Date, idioma: Idioma = idiomaEmUso(), fuso: string = FUSO_PADRAO): string {
  const d = paraData(valor);
  if (Number.isNaN(d.getTime())) return "—";
  return dataFormatter(idioma, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: fuso,
  }).format(d);
}

/** Só a hora: `14:30`. */
export function formatarHora(valor: string | number | Date, idioma: Idioma = idiomaEmUso(), fuso: string = FUSO_PADRAO): string {
  const d = paraData(valor);
  if (Number.isNaN(d.getTime())) return "—";
  return dataFormatter(idioma, { hour: "2-digit", minute: "2-digit", timeZone: fuso }).format(d);
}

/**
 * Período do trimestre, como a referência escreve: `out – dez 2026`.
 *
 * Aceita `Q4 2026` e também o rótulo já montado (`Q4 2026 · out – dez`). Os meses
 * saem do `Intl`, então o inglês mostra `Oct – Dec` e o espanhol `oct – dic`; o
 * ponto final que o `pt-BR` põe na abreviação sai, porque a referência não usa.
 */
export function formatarPeriodoDoTrimestre(
  valor: string,
  idioma: Idioma = idiomaEmUso(),
  opcoes: { comAno?: boolean } = {},
): string {
  const achado = /^Q([1-4])\s*(\d{4})/.exec(valor.trim());
  if (!achado) return valor;
  const trimestre = Number(achado[1]);
  const ano = Number(achado[2]);
  const mes = (numero: number) =>
    dataFormatter(idioma, { month: "short", timeZone: "UTC" })
      .format(new Date(Date.UTC(ano, numero - 1, 1)))
      .replace(/\.$/, "");
  const periodo = `${mes((trimestre - 1) * 3 + 1)} – ${mes(trimestre * 3)}`;
  return (opcoes.comAno ?? true) ? `${periodo} ${ano}` : periodo;
}

/**
 * Data relativa com corte explícito, em vez de "há 3 meses" para tudo:
 * menos de 1 minuto é "agora", menos de 24 horas é "há N h" e, de 24 horas em
 * diante, vira data absoluta.
 */
export function formatarRelativo(
  valor: string | number | Date,
  idioma: Idioma = idiomaEmUso(),
  agora: Date = new Date(),
): string {
  const d = paraData(valor);
  if (Number.isNaN(d.getTime())) return "—";
  const segundos = Math.round((agora.getTime() - d.getTime()) / 1000);

  const textos: Record<Idioma, { agora: string; hora: (n: number) => string }> = {
    pt: { agora: "agora", hora: (n) => `há ${n} h` },
    en: { agora: "just now", hora: (n) => `${n}h ago` },
    es: { agora: "ahora", hora: (n) => `hace ${n} h` },
  };
  const t = textos[idioma] ?? textos.pt;

  if (Math.abs(segundos) < 60) return t.agora;
  const horas = Math.floor(Math.abs(segundos) / 3600);
  if (horas < 24) return t.hora(horas);
  return formatarData(d, idioma);
}

/** Número com separador de milhar do idioma. */
export function formatarNumero(valor: number, idioma: Idioma = idiomaEmUso(), opcoes: Intl.NumberFormatOptions = {}): string {
  if (!Number.isFinite(valor)) return "—";
  return numeroFormatter(idioma, opcoes).format(valor);
}

/**
 * Moeda dos dados (BRL por padrão), formatada por locale. Não converte.
 *
 * `narrowSymbol` porque o símbolo cheio em espanhol é "BRL": sem isto, o mesmo
 * valor aparecia como "R$ 1.234,56" em português e "1.234,56 BRL" em espanhol,
 * e o real sumia da tela.
 */
export function formatarMoeda(
  valor: number,
  idioma: Idioma = idiomaEmUso(),
  moeda: string = MOEDA_PADRAO,
): string {
  if (!Number.isFinite(valor)) return "—";
  return numeroFormatter(idioma, { style: "currency", currency: moeda, currencyDisplay: "narrowSymbol" }).format(
    valor,
  );
}

/**
 * Moeda compacta, para eixo de gráfico e cartão de número: `R$ 1,5 mi`,
 * `R$1.5M`, `1,5 M R$`. É o `notation: "compact"` do `Intl`, que sabe a escala
 * de cada idioma — antes cada tela tinha o seu `if` de milhão e mil.
 */
export function formatarMoedaCompacta(
  valor: number,
  idioma: Idioma = idiomaEmUso(),
  moeda: string = MOEDA_PADRAO,
): string {
  if (!Number.isFinite(valor)) return "—";
  // Abaixo de mil o compacto do Intl nao compacta nada e ainda arredonda para
  // uma casa: 850 virava "R$ 850,0". Nessa faixa, o valor cheio, como no resto do app.
  if (Math.abs(valor) < 1000) return formatarMoeda(valor, idioma, moeda);
  return numeroFormatter(idioma, {
    style: "currency",
    currency: moeda,
    currencyDisplay: "narrowSymbol",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(valor);
}

/** Percentual: `34,9%` (o valor entra em pontos percentuais, não em fração). */
export function formatarPercentual(valor: number, idioma: Idioma = idiomaEmUso(), casas = 1): string {
  if (!Number.isFinite(valor)) return "—";
  return numeroFormatter(idioma, {
    style: "percent",
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  }).format(valor / 100);
}

/**
 * Data com as opções do `Intl` na mão, para o caso que os atalhos acima não
 * cobrem (dia da semana por extenso, mês abreviado, hora junto da data).
 *
 * O fuso é o do sistema, igual ao `toLocaleDateString` que estas chamadas
 * usavam antes: trocar de idioma não pode mudar o dia que a pessoa vê.
 */
export function formatarComFormato(
  valor: string | number | Date,
  opcoes: Intl.DateTimeFormatOptions,
  idioma: Idioma = idiomaEmUso(),
): string {
  const d = paraData(valor);
  if (Number.isNaN(d.getTime())) return "—";
  const k = `local|${idioma}|${JSON.stringify(opcoes)}`;
  let f = cacheData.get(k);
  if (!f) {
    f = new Intl.DateTimeFormat(localeDe(idioma), opcoes);
    cacheData.set(k, f);
  }
  return f.format(d);
}

/**
 * Intervalo de datas numa frase só: `21 – 27 de dez. de 2026`, `Dec 21 – 27, 2026`.
 *
 * O `formatRange` do `Intl` sabe onde cada idioma põe o mês, como abrevia e onde
 * corta a repetição; montar "a – b" na mão dava "21 dez – 27 dez" nos três
 * idiomas. Onde o motor não tem `formatRange`, cai no par separado por " – ".
 */
export function formatarIntervalo(
  inicio: string | number | Date,
  fim: string | number | Date,
  opcoes: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" },
  idioma: Idioma = idiomaEmUso(),
  fuso: string = FUSO_PADRAO,
): string {
  const a = paraData(inicio);
  const b = paraData(fim);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return "—";
  const f = dataFormatter(idioma, { ...opcoes, timeZone: fuso }) as Intl.DateTimeFormat & {
    formatRange?: (x: Date, y: Date) => string;
  };
  if (typeof f.formatRange === "function") return f.formatRange(a, b);
  return `${f.format(a)} – ${f.format(b)}`;
}

/**
 * Só o símbolo da moeda, no idioma ativo: `R$` nos três.
 *
 * O campo que pede dinheiro mostrava "R$" cravado no JSX, então a moeda não
 * seguia o idioma como o resto do app. `formatToParts` é o que dá o símbolo
 * sem o número junto.
 */
export function simboloMoeda(idioma: Idioma = idiomaEmUso(), moeda: string = MOEDA_PADRAO): string {
  const partes = numeroFormatter(idioma, {
    style: "currency",
    currency: moeda,
    currencyDisplay: "narrowSymbol",
  }).formatToParts(0);
  return partes.find((p) => p.type === "currency")?.value ?? moeda;
}

/** Só para teste: quantos formatters estão em cache. */
export function _tamanhoDoCache(): number {
  return cacheData.size + cacheNumero.size;
}

/**
 * "mar 2025": o "no time desde" da página da pessoa.
 *
 * Data de entrada no time é mês e ano, não dia: o dia não acrescenta nada e o
 * formato curto cabe na faixa de números.
 */
export function mesAno(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const data = paraData(iso);
  if (Number.isNaN(data.getTime())) return undefined;
  const mes = dataFormatter(idiomaEmUso(), { month: "short" }).format(data).replace(".", "");
  return `${mes} ${data.getFullYear()}`;
}
