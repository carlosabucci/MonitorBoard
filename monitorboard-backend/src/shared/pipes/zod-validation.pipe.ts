import { PipeTransform, ArgumentMetadata, BadRequestException } from '@nestjs/common';
import { ZodSchema, ZodError } from 'zod';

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
      const errors = (result.error as ZodError).errors.map(e => {
        const field = e.path.length ? e.path.join('.') : 'body';
        return `${field}: ${e.message}`;
      });
      throw new BadRequestException(errors);
    }

    return result.data;
  }
}