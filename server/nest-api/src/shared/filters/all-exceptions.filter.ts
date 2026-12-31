import {
  ExceptionFilter, Catch, ArgumentsHost,
  HttpException, HttpStatus, Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx    = host.switchToHttp();
    const res    = ctx.getResponse<Response>();
    const req    = ctx.getRequest<Request>();
    const isDev  = process.env.NODE_ENV !== 'production';

    let status  = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Erro interno do servidor';
    let error   = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const response = exception.getResponse();
      if (typeof response === 'object') {
        const corpo = response as { message?: string | string[]; error?: string };
        message = corpo.message || exception.message;
        error   = corpo.error   || exception.name;
      } else {
        message = response;
      }
    } else if (exception instanceof Error) {
      this.logger.error(`${exception.message}`, exception.stack);
      // Prisma known errors
      const erroComCodigo = exception as Error & { code?: string };
      if (erroComCodigo.code === 'P2002') {
        status  = HttpStatus.CONFLICT;
        message = 'Registro já existe com estes dados';
        error   = 'Conflict';
      } else if (erroComCodigo.code === 'P2025') {
        status  = HttpStatus.NOT_FOUND;
        message = 'Registro não encontrado';
        error   = 'Not Found';
      }
    }

    const body: Record<string, any> = {
      statusCode: status,
      error,
      message,
      path: req.url,
      requestId: (req as Request & { requestId?: string }).requestId,
      timestamp: new Date().toISOString(),
    };

    if (isDev && exception instanceof Error) {
      body.stack = exception.stack;
    }

    res.status(status).json(body);
  }
}
