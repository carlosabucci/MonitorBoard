import { UpdateEventSchema } from './calendar_events.service';

/**
 * `PATCH` de evento com corpo parcial não pode devolver `color` e `type` ao
 * padrão (auditoria A1) — era o que `CreateEventSchema.partial()` fazia no Zod 4.
 */
describe('schema de evento do calendário', () => {
  it('atualização parcial só traz o que veio', () => {
    const update = UpdateEventSchema.parse({ title: 'Planejamento' });

    expect(update).toEqual({ title: 'Planejamento' });
    expect('color' in update).toBe(false);
    expect('type' in update).toBe(false);
  });
});
