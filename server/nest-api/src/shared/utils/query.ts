import { BadRequestException } from '@nestjs/common';

/**
 * Lê um parâmetro de consulta que precisa ser inteiro.
 *
 * Ausente ou vazio usa o padrão; texto que não é inteiro é `400` com a mesma frase do
 * Rust (`page precisa ser um número inteiro`), porque erro de cliente é `400` e não
 * "página 1" silenciosa: `+page` de `abc` vira `NaN`, e `NaN || 1` devolvia a primeira
 * página como se o pedido tivesse sido entendido.
 */
export function inteiro(valor: string | undefined, nome: string, padrao: number, minimo?: number): number {
  const bruto = (valor ?? '').trim();
  if (bruto === '') return padrao;

  const numero = Number(bruto);
  if (!Number.isInteger(numero)) {
    throw new BadRequestException(`${nome} precisa ser um número inteiro`);
  }
  // `page=0` e `page=-1` são erro do cliente, não "primeira página": o banco
  // devolvia 500 porque `skip` negativo estoura no driver (#702).
  if (minimo !== undefined && numero < minimo) {
    throw new BadRequestException(`${nome} precisa ser no mínimo ${minimo}`);
  }

  return numero;
}
