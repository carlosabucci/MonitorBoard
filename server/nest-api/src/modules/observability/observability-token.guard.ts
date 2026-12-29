import {
  CanActivate,
  ExecutionContext,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'crypto';

export const OBSERVABILITY_TOKEN_HEADER = 'x-metrics-token';

function sameToken(provided: string, expected: string): boolean {
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * O chamador apresentou o token certo? Devolve `false` quando `OBSERVABILITY_TOKEN` não está
 * configurado — é isso que mantém a rota interna fechada em vez de aberta por esquecimento.
 *
 * Existe separado do guard porque o `/health` não nega a resposta sem token: ele responde menos.
 */
export function hasObservabilityToken(request: any): boolean {
  const expected = process.env.OBSERVABILITY_TOKEN;
  if (!expected) return false;

  const header = request?.headers?.[OBSERVABILITY_TOKEN_HEADER];
  const fromHeader = Array.isArray(header) ? header[0] : header;
  const fromBearer = String(request?.headers?.authorization ?? '').replace(/^Bearer\s+/i, '');
  const provided = fromHeader || fromBearer;

  return !!provided && sameToken(String(provided), expected);
}

/**
 * Fecha as rotas internas atrás de `OBSERVABILITY_TOKEN`.
 *
 * Sem a variável a rota **não existe** (404), em vez de ficar aberta: métrica e detalhe de saúde
 * são informação de dentro de casa, e esquecer de configurar não pode virar exposição.
 * Aceita `X-Metrics-Token: <token>` ou `Authorization: Bearer <token>`, que é o que os coletores
 * costumam mandar.
 */
@Injectable()
export class ObservabilityTokenGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    if (!process.env.OBSERVABILITY_TOKEN) throw new NotFoundException();
    if (!hasObservabilityToken(context.switchToHttp().getRequest())) throw new UnauthorizedException();

    return true;
  }
}
