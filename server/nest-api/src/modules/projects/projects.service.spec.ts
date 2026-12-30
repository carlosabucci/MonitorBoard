import { prazoEmIso, situacaoDoProjeto } from './projects.service';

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

  it('o dia do prazo conta no fuso do app, não em UTC', () => {
    // Prazo em 29/12 e 21h30 de 29/12 em São Paulo: 00h30 UTC do dia 30, mas ainda é
    // o dia do prazo para quem está usando o app.
    const comPrazo = projeto('active', 40, '2026-12-29T00:00:00.000Z');
    expect(
      situacaoDoProjeto(comPrazo, { done: 1, review: 0 }, new Date('2026-12-30T00:30:00.000Z')),
    ).toBe('in_progress');
    // 00h30 de 30/12 em São Paulo: o dia do prazo passou.
    expect(
      situacaoDoProjeto(comPrazo, { done: 1, review: 0 }, new Date('2026-12-30T03:30:00.000Z')),
    ).toBe('late');
  });
});

describe('prazo do projeto (#886)', () => {
  // O prazo já saiu formatado daqui ("28 de dez.") e a tela, que formata
  // sozinha, mostrava "—" em todo projeto: ela espera um instante, não texto.
  it('devolve o instante em ISO, que é o que a tela sabe formatar', () => {
    expect(prazoEmIso(new Date('2026-12-28T00:00:00.000Z'))).toBe('2026-12-28T00:00:00.000Z');
    expect(prazoEmIso('2026-12-28T00:00:00.000Z')).toBe('2026-12-28T00:00:00.000Z');
  });

  it('sem prazo é null, não string vazia', () => {
    expect(prazoEmIso(null)).toBeNull();
  });

  it('prazo inválido vira null em vez de "Invalid Date" na tela', () => {
    expect(prazoEmIso('28 de dez.')).toBeNull();
  });
});
