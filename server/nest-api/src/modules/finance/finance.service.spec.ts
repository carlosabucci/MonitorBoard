import { BadRequestException, NotFoundException } from '@nestjs/common';
import { FinanceService } from './finance.service';

/**
 * Financeiro (#168): as contas da tela contra o que o serviço promete.
 *
 * O módulo estava em ~8% de cobertura, o mais baixo do projeto, e é o que mais
 * dói quando erra: margem, folha e queima de caixa aparecem como número na
 * tela, sem ninguém conferir a conta. Os casos abaixo fixam as três decisões
 * que dão para errar em silêncio:
 *
 * - o filtro que o cliente manda vira `where` do Prisma (tipo `all` não filtra,
 *   busca é `contains` sem diferenciar maiúscula, `from`/`to` viram intervalo);
 * - paginação é `skip`/`take` de verdade, e `pages` é o teto da divisão;
 * - divisão por zero não vira `NaN` na resposta: sem receita a margem é 0, sem
 *   despesa a queima de caixa é `null`.
 *
 * O Prisma é dublado: aqui o alvo é a regra do serviço, não o SQL (esse é o
 * trabalho do job "API contra banco").
 *
 * Depois da auditoria P2, as somas vêm do banco (`groupBy`/`GROUP BY` por mês)
 * e não de um `findMany` da tabela inteira: por isso o dublê responde às
 * agregações, e há um caso que falha se a listagem de lançamentos voltar a
 * trazer a tabela toda.
 */

const dia = (iso: string) => new Date(`${iso}T12:00:00.000Z`);
const mes = (iso: string) => new Date(`${iso}T00:00:00.000Z`);

function tx(over: Record<string, any> = {}) {
  return {
    id: 't1',
    description: 'Assinatura do plano',
    amount: 1200,
    type: 'revenue',
    category: 'Receita',
    tag: 'Geral',
    tagColor: 'var(--blue)',
    status: null,
    date: dia('2026-12-05'),
    createdById: 'u1',
    createdAt: dia('2026-12-05'),
    ...over,
  };
}

/** Uma linha de `groupBy` com a soma do valor. */
const soma = (valor: number) => ({ _sum: { amount: valor } });

interface Cenario {
  porTipo?: { type: string; _sum: { amount: number | null } }[];
  despesaPorCategoria?: { category: string; _sum: { amount: number | null } }[];
  categorias?: { category: string }[];
  porMes?: { mes: Date; tipo: string; total: number }[];
  recentes?: any[];
  usuarios?: any[];
}

function montar(cenario: Cenario = {}) {
  const prisma = {
    financeTransaction: {
      groupBy: jest.fn().mockImplementation((args: any) => {
        if (args.by.includes('type')) return Promise.resolve(cenario.porTipo ?? []);
        if (args.orderBy) return Promise.resolve(cenario.categorias ?? []);
        return Promise.resolve(cenario.despesaPorCategoria ?? []);
      }),
      findMany: jest.fn().mockResolvedValue(cenario.recentes ?? []),
      count: jest.fn().mockResolvedValue((cenario.recentes ?? []).length),
      findUnique: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockImplementation(({ data }: any) => ({ ...tx(), ...data })),
      update: jest.fn().mockImplementation(({ data }: any) => ({ ...tx(), ...data })),
      delete: jest.fn().mockResolvedValue({}),
    },
    $queryRaw: jest.fn().mockResolvedValue(cenario.porMes ?? []),
    user: { findMany: jest.fn().mockResolvedValue(cenario.usuarios ?? []) },
  };
  return { service: new FinanceService(prisma as never, { emit: jest.fn() } as never), prisma };
}

