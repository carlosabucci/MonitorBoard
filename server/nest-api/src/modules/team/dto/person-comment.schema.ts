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
