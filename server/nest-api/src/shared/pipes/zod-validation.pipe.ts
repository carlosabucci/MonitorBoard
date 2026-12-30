import { PipeTransform, ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { ZodSchema, ZodType, ZodError } from 'zod';

/**
 * Um item por campo recusado, no formato `campo: motivo`.
 *
 * A lista é a mesma na borda (`ZodValidationPipe`) e dentro do serviço (`parseInput`),
 * para o app receber o mesmo erro venha de onde vier.
 */
export function mensagensDoZod(erro: ZodError): string[] {
  return erro.issues.map(issue => {
    const campo = issue.path.length ? issue.path.join('.') : 'body';
    return `${campo}: ${issue.message}`;
  });
}

/**
 * Valida um corpo de requisição dentro do serviço e devolve o valor já transformado.
 *
 * O zod lança `ZodError`, que não é `HttpException` e virava `500` no filtro genérico:
 * corpo fora do schema é erro do cliente. Aqui a recusa vira `BadRequestException` no
 * ponto em que o corpo entra, então um `ZodError` de qualquer outra origem (validação
 * de resposta, leitura de banco) continua sendo `500`, que é o que ele significa.
 */
export function parseInput<T>(schema: ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);

  if (!result.success) {
    throw new BadRequestException(mensagensDoZod(result.error as ZodError).join('; '));
  }

  return result.data;
}

export class ZodValidationPipe implements PipeTransform {
  constructor(private schema: ZodSchema) {}

  transform(value: unknown, metadata: ArgumentMetadata) {
    if (metadata.type !== 'body') return value;

    let data = value;

    if (typeof value === 'string') {
      try {
        data = JSON.parse(value);
      } catch {
        throw new BadRequestException('JSON inválido');
      }
    }

    const result = this.schema.safeParse(data);

    if (!result.success) {
      // Mensagem única, como o `parseInput` e como o Rust: o app mostra `message`, e uma
      // lista de `campo: motivo` chegava como "a: x,b: y" na tela (item 18 do
      // `docs/contract-divergences.md`).
      throw new BadRequestException(mensagensDoZod(result.error as ZodError).join('; '));
    }

    return result.data;
  }
}