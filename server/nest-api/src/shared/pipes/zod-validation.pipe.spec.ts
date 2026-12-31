import { BadRequestException, type ArgumentMetadata } from '@nestjs/common';
import { z } from 'zod';
import { parseInput, ZodValidationPipe } from './zod-validation.pipe';

describe('parseInput — corpo de requisição dentro do serviço', () => {
  it('corpo fora do schema vira 400, não 500', () => {
    const schema = z.object({ title: z.string() }).strict();

    expect(() => parseInput(schema, { title: 'x', assigneeIds: [] })).toThrow(BadRequestException);
  });

  it('a mensagem traz campo e motivo, um por campo recusado', () => {
    const schema = z.object({ title: z.string().min(3), description: z.string().min(10) });

    let mensagem = '';
    try {
      parseInput(schema, { title: 'ab', description: 'curto' });
    } catch (erro) {
      const resposta = (erro as BadRequestException).getResponse() as { message: string };
      mensagem = resposta.message;
    }

    expect(typeof mensagem).toBe('string');
    expect(mensagem).toContain('title: ');
    expect(mensagem).toContain('description: ');
    expect(mensagem).toContain('; ');
  });

  it('corpo válido volta transformado pelo schema', () => {
    const schema = z.object({ title: z.string().trim().transform(v => v.toUpperCase()) });

    expect(parseInput(schema, { title: ' revisar ' })).toEqual({ title: 'REVISAR' });
  });
});

describe('ZodValidationPipe — borda', () => {
  const metadata = { type: 'body' } as unknown as ArgumentMetadata;

  it('recusa na borda com campo: motivo numa mensagem só', () => {
    const pipe = new ZodValidationPipe(z.object({ email: z.string().email() }));

    let mensagem = '';
    try {
      pipe.transform({ email: 'nao-e-email' }, metadata);
    } catch (erro) {
      mensagem = ((erro as BadRequestException).getResponse() as { message: string }).message;
    }

    expect(typeof mensagem).toBe('string');
    expect(mensagem).toContain('email: ');
  });

  it('JSON quebrado responde JSON inválido', () => {
    const pipe = new ZodValidationPipe(z.object({ email: z.string() }));

    expect(() => pipe.transform('{nao-e-json', metadata)).toThrow('JSON inválido');
  });

  it('deixa passar o que não é corpo', () => {
    const pipe = new ZodValidationPipe(z.object({ email: z.string() }));

    expect(pipe.transform({ qualquer: 1 }, { type: 'query' })).toEqual({ qualquer: 1 });
  });
});
