import { formatarComFormato, formatarDataDePrazo } from "./format";

/**
 * O prazo do projeto como a tela escreve: "28 dez 2026" (ou "28 dez" na tabela),
 * no formato de data que a pessoa escolheu em Configurações.
 *
 * Recebe o instante em ISO, que é o que a API manda — e devolve "—" quando o
 * campo não é uma data. O "—" não é decoração: ele é o que denuncia o contrato
 * quebrado. O servidor já devolveu este campo formatado ("28 de dez."), e a
 * tela mostrava "—" em todo projeto sem que nada falhasse (#886).
 */
export function prazoDoProjeto(iso: string | null | undefined, comAno = true): string {
  if (!iso) return "—";
  const data = new Date(`${iso.split("T")[0]}T12:00:00`);
  if (Number.isNaN(data.getTime())) return "—";
  // O formato é o da preferência salva (`curto`, `longo` ou `iso`); o padrão
  // continua sendo o de antes desta issue, "28 dez 2026" na escrita longa.
  return formatarDataDePrazo(data, undefined, comAno);
}

/**
 * O dia do prazo como a pessoa o vive, e não como o UTC o escreveu.
 *
 * A API manda data de calendário sem hora (`2026-12-28`) para prazo de tarefa.
 * `new Date("2026-12-28")` é meia-noite **UTC**: em São Paulo isso é 27/12 às
 * 21h, então a tarefa que vence dia 28 aparecia como "27 dez" — e, no dia 28,
 * como atrasada desde a véspera.
 *
 * Data sem hora é lida ao meio-dia local, que é o mesmo cuidado que o
 * `prazoDoProjeto` já toma. Data com hora (evento, comentário) passa inteira,
 * porque ali o instante é o dado.
 */
export function diaDoPrazo(iso: string): Date {
  const semHora = iso.length <= 10 || !iso.includes("T");
  return new Date(semHora ? `${iso.slice(0, 10)}T12:00:00` : iso);
}

/**
 * O prazo do cartão da Visão geral: `{ dia: "28", mes: "DEZ" }`.
 *
 * O cartão é o do mockup (dia grande, mês em caixa alta). Antes ele montava isso
 * de `new Date(dueDate)`, que recuava o dia em fuso atrás de UTC — a mesma
 * conta do `diaDoPrazo`, agora num lugar só.
 */
export function prazoDoCartao(iso: string): { dia: string; mes: string } {
  const d = diaDoPrazo(iso);
  const mes = formatarComFormato(d, { month: "short" }).replace(".", "").toUpperCase();
  return { dia: String(d.getDate()).padStart(2, "0"), mes };
}
