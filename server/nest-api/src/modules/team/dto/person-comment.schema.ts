import { z } from 'zod';

/**
 * Corpo de um comentário na página da pessoa (página da pessoa).
 *
 * A caixa do mockup é texto puro: sem título, sem anexo, sem marcação. O teto de
 * 2000 caracteres existe para um comentário não virar upload de texto; acima
 * disso o app recebe 400 com o motivo, no mesmo formato dos outros corpos.
 */
export const ComentarioDaPessoaSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, 'comentário vazio')
    .max(2000, 'comentário acima de 2000 caracteres'),
});

export type ComentarioDaPessoa = z.infer<typeof ComentarioDaPessoaSchema>;

/**
 * Corpo do `PATCH /team/status`: a própria presença.
 *
 * Antes a rota não validava nada — o controller tipava `status` em TypeScript puro,
 * que some em runtime —, então texto fora da lista ia ao Prisma e virava `500`. O
 * Rust responde `400` no mesmo caso, e agora as duas respondem igual.
 */
export const PresencaSchema = z.object({
  status: z.enum(['online', 'away', 'offline'], { error: 'status fora da lista' }),
});

export type Presenca = z.infer<typeof PresencaSchema>;
