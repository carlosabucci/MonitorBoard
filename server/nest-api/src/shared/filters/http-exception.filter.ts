import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus } from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: any, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const status = 
      exception instanceof HttpException
        ? exception.getStatus()
        : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse = 
      exception instanceof HttpException
        ? exception.getResponse()
        : 'Internal server error';

    // Extrai apenas a string da mensagem, ignorando o resto
    const message = typeof exceptionResponse === 'object' 
      ? (exceptionResponse as { message?: string }).message || JSON.stringify(exceptionResponse)
      : exceptionResponse;

    // Retorno ultra enxuto, com o id da requisição: sem ele o erro que o app mostra
    // não tem como ser encontrado no log.
    response.status(status).json({
      message: message, // Retorna APENAS a mensagem
      requestId: (request as { requestId?: string }).requestId,
    });
  }
}