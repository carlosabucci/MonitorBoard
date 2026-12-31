import { formatarDataDePrazo } from "./format";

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
