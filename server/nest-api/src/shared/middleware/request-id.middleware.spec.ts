import { currentRequestId } from '../context/request-context';
import { requestIdMiddleware, sanitizarRequestId } from './request-id.middleware';

function montar(headers: Record<string, string> = {}) {
  const request: any = { headers };
  const response = { setHeader: jest.fn() };
  let idDentroDoNext: string | undefined;
  let chamouNext = false;

  const next = () => {
    chamouNext = true;
    idDentroDoNext = currentRequestId();
  };

  requestIdMiddleware(request, response, next);

  return { request, response, chamouNext, idDentroDoNext };
}

describe('requestIdMiddleware — correlação por requisição', () => {
  it('reaproveita o X-Request-ID de quem chamou e devolve no cabeçalho', () => {
    const { request, response, idDentroDoNext } = montar({ 'x-request-id': 'app-abc-123' });

    expect(request.requestId).toBe('app-abc-123');
    expect(response.setHeader).toHaveBeenCalledWith('X-Request-ID', 'app-abc-123');
    expect(idDentroDoNext).toBe('app-abc-123');
  });

  it('gera um id quando não veio nenhum', () => {
    const { request, idDentroDoNext } = montar();

    expect(request.requestId).toMatch(/^[0-9a-f-]{36}$/);
    expect(idDentroDoNext).toBe(request.requestId);
  });

  it('descarta caractere perigoso de cabeçalho e corta o tamanho', () => {
    const { request } = montar({ 'x-request-id': 'abc\r\nSet-Cookie: x=1' });

    expect(request.requestId).toBe('abcSet-Cookiemonster'.slice(0, 128).replace(/[^A-Za-z0-9._:-]/g, ''));
    expect(request.requestId).not.toContain('\n');
  });

  it('sanitizarRequestId aceita só o alfabeto seguro', () => {
    expect(sanitizarRequestId('a b/c\\d')).toBe('abcd');
    expect(sanitizarRequestId(undefined)).toBe('');
    expect(sanitizarRequestId('x'.repeat(200))).toHaveLength(128);
  });

  it('chama o próximo passo da cadeia', () => {
    const { chamouNext } = montar();

    expect(chamouNext).toBe(true);
  });

  it('fora da requisição não há id: o contexto não vaza entre chamadas', () => {
    montar({ 'x-request-id': 'primeira' });

    expect(currentRequestId()).toBeUndefined();
  });
});
