import { ExecutionContext, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ObservabilityTokenGuard } from './observability-token.guard';

function contexto(headers: Record<string, string>): ExecutionContext {
  return {
    switchToHttp: () => ({ getRequest: () => ({ headers }) }),
  } as unknown as ExecutionContext;
}

describe('ObservabilityTokenGuard — rota interna fechada', () => {
  const guard = new ObservabilityTokenGuard();

  afterEach(() => {
    delete process.env.OBSERVABILITY_TOKEN;
  });

  it('sem OBSERVABILITY_TOKEN a rota não existe (404)', () => {
    delete process.env.OBSERVABILITY_TOKEN;

    expect(() => guard.canActivate(contexto({}))).toThrow(NotFoundException);
  });

  it('token errado é 401', () => {
    process.env.OBSERVABILITY_TOKEN = 'um-token-bem-comprido';

    expect(() => guard.canActivate(contexto({ 'x-metrics-token': 'outro-token-qualquer' }))).toThrow(
      UnauthorizedException,
    );
  });

  it('sem cabeçalho é 401', () => {
    process.env.OBSERVABILITY_TOKEN = 'um-token-bem-comprido';

    expect(() => guard.canActivate(contexto({}))).toThrow(UnauthorizedException);
  });

  it('aceita X-Metrics-Token', () => {
    process.env.OBSERVABILITY_TOKEN = 'um-token-bem-comprido';

    expect(guard.canActivate(contexto({ 'x-metrics-token': 'um-token-bem-comprido' }))).toBe(true);
  });

  it('aceita Authorization: Bearer', () => {
    process.env.OBSERVABILITY_TOKEN = 'um-token-bem-comprido';

    expect(guard.canActivate(contexto({ authorization: 'Bearer um-token-bem-comprido' }))).toBe(true);
  });
});
