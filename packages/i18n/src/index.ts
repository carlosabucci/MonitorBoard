/**
 * i18n mínimo do app.
 *
 * Três idiomas, dicionário plano e uma função só. Nada de biblioteca: o app é
 * um painel de uma empresa, não um site com 40 locales, e uma dependência de
 * i18n custaria mais em bundle do que este arquivo custa em linhas.
 *
 * Regra do projeto: texto novo entra aqui, nunca solto no componente. Assim a
 * tela nova já nasce traduzível e as antigas migram aos poucos.
 */

export type Idioma = "pt" | "en" | "es";

import { TEXTOS_PT } from "./textos.pt";

export const IDIOMAS: { valor: Idioma; rotulo: string }[] = [
  { valor: "pt", rotulo: "Português" },
  { valor: "en", rotulo: "English" },
  { valor: "es", rotulo: "Español" },
];



/**
 * O dicionário cru, para os testes que conferem os três idiomas de uma vez.
 *
 * O tipo das chaves e das variáveis continua saindo de `TEXTOS`; este nome
 * existe para o teste não precisar abrir o arquivo como texto e reparsear.
 */
/**
 * Os idiomas já carregados. O português está sempre aqui: é o padrão, é a fonte
 * dos tipos e é o fallback de qualquer idioma que ainda não chegou.
 */
const CARREGADOS: Partial<Record<Idioma, Record<string, string>>> = { pt: TEXTOS_PT };

/** As chaves na ordem em que os arquivos de idioma listam os textos. */
const CHAVES = Object.keys(TEXTOS_PT) as ChaveTexto[];

/**
 * Liga uma lista de textos às chaves do português, por posição.
 *
 * `null` quando a lista não tem o mesmo tamanho: significa arquivo de idioma
 * desatualizado, e usar assim deslocaria todos os textos uma posição.
 */
function montarDicionario(valores: readonly string[]): Record<string, string> | null {
  if (valores.length !== CHAVES.length) return null;
  const saida: Record<string, string> = {};
  CHAVES.forEach((chave, posicao) => {
    saida[chave] = valores[posicao];
  });
  return saida;
}

/**
 * Traz o dicionário de um idioma para a memória.
 *
 * Português já vem no pacote; inglês e espanhol entram por `import()` — são
 * arquivos separados, baixados só quando alguém escolhe aquele idioma (#1035).
 * Devolve `false` quando o download falha, e nesse caso quem chama decide o que
 * fazer; nada aqui quebra a tela.
 */
export async function carregarIdioma(idioma: Idioma): Promise<boolean> {
  if (CARREGADOS[idioma]) return true;
  try {
    const valores =
      idioma === "en" ? (await import("./textos.en")).TEXTOS_EN : (await import("./textos.es")).TEXTOS_ES;
    const dicionario = montarDicionario(valores);
    // Arquivo de idioma com contagem diferente do português é arquivo velho: a
    // chave nova entrou no padrão e não entrou nele. Melhor não usar do que
    // deslocar todos os textos uma posição.
    if (!dicionario) return false;
    CARREGADOS[idioma] = dicionario;
    return true;
  } catch {
    return false;
  }
}

/** Se o idioma já está na memória — o app usa para não piscar texto no idioma errado. */
export function idiomaCarregado(idioma: Idioma): boolean {
  return CARREGADOS[idioma] !== undefined;
}

/** Carrega e, só se deu certo, passa a usar o idioma. */
export async function trocarIdioma(idioma: Idioma): Promise<boolean> {
  const ok = await carregarIdioma(idioma);
  if (ok) idiomaAtivo = idioma;
  return ok;
}

