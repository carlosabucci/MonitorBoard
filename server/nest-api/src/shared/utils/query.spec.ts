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
});
