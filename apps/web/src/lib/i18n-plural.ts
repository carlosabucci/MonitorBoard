/**
 * Plural e contagem no i18n.
 *
 * O dicionário principal é plano (uma chave, um texto) e isso já produzia "1
 * tarefas". Aqui ficam as chaves que contam, com as formas por idioma escolhidas
 * por `Intl.PluralRules` — que é quem sabe as regras de cada língua, em vez de
 * um `n > 1 ?` que só funciona em inglês.
 *
 * Gênero não é automático: quando o substantivo muda ("Nova tarefa" / "Nuevo
 * proyecto"), é chave separada. Concordância automática em português e espanhol
 * erra em algum caso, e texto errado é pior que texto repetido.
 */
import type { Idioma } from "@monitorboard/i18n";

/**
 * Formas de uma chave que conta.
 *
 * `zero` é opcional e existe porque o CLDR manda o 0 para a forma `one` em
 * português e espanhol — o que produziria "0 tarefa aberta". Onde isso fica
 * estranho na tela, a chave traz a forma própria para zero ("nenhuma tarefa
 * aberta"). Onde não há `zero`, vale a regra do idioma.
 */
type Formas = { zero?: string; one: string; other: string };

const PLURAIS = {
  // O cartão da Contratação diz quantos candidatos a vaga tem: escrito à mão
  // dava "1 candidatos" em qualquer idioma que não fosse português (#472).
  "contratacao.candidatosDaVaga": {
    pt: { one: "{n} candidato", other: "{n} candidatos" },
    en: { one: "{n} candidate", other: "{n} candidates" },
    es: { one: "{n} candidato", other: "{n} candidatos" },
  },
  "contagem.tarefasAbertas": {
    pt: { zero: "nenhuma tarefa aberta", one: "{n} tarefa aberta", other: "{n} tarefas abertas" },
    en: { zero: "no open tasks", one: "{n} open task", other: "{n} open tasks" },
    es: { zero: "ninguna tarea abierta", one: "{n} tarea abierta", other: "{n} tareas abiertas" },
  },
  "contagem.tarefasAtrasadas": {
    pt: { zero: "nenhuma tarefa atrasada", one: "{n} tarefa atrasada", other: "{n} tarefas atrasadas" },
    en: { zero: "no overdue tasks", one: "{n} overdue task", other: "{n} overdue tasks" },
    es: { zero: "ninguna tarea atrasada", one: "{n} tarea atrasada", other: "{n} tareas atrasadas" },
  },
  "contagem.respostasPulse": {
    pt: { zero: "nenhuma resposta", one: "{n} resposta", other: "{n} respostas" },
    en: { zero: "no answers", one: "{n} answer", other: "{n} answers" },
    es: { zero: "ninguna respuesta", one: "{n} respuesta", other: "{n} respuestas" },
  },
  "contagem.convitesPendentes": {
    pt: { zero: "nenhum convite pendente", one: "{n} convite pendente", other: "{n} convites pendentes" },
    en: { zero: "no pending invites", one: "{n} pending invite", other: "{n} pending invites" },
    es: { zero: "ninguna invitación pendiente", one: "{n} invitación pendiente", other: "{n} invitaciones pendientes" },
  },
  "contagem.eventosNoDia": {
    pt: { zero: "nenhum evento", one: "{n} evento", other: "{n} eventos" },
    en: { zero: "no events", one: "{n} event", other: "{n} events" },
    es: { zero: "ningún evento", one: "{n} evento", other: "{n} eventos" },
  },
  "contagem.pessoasOnline": {
    pt: { zero: "ninguém online", one: "{n} pessoa online", other: "{n} pessoas online" },
    en: { zero: "nobody online", one: "{n} person online", other: "{n} people online" },
    es: { zero: "nadie en línea", one: "{n} persona en línea", other: "{n} personas en línea" },
  },
} as const satisfies Record<string, Record<Idioma, Formas>>;

export type ChavePlural = keyof typeof PLURAIS;

const LOCALES: Record<Idioma, string> = { pt: "pt-BR", en: "en-US", es: "es-ES" };

const regras = new Map<string, Intl.PluralRules>();

function regra(locale: string): Intl.PluralRules {
  let r = regras.get(locale);
  if (!r) {
    r = new Intl.PluralRules(locale);
    regras.set(locale, r);
  }
  return r;
}

/**
 * Texto com plural: `textoPlural("contagem.tarefasAbertas", "pt", 1)` devolve
 * "1 tarefa aberta".
 */
export function textoPlural(chave: ChavePlural, idioma: Idioma = "pt", n: number): string {
  const formas: Formas = PLURAIS[chave][idioma] ?? PLURAIS[chave].pt;
  const categoria = regra(LOCALES[idioma] ?? LOCALES.pt).select(n);
  const texto = n === 0 && formas.zero ? formas.zero : categoria === "one" ? formas.one : formas.other;
  return texto.split("{n}").join(String(n));
}
