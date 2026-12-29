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
        message = (response as any).message || exception.message;
        error   = (response as any).error   || exception.name;
      } else {
        message = response as string;
      }
    } else if (exception instanceof Error) {
      this.logger.error(`${exception.message}`, exception.stack);
      // Prisma known errors
      if ((exception as any).code === 'P2002') {
        status  = HttpStatus.CONFLICT;
        message = 'Registro já existe com estes dados';
        error   = 'Conflict';
      } else if ((exception as any).code === 'P2025') {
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
      requestId: (req as any).requestId,
      timestamp: new Date().toISOString(),
    };

    if (isDev && exception instanceof Error) {
      body.stack = exception.stack;
    }

    res.status(status).json(body);
  }
}
