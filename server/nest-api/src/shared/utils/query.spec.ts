import { BadRequestException } from '@nestjs/common';
import { inteiro } from './query';

describe('inteiro — parâmetro de consulta', () => {
  it('ausente ou vazio usa o padrão', () => {
    expect(inteiro(undefined, 'page', 1)).toBe(1);
    expect(inteiro('', 'page', 1)).toBe(1);
    expect(inteiro('  ', 'page', 1)).toBe(1);
  });

  it('número inteiro passa', () => {
    expect(inteiro('3', 'page', 1)).toBe(3);
    expect(inteiro(' 20 ', 'limit', 20)).toBe(20);
  });

  it('texto que não é inteiro é 400, com a frase do Rust', () => {
    expect(() => inteiro('abc', 'page', 1)).toThrow(BadRequestException);
    expect(() => inteiro('abc', 'page', 1)).toThrow('page precisa ser um número inteiro');
    expect(() => inteiro('1.5', 'limit', 20)).toThrow('limit precisa ser um número inteiro');
  });

  it('zero ou negativo abaixo do mínimo é 400, não a primeira página', () => {
    // `page=0` dava 500 no driver, porque `skip` negativo estoura (#702).
    expect(() => inteiro('0', 'page', 1, 1)).toThrow('page precisa ser no mínimo 1');
    expect(() => inteiro('-1', 'page', 1, 1)).toThrow(BadRequestException);
    expect(() => inteiro('0', 'limit', 20, 1)).toThrow('limit precisa ser no mínimo 1');
  });

  it('sem mínimo, número negativo passa como antes', () => {
    expect(inteiro('-1', 'offset', 0)).toBe(-1);
  });
});
