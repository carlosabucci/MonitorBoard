import type { Request } from 'express';

/**
 * O IP do cliente, como o Express o resolve com `trust proxy`.
 *
 * Antes, o decorator `@IpAddress` e o `LoggingInterceptor` liam
 * `x-forwarded-for` e pegavam o **primeiro** valor da lista — justamente o que
 * quem chama a API escreve. Esse IP vai para `AuditLog.ipAddress` e para o
 * corpo do e-mail de "login de um IP novo"; medido na auditoria (S4), com o
 * cabeçalho rotativo 12 tentativas de login davam 12x 500 e zero 429, porque o
 * limite também era burlável.
 *
 * Com `trust proxy` (o `main.ts` já configura um salto de proxy), `req.ip` é o
 * endereço que o proxy viu — o cliente não escolhe. Quem precisar do valor
 * bruto do cabeçalho, para diagnóstico, deve ler o cabeçalho explicitamente em
 * vez de chamar isto.
 */
export function ipDoCliente(req: Pick<Request, 'ip' | 'socket'>): string {
  return req.ip || req.socket?.remoteAddress || '0.0.0.0';
}
