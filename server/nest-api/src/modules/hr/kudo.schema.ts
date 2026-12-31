import { z } from 'zod';

/**
 * Categoria do kudo (#1129).
 *
 * A tela do Pulse já desenha o filtro por categoria, a pílula em cada
 * reconhecimento e o card do mês, mas o kudo não tinha onde guardar a categoria:
 * a API respondia `null` nos dois e a tela mostrava "indisponível". A lista é
 * fechada de propósito, e é a **mesma** do web (`apps/web/src/Pulse.tsx`,
 * `CategoriaKudos`): o app monta o rótulo de cada valor a partir de um mapa
 * fechado, e um valor fora daqui viraria pílula vazia em vez de erro.
 */
export const CATEGORIAS_DE_KUDO = [
  'inovacao',
  'colaboracao',
  'lideranca',
  'resultado',
  'apoio',
  'qualidade',
] as const;

export type CategoriaDeKudo = (typeof CATEGORIAS_DE_KUDO)[number];

/**
 * O kudo que a pessoa escreve na tela.
 *
 * `categoria` é opcional: quem dá kudo pelo app hoje não escolhe categoria, e
 * exigir uma seria inventar dado em nome de quem escreveu. Sem ela, o kudo entra
 * sem categoria e fica fora do card do mês — o mesmo critério dos kudos que já
 * existem no banco.
 */
export const KudoSchema = z.object({
  toId: z.string().uuid('Destinatário inválido'),
  message: z.string().trim().min(1, 'Escreva a mensagem do kudo').max(500),
  categoria: z.enum(CATEGORIAS_DE_KUDO).nullish(),
});

export type KudoEntrada = z.infer<typeof KudoSchema>;

/**
 * Quantos kudos o mês teve em cada categoria.
 *
 * Função pura porque é a parte que erra fácil: kudo sem categoria não entra em
 * categoria nenhuma (nada de "outros" inventado), e a ordem é do maior para o
 * menor, com o nome como desempate — sem desempate a ordem mudaria entre duas
 * requisições e a tabela da tela dançaria.
 */
export function contarKudosPorCategoria(
  kudos: { categoria: string | null }[],
): { categoria: CategoriaDeKudo; kudos: number }[] {
  const contagem = new Map<CategoriaDeKudo, number>();
  for (const kudo of kudos) {
    if (!kudo.categoria) continue;
    if (!(CATEGORIAS_DE_KUDO as readonly string[]).includes(kudo.categoria)) continue;
    const categoria = kudo.categoria as CategoriaDeKudo;
    contagem.set(categoria, (contagem.get(categoria) ?? 0) + 1);
  }
  return [...contagem.entries()]
    .map(([categoria, total]) => ({ categoria, kudos: total }))
    .sort((a, b) => b.kudos - a.kudos || a.categoria.localeCompare(b.categoria));
}
