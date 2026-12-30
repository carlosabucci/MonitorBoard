import { ehCorpoGrandeDemais, limiteEmBytes, limiteLegivel, responderCorpoGrandeDemais } from './body-limits';

describe('limite de corpo (#838)', () => {
  it('entende as unidades que aparecem em configuração', () => {
    expect(limiteEmBytes('1mb')).toBe(1024 * 1024);
    expect(limiteEmBytes('512kb')).toBe(512 * 1024);
    expect(limiteEmBytes('1048576')).toBe(1048576);
    expect(limiteEmBytes('2.5mb')).toBe(Math.round(2.5 * 1024 * 1024));
  });

  it('cai no padrão quando o valor está vazio', () => {
    expect(limiteEmBytes('')).toBe(1024 * 1024);
    expect(limiteEmBytes(undefined)).toBe(1024 * 1024);
  });

  it('devolve null em valor inválido, em vez de 0 ou NaN', () => {
    expect(limiteEmBytes('muito')).toBeNull();
    expect(limiteEmBytes('10 terabytes')).toBeNull();
  });

  it('escreve o limite em unidade legível', () => {
    expect(limiteLegivel(1024 * 1024)).toBe('1,0 MB');
    expect(limiteLegivel(512 * 1024)).toBe('512 kB');
    expect(limiteLegivel(900)).toBe('900 B');
  });

  it('reconhece o erro do body-parser', () => {
    expect(ehCorpoGrandeDemais({ type: 'entity.too.large' })).toBe(true);
    expect(ehCorpoGrandeDemais({ status: 413 })).toBe(true);
    expect(ehCorpoGrandeDemais(new Error('outra coisa'))).toBe(false);
    expect(ehCorpoGrandeDemais(null)).toBe(false);
  });

  it('responde 413 no formato de erro da API', () => {
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const proximo = jest.fn();

    responderCorpoGrandeDemais(1024 * 1024)({ type: 'entity.too.large' }, { url: '/api/v1/tasks', requestId: 'req-1' } as never, res as never, proximo);

    expect(res.status).toHaveBeenCalledWith(413);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 413,
        error: 'Payload Too Large',
        message: expect.stringContaining('1,0 MB'),
        requestId: 'req-1',
      }),
    );
    expect(proximo).not.toHaveBeenCalled();
  });

  it('deixa passar erro que não é de tamanho', () => {
    const res = { status: jest.fn(), json: jest.fn() };
    const proximo = jest.fn();
    const erro = new Error('qualquer');

    responderCorpoGrandeDemais(1024)(erro, {} as never, res as never, proximo);

    expect(proximo).toHaveBeenCalledWith(erro);
    expect(res.status).not.toHaveBeenCalled();
  });
});
