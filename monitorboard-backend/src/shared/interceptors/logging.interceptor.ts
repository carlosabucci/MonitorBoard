import { Injectable, NestInterceptor, ExecutionContext, CallHandler, Logger } from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';

@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const req = context.switchToHttp().getRequest();
    const { method, url, ip } = req;
    const start = Date.now();

    // Ignora logs de ficheiros estáticos do Swagger para limpar o terminal
    if (url.includes('/api/docs')) return next.handle();

    return next.handle().pipe(
      tap({
        next: () => {
          const res = context.switchToHttp().getResponse();
          const ms = Date.now() - start;
          const userId = req.user?.id ? ` [uid:${req.user.id.slice(0, 8)}]` : '';
          // Log de sucesso
          this.logger.log(`[${method}] ${url} ${res.statusCode} - ${ms}ms${userId} - IP: ${ip}`);
        },
        error: (err) => {
          const ms = Date.now() - start;
          const statusCode = err.status || 500;
          // Log de erro (aparece a vermelho no terminal)
          this.logger.error(`[${method}] ${url} ${statusCode} - ${ms}ms - Error: ${err.message}`);
        },
      }),
    );
  }
}