import { TransactionUpdateSchema } from './finance.service';

/**
 * `PATCH` de lançamento com corpo parcial não pode devolver `category`, `tag` e
 * `tagColor` ao padrão (auditoria A1).
 */
describe('schema de lançamento do financeiro', () => {
  it('atualização parcial só traz o que veio', () => {
    const update = TransactionUpdateSchema.parse({ amount: 120.5 });

    expect(update).toEqual({ amount: 120.5 });
    expect('category' in update).toBe(false);
    expect('tag' in update).toBe(false);
    expect('tagColor' in update).toBe(false);
  });
});
