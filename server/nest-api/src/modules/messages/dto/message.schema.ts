import { z } from 'zod';

/**
 * O corpo de `POST /messages` e `POST /messages/broadcast`.
 *
 * A rota não validava nada: o controller tipava o corpo em TypeScript puro, que some
 * em runtime, então um corpo sem `body` chegava ao Prisma e estourava como 500. Corpo
 * fora do schema é erro do cliente, e o Rust já respondia 400 no mesmo caso — o
 * contrato entre as duas APIs não fechava por isso.
 */
export const MensagemSchema = z.object({
  recipientId: z.string().min(1, 'destinatário obrigatório'),
  subject: z.string().trim().max(300, 'assunto acima de 300 caracteres').optional(),
  body: z.string().min(1, 'corpo da mensagem é obrigatório'),
});

/** Broadcast não tem destinatário: o aviso vale para todos. */
export const AvisoSchema = MensagemSchema.omit({ recipientId: true });

export type Mensagem = z.infer<typeof MensagemSchema>;
export type Aviso = z.infer<typeof AvisoSchema>;
