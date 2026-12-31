import { CreateTaskSchema, UpdateTaskSchema } from './tasks.service';

/**
 * `PATCH /tasks/:id` com corpo parcial não pode gravar os padrões da criação
 * (auditoria A1).
 *
 * No Zod 4 o `.partial()` mantém os `.default()` ligados, então o app mandando
 * só `{ done: true }` no toggle concluía a tarefa e, junto, apagava a prioridade
 * e a tag dela. O teste prende as duas metades: criação ainda nasce com padrão,
 * atualização não inventa campo nenhum.
 */
describe('schema de tarefa', () => {
  it('criação preenche os padrões', () => {
    const nova = CreateTaskSchema.parse({ title: 'Revisar contrato' });

    expect(nova).toMatchObject({ tag: 'Geral', tagClass: 'tag-default', priority: 'medium' });
  });

  it('atualização parcial não devolve os campos que não vieram', () => {
    const update = UpdateTaskSchema.parse({ done: true });

    expect(update).toEqual({ done: true });
    expect('tag' in update).toBe(false);
    expect('tagClass' in update).toBe(false);
    expect('priority' in update).toBe(false);
  });

  it('atualização com campo explícito mantém o valor mandado', () => {
    const update = UpdateTaskSchema.parse({ priority: 'high', tag: 'Financeiro' });

    expect(update).toEqual({ priority: 'high', tag: 'Financeiro' });
  });
});
