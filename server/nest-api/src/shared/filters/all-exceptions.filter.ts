import {
  ExceptionFilter, Catch, ArgumentsHost,
  HttpException, HttpStatus, Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

/**
 * O filtro global de exceção da API (auditoria S8).
 *
 * Antes havia dois `@Catch()` globais registrados no `main.ts`, e o Nest usa só
 * o primeiro que casa: o que rodava era o enxuto, e este arquivo era código
 * morto. Resultado: todo 500 saía sem stack no log, sem a classe do erro, e um
 * P2002 do Prisma virava 500 em vez de 409.
 *
 * O corpo é o que o app lê — `{ message }`, mais `errors` quando a recusa aponta
 * campos — como o `envelope.ts` do mock documenta e o `ApiError` do `api-client`
 * consome. `requestId` acompanha para o erro que aparece na tela poder ser
 * achado no log.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const res = ctx.getResponse<Response>();
    const req = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let corpo: Record<string, unknown> = { message: 'Erro interno do servidor' };

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const resposta = exception.getResponse();
      const objeto = typeof resposta === 'object' && resposta !== null
        ? (resposta as Record<string, unknown>)
        : null;

      if (objeto) {
        corpo = {
          message: objeto.message ?? exception.message,
          ...(objeto.errors ? { errors: objeto.errors } : {}),
        };
      } else {
        corpo = { message: resposta };
      }
    } else if (exception instanceof Error) {
      this.logger.error(`${exception.message}`, exception.stack);

      const comCodigo = exception as Error & { code?: string };
      if (comCodigo.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        corpo = { message: 'Registro já existe com estes dados' };
      } else if (comCodigo.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        corpo = { message: 'Registro não encontrado' };
      }
    } else {
      this.logger.error(`exceção sem Error: ${String(exception)}`);
    }

    res.status(status).json({
      ...corpo,
      requestId: (req as Request & { requestId?: string }).requestId,
    });
  }
}
