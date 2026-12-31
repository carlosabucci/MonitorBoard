import { Injectable, NestInterceptor, ExecutionContext, CallHandler, Logger } from '@nestjs/common';
import { SSE_METADATA } from '@nestjs/common/constants';
import type { Request, Response } from 'express';
import { Observable } from 'rxjs';
import { finalize, tap } from 'rxjs/operators';
import { currentRequestId } from '../context/request-context';

/** Extrai o IP real do cliente com a seguinte prioridade:
 *  1. X-Forwarded-For (primeiro IP da lista, inserido pelo proxy/load-balancer)
 *  2. X-Real-IP (cabeçalho alternativo de alguns proxies como nginx)
 *  3. req.ip — Express resolve com base em trust proxy; retorna o IP do socket direto se não configurado
 *  4. socket.remoteAddress — fallback de último recurso
 */
/** A requisição como este interceptor a lê: o Express mais o usuário que a sessão põe nela. */
type RequisicaoComUsuario = Request & { user?: { id?: string } };

function extractIp(req: RequisicaoComUsuario): string {
  const xff = req.headers['x-forwarded-for'];
  if (xff) {
    const first = (Array.isArray(xff) ? xff[0] : xff).split(',')[0].trim();
    if (first) return first;
  }

  const xri = req.headers['x-real-ip'];
  if (xri) return (Array.isArray(xri) ? xri[0] : xri).trim();

  return req.ip || req.socket?.remoteAddress || '0.0.0.0';
}

function idDaRequisicao(): string {
  const id = currentRequestId();
  return id ? ` [rid:${id.slice(0, 8)}]` : '';
}

/**
 * O caminho, sem a query string.
 *
 * A query carrega token de SSE e filtro de busca; ela não tem lugar no log. O
 * `?token=` saiu da rota de eventos (ADR 0016), mas o log não depende de ninguém
 * lembrar disso.
 */
function caminhoSemQuery(req: RequisicaoComUsuario): string {
  const caminho = req.path || req.url || '';
  const semQuery = caminho.split('?')[0];
  return semQuery;
}

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<RequisicaoComUsuario>();
    const { method } = req;
    const url    = caminhoSemQuery(req);
    const ip     = extractIp(req);
    const start  = Date.now();

    // Ignora logs de ficheiros estáticos do Swagger para limpar o terminal
    if (url.includes('/api/docs')) return next.handle();

    const userId = req.user?.id ? ` [uid:${req.user.id.slice(0, 8)}]` : '';

    // SSE não é requisição com resposta: é conexão aberta. Logar por emissão
    // (`tap` em `next`) escrevia uma linha por evento, para sempre — o canal é
    // de mudanças contínuas, não de uma resposta (ADR 0016).
    if (Reflect.getMetadata(SSE_METADATA, context.getHandler())) {
      this.logger.log(`[SSE] ${method} ${url} aberto${userId}${idDaRequisicao()} - IP: ${ip}`);
      return next.handle().pipe(
        finalize(() => {
          const ms = Date.now() - start;
          this.logger.log(`[SSE] ${method} ${url} encerrado após ${ms}ms${userId}${idDaRequisicao()}`);
        }),
      );
    }

    return next.handle().pipe(
      tap({
        next: () => {
          const res    = context.switchToHttp().getResponse<Response>();
          const ms     = Date.now() - start;
          this.logger.log(`[${method}] ${url} ${res.statusCode} - ${ms}ms${userId}${idDaRequisicao()} - IP: ${ip}`);
        },
        error: (err: unknown) => {
          const erro       = err as { status?: number; message?: string };
          const ms         = Date.now() - start;
          const statusCode = erro.status || 500;
          this.logger.error(`[${method}] ${url} ${statusCode} - ${ms}ms${idDaRequisicao()} - IP: ${ip} - Error: ${erro.message}`);
        },
      }),
    );
  }
}
