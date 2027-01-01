import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, type FinanceTransaction } from '@prisma/client';
import { PrismaService } from '../../config/prisma.module';
import { EventsBusService } from '../events/events.service';
import { z } from 'zod';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';

// ─── TIPOS DAS AGREGAÇÕES ─────────────────────────────────────────────────────

/** Quantos lançamentos recentes a visão geral devolve (a tela mostra 20). */
const RECENTES = 20;

/** Uma linha de `GROUP BY type` / `GROUP BY category` com a soma dos valores. */
type SomaPorTipo = { type: string; _sum: { amount: Prisma.Decimal | null } };
type SomaPorCategoria = { category: string; _sum: { amount: Prisma.Decimal | null } };
/** Uma linha do `GROUP BY` por mês: o mês, o tipo e a soma dos valores. */
type SomaPorMes = { mes: Date; tipo: string; total: Prisma.Decimal | string | number };

// ─── VALIDATION SCHEMAS ───────────────────────────────────────────────────────

/** Campos do lançamento sem padrão: o padrão fica só na criação (auditoria A1). */
const camposDoLancamento = {
  description: z.string().min(1).max(500),
  amount:      z.number().positive(),
  type:        z.enum(['revenue', 'expense', 'transfer']),
  category:    z.string(),
  tag:         z.string(),
  tagColor:    z.string(),
  // Estado do pagamento: "paid" (pago) ou "pending" (a pagar). Opcional, como no Rust.
  status:      z.enum(['paid','pending']).optional(),
  date:        z.coerce.date().optional(),
};

const TransactionSchema = z.object({
  ...camposDoLancamento,
  category: camposDoLancamento.category.default('Geral'),
  tag:      camposDoLancamento.tag.default('Geral'),
  tagColor: camposDoLancamento.tagColor.default('var(--blue)'),
});

// O PATCH não herda os `.default()` da criação: no Zod 4 o `.partial()` os
// mantém ligados, e todo update gravava `category`, `tag` e `tagColor` no padrão
// (auditoria A1).
export const TransactionUpdateSchema = z.object(camposDoLancamento).partial();

const TransactionFilterSchema = z.object({
  type:     z.enum(['revenue', 'expense', 'transfer', 'all']).optional(),
  category: z.string().optional(),
  search:   z.string().optional(),
  from:     z.string().optional(),  // ISO date
  to:       z.string().optional(),  // ISO date
  page:     z.number().int().min(1).default(1),
  limit:    z.number().int().min(1).max(100).default(20),
});

// ─── HELPERS ──────────────────────────────────────────────────────────────────

function fmtVal(amount: number, type: string) {
  const n = amount.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  return type === 'revenue' ? `+R$ ${n}` : `−R$ ${n}`;
}

