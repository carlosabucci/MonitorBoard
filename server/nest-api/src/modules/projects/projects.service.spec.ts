import { situacaoDoProjeto } from './projects.service';

/**
 * A situação do cartão é derivada, e a ordem das regras é o contrato: ela é a
 * mesma da API em Rust (`Project::situation`). Um teste por regra, do mais forte
 * para o mais fraco.
 */
const projeto = (
  status: string,
  progress: number,
  deadline: string | null = '2026-12-20T00:00:00.000Z',
) => ({ status, progress, deadline });

const AGORA = new Date('2026-12-30T10:00:00.000Z');

describe('situacaoDoProjeto', () => {
  it('prazo vencido vira late', () => {
    expect(situacaoDoProjeto(projeto('active', 40), { done: 1, review: 0 }, AGORA)).toBe('late');
  });

  it('concluído ganha do prazo', () => {
    expect(situacaoDoProjeto(projeto('completed', 100), { done: 3, review: 0 }, AGORA)).toBe('done');
    expect(situacaoDoProjeto(projeto('active', 100), { done: 3, review: 0 }, AGORA)).toBe('done');
  });

  it('revisão ganha de andamento', () => {
    const cedo = new Date('2026-12-01T10:00:00.000Z');
    expect(situacaoDoProjeto(projeto('active', 40), { done: 1, review: 2 }, cedo)).toBe('in_review');
    expect(situacaoDoProjeto(projeto('active', 40), { done: 1, review: 0 }, cedo)).toBe('in_progress');
    expect(situacaoDoProjeto(projeto('planning', 0), { done: 0, review: 0 }, cedo)).toBe('todo');
  });

  it('pausado e cancelado não viram atrasado', () => {
    expect(situacaoDoProjeto(projeto('on_hold', 10), { done: 1, review: 0 }, AGORA)).toBe('paused');
    expect(situacaoDoProjeto(projeto('cancelled', 10), { done: 1, review: 0 }, AGORA)).toBe('cancelled');
  });

  it('o dia do prazo é comparado em UTC, sem a hora', () => {
    // 30/12 23:00 UTC ainda é o dia do prazo: não venceu.
    expect(
      situacaoDoProjeto(projeto('active', 40, '2026-12-30T23:00:00.000Z'), { done: 0, review: 0 }, AGORA),
    ).toBe('in_progress');
  });
});
