import type { ChaveSemVariaveis } from "@monitorboard/i18n";

/**
 * As categorias de kudo (#1129), num arquivo próprio.
 *
 * Mora fora do `Pulse.tsx` porque o componente é um arquivo de componente e o
 * lint de fast refresh não aceita constante exportada junto dele — o mesmo
 * motivo que fez `pulse-dados.ts` existir. A lista é a **mesma** da API
 * (`server/nest-api/src/modules/hr/kudo.schema.ts`): o rótulo de cada valor sai
 * de um mapa fechado, e um valor novo vindo de fora viraria pílula vazia.
 */
export type CategoriaKudos = "inovacao" | "colaboracao" | "lideranca" | "resultado" | "apoio" | "qualidade";

export const CATEGORIAS: CategoriaKudos[] = ["inovacao", "colaboracao", "lideranca", "resultado", "apoio", "qualidade"];

export const CHAVE_CATEGORIA: Record<CategoriaKudos, ChaveSemVariaveis> = {
  inovacao: "pulse.categoria.inovacao",
  colaboracao: "pulse.categoria.colaboracao",
  lideranca: "pulse.categoria.lideranca",
  resultado: "pulse.categoria.resultado",
  apoio: "pulse.categoria.apoio",
  qualidade: "pulse.categoria.qualidade",
};