describe('FinanceService', () => {
  describe('visão geral', () => {
    it('soma receita e despesa e calcula margem, ARR e quebra por categoria', async () => {
      const { service } = montar({
        porTipo: [
          { type: 'revenue', ...soma(1500) },
          { type: 'expense', ...soma(600) },
        ],
        despesaPorCategoria: [
          { category: 'Infra', ...soma(500) },
          { category: 'Marketing', ...soma(100) },
        ],
      });

      const visao = await service.getOverview();

      expect(visao.kpis).toEqual({
        mrr: 1500,
        arr: 18000,
        expenses: 600,
        profit: 900,
        profitMargin: 60,
      });
      // Ordenado do maior para o menor, com a fatia de cada categoria na despesa.
      expect(visao.byCategory).toEqual([
        { category: 'Infra', val: 500, pct: 83 },
        { category: 'Marketing', val: 100, pct: 17 },
      ]);
    });

    it('sem receita não divide por zero: margem e percentuais ficam em 0', async () => {
      const { service } = montar({
        porTipo: [{ type: 'expense', ...soma(400) }],
        despesaPorCategoria: [{ category: 'Infra', ...soma(400) }],
      });

      const visao = await service.getOverview();

      expect(visao.kpis.profitMargin).toBe(0);
      expect(visao.kpis.profit).toBe(-400);
      expect(visao.byCategory).toEqual([{ category: 'Infra', val: 400, pct: 100 }]);
    });

    it('traz no máximo 20 transações, já formatadas para a tela', async () => {
      const { service, prisma } = montar({ recentes: [tx()] });

      const visao = await service.getOverview();

      // O teto agora é do banco: o `take` da consulta, não um `slice` em memória.
      expect(prisma.financeTransaction.findMany.mock.calls[0][0]).toMatchObject({ take: 20 });
      expect(visao.transactions[0]).toMatchObject({
        id: 't1',
        amount: 1200,
        val: expect.stringMatching(/^\+R\$ /),
        status: null,
        rawDate: dia('2026-12-05').toISOString(),
      });
    });

    it('a visão geral não lê a tabela inteira: nenhuma consulta sem teto', async () => {
      const { service, prisma } = montar();

      await service.getOverview();

      const consultas = prisma.financeTransaction.findMany.mock.calls;
      expect(consultas).toHaveLength(1);
      expect(consultas[0][0].take).toBeGreaterThan(0);
      expect(consultas[0][0].select).toBeUndefined();
      // E as somas vão para o banco, uma por tipo e outra por categoria de despesa.
      expect(prisma.financeTransaction.groupBy).toHaveBeenCalledTimes(2);
    });

    it('despesa sai com sinal de menos, não com sinal de mais', async () => {
      const { service } = montar({ recentes: [tx({ amount: 900, type: 'expense' })] });

      const visao = await service.getOverview();

      expect(visao.transactions[0].val).toMatch(/^−R\$ /);
    });
  });

  describe('lista de transações', () => {
    it('tipo "all" não vira filtro e a paginação é skip/take de verdade', async () => {
      const { service, prisma } = montar();

      const pagina = await service.getTransactions({ type: 'all', page: '3', limit: '5' });

      const consulta = prisma.financeTransaction.findMany.mock.calls[0][0];
      expect(consulta.where).toEqual({});
      expect(consulta.skip).toBe(10);
      expect(consulta.take).toBe(5);
      expect(pagina).toMatchObject({ total: 0, page: 3, limit: 5, pages: 0 });
    });

    it('categoria e busca são contains sem diferenciar maiúscula, e o período vira intervalo de data', async () => {
      const { service, prisma } = montar();

      await service.getTransactions({
        category: 'infra',
        search: 'servidor',
        from: '2026-11-01',
        to: '2026-11-30',
      });

      const where = prisma.financeTransaction.findMany.mock.calls[0][0].where;
      expect(where.category).toEqual({ contains: 'infra', mode: 'insensitive' });
      expect(where.description).toEqual({ contains: 'servidor', mode: 'insensitive' });
      expect(where.date.gte).toEqual(new Date('2026-11-01'));
      expect(where.date.lte).toEqual(new Date('2026-11-30'));
      expect(where.type).toBeUndefined();
    });

    it('pages é o teto da divisão: 21 itens em páginas de 20 dão 2 páginas', async () => {
      const { service, prisma } = montar();
      prisma.financeTransaction.count.mockResolvedValue(21);

      const pagina = await service.getTransactions({});

      expect(pagina.pages).toBe(2);
      expect(pagina.page).toBe(1);
    });

    it('recusa página 0 e limite acima de 100', async () => {
      const { service } = montar();

      await expect(service.getTransactions({ page: '0' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(service.getTransactions({ limit: '101' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
    });
  });

  describe('criar, editar e remover', () => {
    it('cria com o padrão do schema e carimba quem criou', async () => {
      const { service, prisma } = montar();

      await service.createTransaction({ description: 'Curso', amount: 250, type: 'expense' }, 'u9');

      const dados = prisma.financeTransaction.create.mock.calls[0][0].data;
      expect(dados).toMatchObject({
        description: 'Curso',
        amount: 250,
        type: 'expense',
        category: 'Geral',
        tag: 'Geral',
        createdById: 'u9',
      });
      expect(dados.date).toBeInstanceOf(Date);
    });

    it('recusa valor zero ou negativo, descrição vazia e tipo que não existe', async () => {
      const { service, prisma } = montar();

      const invalido = (dto: Record<string, unknown>) =>
        expect(service.createTransaction(dto, 'u1')).rejects.toBeInstanceOf(BadRequestException);

      await invalido({ description: 'Zero', amount: 0, type: 'revenue' });
      await invalido({ description: '', amount: 10, type: 'revenue' });
      await invalido({ description: 'Tipo', amount: 10, type: 'doacao' });
      expect(prisma.financeTransaction.create).not.toHaveBeenCalled();
    });

    it('editar transação que não existe é 404, e não um update vazio', async () => {
      const { service, prisma } = montar();

      await expect(service.updateTransaction('nada', { amount: 10 })).rejects.toBeInstanceOf(
        NotFoundException,
      );
      expect(prisma.financeTransaction.update).not.toHaveBeenCalled();
    });

    it('editar manda só o que veio no corpo', async () => {
      const { service, prisma } = montar();
      prisma.financeTransaction.findUnique.mockResolvedValue(tx());

      await service.updateTransaction('t1', { amount: 999 });

      expect(prisma.financeTransaction.update.mock.calls[0][0]).toMatchObject({
        where: { id: 't1' },
        data: { amount: 999 },
      });
    });

    it('remover que não existe é 404; remover que existe devolve a mensagem', async () => {
      const { service, prisma } = montar();

      await expect(service.deleteTransaction('nada')).rejects.toBeInstanceOf(NotFoundException);
      expect(prisma.financeTransaction.delete).not.toHaveBeenCalled();

      prisma.financeTransaction.findUnique.mockResolvedValue(tx());
      await expect(service.deleteTransaction('t1')).resolves.toEqual({
        message: 'Transação removida com sucesso',
      });
    });
  });

  describe('tendência e categorias', () => {
    it('agrupa por mês, corta os meses pedidos e calcula a margem do mês', async () => {
      const { service } = montar({
        porMes: [
          { mes: mes('2026-10-01'), tipo: 'revenue', total: 1000 },
          { mes: mes('2026-10-01'), tipo: 'expense', total: 400 },
          { mes: mes('2026-11-01'), tipo: 'revenue', total: 2000 },
          { mes: mes('2026-11-01'), tipo: 'expense', total: 500 },
        ],
      });

      const tendencia = await service.getMonthlyTrend(1);

      expect(tendencia).toHaveLength(1);
      expect(tendencia[0]).toMatchObject({ revenue: 2000, expenses: 500, profit: 1500, margin: 75 });
    });

    it('a tendência pede os meses somados ao banco, não os lançamentos', async () => {
      const { service, prisma } = montar({ porMes: [] });

      await service.getMonthlyTrend(6);

      expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
      expect(prisma.financeTransaction.findMany).not.toHaveBeenCalled();
    });

    it('meses vêm em ordem cronológica e o rótulo é o que a tela desenha', async () => {
      const { service } = montar({
        porMes: [
          { mes: mes('2026-11-01'), tipo: 'revenue', total: 300 },
          { mes: mes('2026-10-01'), tipo: 'revenue', total: 100 },
          { mes: mes('2026-12-01'), tipo: 'revenue', total: 200 },
        ],
      });

      const tendencia = await service.getMonthlyTrend(6);

      expect(tendencia.map(p => p.revenue)).toEqual([100, 300, 200]);
      expect(tendencia[0].month).toBe(
        mes('2026-10-01').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
      );
    });

    it('quebra de despesa pede só despesa ao banco e ordena do maior para o menor', async () => {
      const { service, prisma } = montar({
        despesaPorCategoria: [
          { category: 'Infra', ...soma(250) },
          { category: 'Marketing', ...soma(750) },
        ],
      });

      const quebra = await service.getExpenseBreakdown();

      expect(prisma.financeTransaction.groupBy.mock.calls[0][0]).toMatchObject({
        by: ['category'],
        where: { type: 'expense' },
      });
      expect(quebra).toEqual([
        { category: 'Marketing', val: 750, pct: 75 },
        { category: 'Infra', val: 250, pct: 25 },
      ]);
    });

    it('sem despesa nenhuma a quebra é vazia, sem NaN', async () => {
      const { service } = montar({ despesaPorCategoria: [] });

      await expect(service.getExpenseBreakdown()).resolves.toEqual([]);
    });

    it('lista as categorias que o banco devolveu, na ordem', async () => {
      const { service, prisma } = montar({
        categorias: [{ category: 'Infra' }, { category: 'Marketing' }],
      });

      await expect(service.getCategories()).resolves.toEqual(['Infra', 'Marketing']);
      expect(prisma.financeTransaction.groupBy.mock.calls[0][0]).toMatchObject({
        by: ['category'],
        orderBy: { category: 'asc' },
      });
    });
  });

  describe('folha e saúde', () => {
    const pessoa = (over: Record<string, any> = {}) => ({
      id: 'u1',
      name: 'Ana',
      initials: 'AB',
      dept: 'Design',
      roleName: 'senior_designer',
      avatarGradient: 'g',
      createdAt: dia('2025-03-01'),
      ...over,
    });

    it('comissão só para quem vende: finance, recruiter e senior_pm', async () => {
      const { service } = montar({
        usuarios: [pessoa({ id: 'u1', roleName: 'finance' }), pessoa({ id: 'u2', roleName: 'employee' })],
      });

      const folha = await service.getTeamPayroll();

      expect(folha.members[0].commission).toBeGreaterThan(0);
      expect(folha.members[1].commission).toBe(0);
      // Custo total é salário + bônus + comissão + benefícios, não só o salário.
      for (const membro of folha.members) {
        expect(membro.totalCost).toBe(
          membro.salary + membro.bonus + membro.commission + membro.benefits,
        );
      }
      expect(folha.summary.headcount).toBe(2);
    });

    it('centro de custo sai do departamento e a data de contratação é só o dia', async () => {
      const { service } = montar({ usuarios: [pessoa({ dept: 'Financeiro' })] });

      const folha = await service.getTeamPayroll();

      expect(folha.members[0].costCenter).toBe('FIN-001');
      expect(folha.members[0].hireDate).toBe('2025-03-01');
    });

    it('folha sem ninguém não divide por zero', async () => {
      const { service } = montar({ usuarios: [] });

      const folha = await service.getTeamPayroll();

      expect(folha.members).toEqual([]);
      expect(folha.summary).toMatchObject({ totalPayroll: 0, avgSalary: 0, headcount: 0 });
    });

    it('sem despesa a queima de caixa é null; com despesa vira meses de fôlego', async () => {
      const semDespesa = await montar({
        porTipo: [{ type: 'revenue', ...soma(1000) }],
      }).service.getHealthStats();
      expect(semDespesa.runway).toBeNull();
      expect(semDespesa.costPerEmployee).toBe(0);

      const comDespesa = await montar({
        porTipo: [
          { type: 'revenue', ...soma(5000) },
          { type: 'expense', ...soma(35000) },
        ],
      }).service.getHealthStats();
      // 420000 / 35000 * 12 = 144.0
      expect(comDespesa.runway).toBe(144);
      expect(comDespesa.margin).toBe(-600);
    });

    it('a saúde soma uma vez só e reaproveita o total na folha', async () => {
      const { service, prisma } = montar({
        porTipo: [
          { type: 'revenue', ...soma(1000) },
          { type: 'expense', ...soma(500) },
        ],
      });

      await service.getHealthStats();

      expect(prisma.financeTransaction.groupBy).toHaveBeenCalledTimes(1);
      expect(prisma.financeTransaction.findMany).not.toHaveBeenCalled();
    });

    it('o score de saúde fica entre 0 e 100 mesmo com prejuízo grande', async () => {
      const { service } = montar({
        porTipo: [
          { type: 'revenue', ...soma(100) },
          { type: 'expense', ...soma(9000) },
        ],
      });

      const saude = await service.getHealthStats();

      expect(saude.healthScore).toBeGreaterThanOrEqual(0);
      expect(saude.healthScore).toBeLessThanOrEqual(100);
    });
  });
});

/**
 * O financeiro publica a mudança por permissão (ADR 0016).
 *
 * A tela é fechada por `view:finance_reports`; o evento usa a mesma permissão,
 * então a audiência do stream é exatamente a de quem pode abrir a tela.
 */
describe('FinanceService publica a mudança', () => {
  function montar() {
    const prisma = {
      financeTransaction: {
        findUnique: jest.fn().mockResolvedValue({ id: 't1' }),
        create: jest.fn().mockResolvedValue(tx()),
        update: jest.fn().mockResolvedValue(tx()),
        delete: jest.fn().mockResolvedValue({}),
      },
    };
    const events = { emit: jest.fn().mockReturnValue(true) };
    const service = new FinanceService(prisma as never, events as never);
    return { prisma, events, service };
  }

  const lancamento = {
    description: 'Assinatura do plano',
    amount: 1200,
    type: 'revenue' as const,
    category: 'Receita',
    date: '2026-12-05',
  };

  it('lançamento novo avisa quem tem `view:finance_reports`', async () => {
    const m = montar();

    await m.service.createTransaction(lancamento, 'u1');

    expect(m.events.emit).toHaveBeenCalledWith(
      'finance.changed',
      { permissoes: ['view:finance_reports'] },
      ['t1'],
    );
  });

  it('apagar lançamento também avisa', async () => {
    const m = montar();

    await m.service.deleteTransaction('t1');

    expect(m.events.emit).toHaveBeenCalledWith(
      'finance.changed',
      { permissoes: ['view:finance_reports'] },
      ['t1'],
    );
  });
});