function fmtDate(d: Date) {
  return d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

// ─── SERVICE ──────────────────────────────────────────────────────────────────

@Injectable()
export class FinanceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsBusService,
  ) {}

  /**
   * Financeiro é o único recurso cujo acesso é por permissão, não por cargo: o
   * evento usa a mesma permissão que o controller exige (ADR 0016), então quem
   * recebe a mudança é exatamente quem pode abrir a tela.
   */
  private avisarFinanceiro(id: string): void {
    this.events.emit('finance.changed', { permissoes: ['view:finance_reports'] }, [id]);
  }

  // ── OVERVIEW (KPIs + recent transactions + breakdown) ──────────────────────
  async getOverview() {
    // Quatro consultas agregadas em vez de um `findMany` da tabela inteira
    // (auditoria P2): com 50k lançamentos a tela abria em 2.177 ms e trazia
    // 15,3 MB do banco para montar 7 kB de resposta. Agora o banco soma
    // (GROUP BY) e só os 20 últimos lançamentos vêm inteiros.
    const [porTipo, porCategoria, porMes, recentes] = await Promise.all([
      this.prisma.financeTransaction.groupBy({ by: ['type'], _sum: { amount: true } }),
      this.prisma.financeTransaction.groupBy({
        by:     ['category'],
        where:  { type: 'expense' },
        _sum:   { amount: true },
      }),
      this._somaPorMes(),
      this.prisma.financeTransaction.findMany({
        orderBy: { date: 'desc' },
        take:    RECENTES,
      }),
    ]);

    const { revenue, expenses } = this._totaisPorTipo(porTipo);
    const profit = revenue - expenses;
    const mrr    = revenue;

    return {
      kpis: {
        mrr:          Math.round(mrr),
        arr:          Math.round(mrr * 12),
        expenses:     Math.round(expenses),
        profit:       Math.round(profit),
        profitMargin: revenue > 0 ? Math.round((profit / revenue) * 100) : 0,
      },
      trend:        this._montarTendencia(porMes, 6),
      transactions: recentes.map(t => this._formatTx(t)),
      byCategory:   this._montarBreakdown(porCategoria, expenses),
    };
  }

  // ── TRANSACTIONS (paginated + filtered) ────────────────────────────────────
  async getTransactions(rawFilter: Record<string, any>) {
    const f = parseInput(TransactionFilterSchema, {
      ...rawFilter,
      page:  rawFilter.page  ? +rawFilter.page  : 1,
      limit: rawFilter.limit ? +rawFilter.limit : 20,
    });

    const where: Prisma.FinanceTransactionWhereInput = {};
    if (f.type && f.type !== 'all') where.type = f.type;
    if (f.category) where.category = { contains: f.category, mode: 'insensitive' };
    if (f.search)   where.description = { contains: f.search, mode: 'insensitive' };
    if (f.from || f.to) {
      where.date = {};
      if (f.from) where.date.gte = new Date(f.from);
      if (f.to)   where.date.lte = new Date(f.to);
    }

    const skip = (f.page - 1) * f.limit;
    const [data, total] = await Promise.all([
      this.prisma.financeTransaction.findMany({
        where, skip, take: f.limit, orderBy: { date: 'desc' },
      }),
      this.prisma.financeTransaction.count({ where }),
    ]);

    return {
      data:  data.map(t => this._formatTx(t)),
      total,
      page:  f.page,
      limit: f.limit,
      pages: Math.ceil(total / f.limit),
    };
  }

  // ── CREATE TRANSACTION ─────────────────────────────────────────────────────
  async createTransaction(dto: unknown, createdById: string) {
    const data = parseInput(TransactionSchema, dto);
    const tx = await this.prisma.financeTransaction.create({
      data: {
        ...data,
        date: data.date ?? new Date(),
        createdById,
      },
    });
    this.avisarFinanceiro(tx.id);
    return this._formatTx(tx);
  }

  // ── UPDATE TRANSACTION ─────────────────────────────────────────────────────
  async updateTransaction(id: string, dto: unknown) {
    const existing = await this.prisma.financeTransaction.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Transação não encontrada');

    const data = parseInput(TransactionUpdateSchema, dto);
    const tx = await this.prisma.financeTransaction.update({
      where: { id },
      data:  { ...data, ...(data.date ? { date: data.date } : {}) },
    });
    this.avisarFinanceiro(tx.id);
    return this._formatTx(tx);
  }

  // ── DELETE TRANSACTION ─────────────────────────────────────────────────────
  async deleteTransaction(id: string) {
    const existing = await this.prisma.financeTransaction.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Transação não encontrada');
    await this.prisma.financeTransaction.delete({ where: { id } });
    this.avisarFinanceiro(id);
    return { message: 'Transação removida com sucesso' };
  }

  // ── MONTHLY TREND (standalone endpoint) ───────────────────────────────────
  async getMonthlyTrend(months = 6) {
    return this._montarTendencia(await this._somaPorMes(), months);
  }

  // ── EXPENSE BREAKDOWN ─────────────────────────────────────────────────────
  async getExpenseBreakdown() {
    const porCategoria = await this.prisma.financeTransaction.groupBy({
      by:    ['category'],
      where: { type: 'expense' },
      _sum:  { amount: true },
    });
    const total = porCategoria.reduce((s, l) => s + Number(l._sum.amount ?? 0), 0);
    return this._montarBreakdown(porCategoria, total);
  }

  // ── TEAM PAYROLL (from User table) ─────────────────────────────────────────
  async getTeamPayroll(receitaConhecida?: number) {
    const users = await this.prisma.user.findMany({
      where: { accountStatus: 'active' },
      select: {
        id: true, name: true, initials: true, dept: true,
        roleName: true, avatarGradient: true, createdAt: true,
      },
    });

    // In a real system you'd have a Salary table.
    // We compute a deterministic pseudo-salary from the user id for demo parity
    // until a Salary model is added to the schema.
    const members = users.map(u => {
      const seed = u.id.charCodeAt(0) + u.id.charCodeAt(1);
      const baseSalaries: Record<string, number> = {
        owner: 30000, admin: 20000, manager: 18000, tech_lead: 20000,
        senior_dev: 18000, senior_designer: 15000, senior_pm: 16000,
        hr: 13000, recruiter: 10000, finance: 12000, legal: 14000,
        devops: 15000, data_analyst: 12000, qa_engineer: 11000,
        team_lead: 14000, employee: 8000, junior_dev: 7000,
        junior_designer: 6500, junior_pm: 7000, intern: 3000, pending: 0,
      };
      const salary   = (baseSalaries[u.roleName] ?? 8000) + (seed % 2000);
      const bonus    = Math.round(salary * 0.15 + (seed % 1000));
      const commission = ['finance', 'recruiter', 'senior_pm'].includes(u.roleName)
        ? Math.round(salary * 0.3) : 0;
      const benefits = Math.round(salary * 0.12);
      const performance = 70 + (seed % 25);

      return {
        id:            u.id,
        name:          u.name,
        initials:      u.initials,
        avatarGradient:u.avatarGradient,
        dept:          u.dept,
        role:          u.roleName,
        salary,
        bonus,
        commission,
        benefits,
        status:        'active' as const,
        performance,
        hireDate:      u.createdAt.toISOString().slice(0, 10),
        costCenter:    u.dept.slice(0, 3).toUpperCase() + '-001',
        totalCost:     salary + bonus + commission + benefits,
      };
    });

    const totalPayroll = members.reduce((s, m) => s + m.totalCost, 0);
    const avgPerformance = members.length > 0
      ? Math.round(members.reduce((s, m) => s + m.performance, 0) / members.length)
      : 0;

    // Receita somada no banco: a folha só precisa do total, não dos lançamentos
    // (auditoria P2). Quem já tem o total em mãos passa por parâmetro.
    const revenue = receitaConhecida ?? (await this._somasPorTipo()).revenue;

    return {
      members,
      summary: {
        totalPayroll,
        avgSalary:       members.length > 0 ? Math.round(members.reduce((s, m) => s + m.salary, 0) / members.length) : 0,
        avgPerformance,
        payrollPctRevenue: revenue > 0 ? Math.round((totalPayroll / revenue) * 100) : 0,
        headcount:       members.length,
      },
    };
  }

  // ── SUMMARY STATS FOR HEALTH CARDS ────────────────────────────────────────
  async getHealthStats() {
    // Duas somas no banco em vez de dois scans da tabela (o overview e a saúde
    // liam a tabela inteira cada um; `health()` lia duas vezes — auditoria P2).
    const { revenue, expenses } = await this._somasPorTipo();
    const teamData = await this.getTeamPayroll(revenue);

    const profit = revenue - expenses;
    const margin = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;

    // Simple health score: margin + low payroll pct + positive trend
    const healthScore = Math.min(100, Math.max(0, Math.round(
      (margin / 30) * 40 +                            // margin weight
      ((100 - teamData.summary.payrollPctRevenue) / 100) * 30 +  // payroll efficiency
      30                                               // baseline
    )));

    return {
      revenue:   Math.round(revenue),
      expenses:  Math.round(expenses),
      profit:    Math.round(profit),
      margin,
      costPerEmployee: teamData.summary.headcount > 0
        ? Math.round(teamData.summary.totalPayroll / teamData.summary.headcount)
        : 0,
      headcount: teamData.summary.headcount,
      healthScore,
      runway: expenses > 0 ? +(420000 / expenses * 12).toFixed(1) : null, // demo cash / monthly burn
    };
  }

  // ── CATEGORIES list ────────────────────────────────────────────────────────
  async getCategories() {
    // `distinct` do Prisma deduplica no cliente, depois de trazer a tabela
    // inteira. `groupBy` faz o DISTINCT no banco (auditoria P2).
    const linhas = await this.prisma.financeTransaction.groupBy({
      by:      ['category'],
      orderBy: { category: 'asc' },
    });
    return linhas.map(l => l.category);
  }

  // ── PRIVATE HELPERS ────────────────────────────────────────────────────────

  private _formatTx(t: FinanceTransaction) {
    const amount = Number(t.amount);
    return {
      id:          t.id,
      description: t.description,
      amount,
      type:        t.type,
      category:    t.category,
      tag:         t.tag,
      tagColor:    t.tagColor,
      status:      t.status ?? null,
      date:        fmtDate(new Date(t.date)),
      rawDate:     new Date(t.date).toISOString(),
      val:         fmtVal(amount, t.type),
      createdById: t.createdById,
      createdAt:   t.createdAt,
    };
  }

  /** Receita e despesa somadas por mês no banco: uma linha por mês, não uma por lançamento. */
  private _somaPorMes() {
    return this.prisma.$queryRaw<SomaPorMes[]>`
      SELECT date_trunc('month', "date") AS mes, "type"::text AS tipo, SUM("amount") AS total
      FROM "FinanceTransaction"
      GROUP BY 1, 2
      ORDER BY 1 ASC
    `;
  }

  private async _somasPorTipo() {
    const linhas = await this.prisma.financeTransaction.groupBy({
      by:   ['type'],
      _sum: { amount: true },
    });
    return this._totaisPorTipo(linhas);
  }

  private _totaisPorTipo(linhas: SomaPorTipo[]) {
    const soma = (tipo: string) =>
      linhas.filter(l => l.type === tipo).reduce((s, l) => s + Number(l._sum.amount ?? 0), 0);
    return { revenue: soma('revenue'), expenses: soma('expense') };
  }

  /** A quebra por categoria que a tela desenha, a partir das somas do banco. */
  private _montarBreakdown(linhas: SomaPorCategoria[], total: number) {
    return linhas
      .map(l => ({ category: l.category, bruto: Number(l._sum.amount ?? 0) }))
      .sort((a, b) => b.bruto - a.bruto || a.category.localeCompare(b.category))
      .map(({ category, bruto }) => ({
        category,
        val: Math.round(bruto),
        pct: total > 0 ? Math.round((bruto / total) * 100) : 0,
      }));
  }

  /**
   * A tendência mensal a partir das somas por mês do banco.
   *
   * O rótulo continua saindo de `toLocaleDateString('pt-BR')` em UTC, como
   * antes: é ele que a tela mostra, e mudar o formato mudaria o eixo do gráfico.
   */
  private _montarTendencia(linhas: SomaPorMes[], months: number) {
    const porMes = new Map<number, { label: string; revenue: number; expenses: number }>();

    for (const linha of linhas) {
      const d     = new Date(linha.mes);
      const chave = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
      const mes   = porMes.get(chave) ?? {
        label:    d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' }),
        revenue:  0,
        expenses: 0,
      };
      if (linha.tipo === 'revenue') mes.revenue  += Number(linha.total);
      if (linha.tipo === 'expense') mes.expenses += Number(linha.total);
      porMes.set(chave, mes);
    }

    return [...porMes.entries()]
      .sort(([a], [b]) => a - b)
      .slice(-months)
      .map(([, v]) => ({
        month:    v.label,
        revenue:  Math.round(v.revenue),
        expenses: Math.round(v.expenses),
        profit:   Math.round(v.revenue - v.expenses),
        margin:   v.revenue > 0
          ? Math.round(((v.revenue - v.expenses) / v.revenue) * 100)
          : 0,
      }));
  }
}