/** O dicionário completo, para os testes que conferem os três idiomas de uma vez. */
export async function dicionarioCompleto(): Promise<Record<string, Record<Idioma, string>>> {
  await Promise.all([carregarIdioma("pt"), carregarIdioma("en"), carregarIdioma("es")]);
  const saida: Record<string, Record<Idioma, string>> = {};
  for (const chave of Object.keys(TEXTOS_PT)) {
    saida[chave] = {
      pt: TEXTOS_PT[chave as keyof typeof TEXTOS_PT],
      en: CARREGADOS.en?.[chave] ?? "",
      es: CARREGADOS.es?.[chave] ?? "",
    };
  }
  return saida;
}

export type ChaveTexto = keyof typeof TEXTOS_PT;

const PADRAO: Idioma = "pt";

/**
 * O idioma que está valendo na interface.
 *
 * Sem isto, texto("tarefas.titulo") — que é como as 551 chamadas do app chamam —
 * caía sempre no padrão: a pessoa escolhia inglês em Configurações, a preferência
 * era gravada, data e número mudavam de formato, e a tela continuava em
 * português. O idioma do dicionário é este.
 */
let idiomaAtivo: Idioma = PADRAO;

/** Diz qual idioma o dicionário usa daqui para frente. */
export function definirIdiomaAtivo(idioma: Idioma): void {
  idiomaAtivo = idioma;
}

/** O idioma ativo hoje. */
export function idiomaEmUso(): Idioma {
  return idiomaAtivo;
}

/**
 * Placeholders de um texto, lidos do próprio literal: `"{n} de {total}"` vira
 * `"n" | "total"`. É o que faz a variável faltando virar erro de tipo em vez de
 * `{n}` aparecendo na tela.
 */
type Placeholders<S extends string> = S extends `${string}{${infer Nome}}${infer Resto}`
  ? Nome | Placeholders<Resto>
  : never;

type TextoPadrao<K extends ChaveTexto> = (typeof TEXTOS_PT)[K];

/** Variáveis exigidas por uma chave: exatamente as do texto, nem a mais nem a menos. */
export type VariaveisDe<K extends ChaveTexto> = Record<Placeholders<TextoPadrao<K>>, string | number>;

/** Chaves que têm placeholder no texto em português. */
export type ChaveComVariaveis = {
  [K in ChaveTexto]: [Placeholders<TextoPadrao<K>>] extends [never] ? never : K;
}[ChaveTexto];

/** Chaves de texto fixo: aceitam só idioma, sem variáveis. */
export type ChaveSemVariaveis = Exclude<ChaveTexto, ChaveComVariaveis>;

/**
 * Traduz uma chave.
 *
 * Duas assinaturas, porque são dois contratos: chave de texto fixo não aceita
 * variável nenhuma, e chave com placeholder exige exatamente as variáveis
 * daquele texto. Chave que não existe não compila — antes, `texto("tarefas.titul")`
 * passava e devolvia a própria chave na tela.
 */
export function texto<K extends ChaveSemVariaveis>(chave: K, idioma?: Idioma): string;
export function texto<K extends ChaveComVariaveis>(chave: K, idioma: Idioma | undefined, variaveis: VariaveisDe<K>): string;
export function texto(chave: ChaveTexto, idioma: Idioma = idiomaAtivo, variaveis?: Record<string, string | number>): string {
  let saida: string | undefined = CARREGADOS[idioma]?.[chave];

  // Idioma que ainda não chegou (ou texto faltando nele) cai no português e
  // avisa em desenvolvimento; em produção a tela mostra texto de verdade,
  // nunca a chave crua.
  if (saida === undefined) {
    if (import.meta.env.DEV && idioma !== PADRAO) console.warn(`[i18n] "${chave}" ainda não tem "${idioma}"; usando "${PADRAO}".`);
    saida = TEXTOS_PT[chave];
  }

  if (variaveis) {
    for (const [nome, valor] of Object.entries(variaveis)) {
      // `split/join` em vez de `replaceAll`: o alvo do TS do app é anterior a ES2021.
      saida = saida.split(`{${nome}}`).join(String(valor));
    }
  }
  return saida;
}
