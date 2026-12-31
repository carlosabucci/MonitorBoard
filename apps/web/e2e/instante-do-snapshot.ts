/**
 * O instante das fotos de referência: 30/12/2026, 23h50 em São Paulo.
 *
 * É o mesmo instante nos dois lados, e os dois precisam dele: o navegador tem o
 * relógio parado (o Calendário destaca "hoje" e o Painel escreve "hoje"), e o
 * servidor de demonstração tem os dados gerados em volta da mesma data. Se um
 * dos dois correr, a foto muda sozinha à meia-noite.
 *
 * 23h50 de propósito: é a faixa em que o dia já virou em UTC e aqui ainda não —
 * foi exatamente aí que o Calendário passou a falhar sem ninguém mexer nele.
 */
export const INSTANTE_DO_SNAPSHOT = "2026-12-30T23:50:00-03:00";
