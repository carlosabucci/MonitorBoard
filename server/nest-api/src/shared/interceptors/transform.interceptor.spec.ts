import { CallHandler, ExecutionContext } from '@nestjs/common';
import { SSE_METADATA } from '@nestjs/common/constants';
import { lastValueFrom, of } from 'rxjs';
import { TransformInterceptor } from './transform.interceptor';

/**
 * `@Sse()` não pode passar pelo envelope (auditoria S12).
 *
 * Em rota SSE o Nest serializa cada `MessageEvent` como um frame `data: ...`.
 * Com o envelope o frame saía `data: {"success":true,...,"data":{...}}`, que o
 * `EventSource` do app não sabe ler. O teste prende as duas metades: rota comum
 * continua embrulhada, rota `@Sse` sai crua.
 */
function contexto(handler: () => unknown): ExecutionContext {
  return {
    getType: () => 'http',
    getHandler: () => handler,
  } as unknown as ExecutionContext;
}

function proximo(valor: unknown): CallHandler {
  return { handle: () => of(valor) } as CallHandler;
}

describe('TransformInterceptor', () => {
  const interceptor = new TransformInterceptor();

  it('embrulha resposta de rota comum', async () => {
    const comum = () => undefined;
    const saida = await lastValueFrom(interceptor.intercept(contexto(comum), proximo({ id: 1 })));

    expect(saida).toMatchObject({ success: true, data: { id: 1 } });
  });

  it('não embrulha rota @Sse', async () => {
    const sse = () => undefined;
    Reflect.defineMetadata(SSE_METADATA, true, sse);

    const evento = { data: JSON.stringify({ tipo: 'task.updated' }) };
    const saida = await lastValueFrom(interceptor.intercept(contexto(sse), proximo(evento)));

    expect(saida).toEqual(evento);
  });
});
