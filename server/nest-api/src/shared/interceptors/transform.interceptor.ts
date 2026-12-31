import { Injectable, NestInterceptor, ExecutionContext, CallHandler } from '@nestjs/common';
import { SSE_METADATA } from '@nestjs/common/constants';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiResponse<T> {
  success: boolean;
  timestamp: string;
  data: T;
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, ApiResponse<T> | T> {
  intercept(context: ExecutionContext, next: CallHandler): Observable<ApiResponse<T> | T> {
    // `@Sse()` não passa pelo envelope: o Nest escreve cada `MessageEvent` como
    // um frame `data: ...`, e embrulhar aqui fazia o app receber
    // `data: {"success":true,...,"data":{...}}` — formato que o Swagger de
    // `/events` não documenta e que o EventSource do app não sabe ler
    // (auditoria S12). É pré-requisito para o app ligar no `/events` (#861).
    if (context.getType() !== 'http') return next.handle();
    if (Reflect.getMetadata(SSE_METADATA, context.getHandler())) return next.handle();

    return next.handle().pipe(
      map(data => ({
        success: true,
        timestamp: new Date().toISOString(),
        data: data ?? {}, // Garante que não venha undefined/null
      })),
    );
  }
}