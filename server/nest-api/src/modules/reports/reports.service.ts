import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── OVERVIEW KPIs ──────────────────────────────────────────────────────────

  async getOverview(period?: string) {
    const [txs, users, tasks, messages, survey, openFeedback] = await Promise.all([
      this.prisma.financeTransaction.findMany({ orderBy: { date: 'desc' } }),
      this.prisma.user.findMany({ where: { accountStatus: 'active' } }),
      this.prisma.task.findMany({ where: { deletedAt: null } }),
      this.prisma.message.findMany({ where: { deletedAt: null } }),
      this.prisma.pulseSurvey.findFirst({ orderBy: { createdAt: 'desc' } }),
      this.prisma.feedback.count({ where: { status: { in: ['open', 'in_progress'] } } }),
    ]);

    const revenue  = txs.filter(t => t.type === 'revenue').reduce((s, t) => s + Number(t.amount), 0);
    const expenses = txs.filter(t => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
    const profit   = revenue - expenses;

    const doneTasks  = tasks.filter(t => t.status === 'done' || t.completedAt).length;
    const totalTasks = tasks.length;

    return {
      kpis: {
        mrr:           Math.round(revenue),
        arr:           Math.round(revenue * 12),
        expenses:      Math.round(expenses),
        profit:        Math.round(profit),
        profitMargin:  revenue > 0 ? Math.round((profit / revenue) * 100) : 0,
        activeUsers:   users.length,
        tasksDone:     doneTasks,
        tasksTotal:    totalTasks,
        messagesSent:  messages.length,
        // NPS vem da última pesquisa de pulse; sem pesquisa, é null — a tela
        // mostra "indisponível" em vez de 74 fixo.
        npsScore:      survey?.satisfaction ?? null,
        // Sem fonte de churn no banco: null, não 2.1.
        churnRate:     null,
        // Ticket aberto é feedback em aberto ou em andamento: isso existe.
        openTickets:   openFeedback,
        // Sem fonte de uptime no banco: null, não 99.8.
        uptime:        null,
      },
      period: period ?? 'current',
    };
  }

  // ─── TEAM PERFORMANCE ───────────────────────────────────────────────────────

  async getTeamPerformance() {
    const [users, tasks, messages] = await Promise.all([
      this.prisma.user.findMany({
        where: { accountStatus: 'active' },
        select: {
          id: true, name: true, initials: true,
          dept: true, roleName: true, avatarGradient: true,
        },
      }),
      this.prisma.task.findMany({
        where: { deletedAt: null },
        select: { assigneeId: true, status: true, dueDate: true, completedAt: true },
      }),
      this.prisma.message.findMany({ where: { deletedAt: null }, select: { senderId: true } }),
    ]);

    const agora = new Date();

    return users.map(u => {
      const minhas   = tasks.filter(t => t.assigneeId === u.id);
      const done     = minhas.filter(t => t.status === 'done' || t.completedAt).length;
      const abertas  = minhas.filter(t => !(t.status === 'done' || t.completedAt));
      const atrasadas = abertas.filter(t => t.dueDate && t.dueDate < agora).length;

      return {
        ...u,
        tasks:         minhas.length,
        tasksDone:     done,
        tasksOpen:     abertas.length,
        tasksOverdue:  atrasadas,
        // Era `Math.floor(Math.random() * 20) + 75`. Agora é a fatia das
        // tarefas da pessoa que estão concluídas; sem tarefa nenhuma é null,
        // porque não há o que medir (e 0 seria mentira).
        score:         minhas.length ? Math.round((done / minhas.length) * 100) : null,
        messages:      messages.filter(m => m.senderId === u.id).length,
        // Não existe fonte de commit no banco: null em vez de número inventado.
        commits:       null,
      };
    });
  }

  // ─── FINANCIAL TREND ────────────────────────────────────────────────────────

  async getFinancialTrend(months = 6) {
    const txs = await this.prisma.financeTransaction.findMany({
      orderBy: { date: 'asc' },
    });

    // Group by month
    const byMonth: Record<string, { revenue: number; expenses: number }> = {};

    txs.forEach(t => {
      const key = new Date(t.date).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit', timeZone: 'UTC' });
      if (!byMonth[key]) byMonth[key] = { revenue: 0, expenses: 0 };
      if (t.type === 'revenue') byMonth[key].revenue += Number(t.amount);
      if (t.type === 'expense') byMonth[key].expenses += Number(t.amount);
    });

    return Object.entries(byMonth).slice(-months).map(([month, vals]) => ({
      month,
      revenue:  Math.round(vals.revenue),
      expenses: Math.round(vals.expenses),
      profit:   Math.round(vals.revenue - vals.expenses),
      margin:   vals.revenue > 0 ? Math.round(((vals.revenue - vals.expenses) / vals.revenue) * 100) : 0,
    }));
  }

  // ─── EXPENSE BREAKDOWN ──────────────────────────────────────────────────────

  async getExpenseBreakdown() {
    const txs = await this.prisma.financeTransaction.findMany({
      where: { type: 'expense' },
      orderBy: { date: 'desc' },
    });

    const total = txs.reduce((s, t) => s + Number(t.amount), 0);

    const byCategory = txs.reduce((acc: Record<string, number>, t) => {
      acc[t.category] = (acc[t.category] || 0) + Number(t.amount);
      return acc;
    }, {});

    return Object.entries(byCategory)
      .map(([category, val]) => ({
        category,
        val:   Math.round(val),
        pct:   total > 0 ? Math.round((val / total) * 100) : 0,
      }))
      .sort((a, b) => b.val - a.val);
  }

  // ─── ACTIVITY CHART ─────────────────────────────────────────────────────────

  async getWeeklyActivity() {
    // Últimos 7 dias, contados do banco: tarefas criadas, tarefas concluídas e
    // mensagens enviadas. Antes eram três arrays fixos.
    const inicio = new Date();
    inicio.setHours(0, 0, 0, 0);
    inicio.setDate(inicio.getDate() - 6);

    const [tasks, messages] = await Promise.all([
      this.prisma.task.findMany({
        where: { OR: [{ createdAt: { gte: inicio } }, { completedAt: { gte: inicio } }] },
        select: { createdAt: true, completedAt: true },
      }),
      this.prisma.message.findMany({ where: { createdAt: { gte: inicio } }, select: { createdAt: true } }),
    ]);

    const rotulos = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const mesmoDia = (a: Date, b: Date) =>
      a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

    return Array.from({ length: 7 }, (_, i) => {
      const dia = new Date(inicio);
      dia.setDate(inicio.getDate() + i);
      return {
        day:      rotulos[dia.getDay()],
        tasks:    tasks.filter(t => mesmoDia(t.createdAt, dia)).length,
        completed: tasks.filter(t => t.completedAt && mesmoDia(t.completedAt, dia)).length,
        messages: messages.filter(m => mesmoDia(m.createdAt, dia)).length,
        // Sem fonte de commit: null, e a tela mostra "indisponível".
        commits:  null,
      };
    });
  }

  // ─── NPS BREAKDOWN ──────────────────────────────────────────────────────────

  async getNpsBreakdown() {
    const survey = await this.prisma.pulseSurvey.findFirst({ orderBy: { createdAt: 'desc' } });
    if (!survey) {
      // Sem pesquisa respondida não existe NPS: null é a resposta honesta.
      return { score: null, respondents: null, expected: null, week: null, year: null, distribution: null };
    }
    return {
      score:        survey.satisfaction,
      respondents:  survey.responseCount,
      expected:     survey.totalExpected,
      week:         survey.week,
      year:         survey.year,
      // A distribuição (promotor/neutro/detrator) não é guardada por pesquisa.
      distribution: null,
    };
  }

  // ─── OPERATIONS STATUS ──────────────────────────────────────────────────────

  async getOperationsStatus() {
    // Não existe fonte de uptime, MTTR, incidente nem frequência de deploy no
    // banco. Devolver 99,8% aqui era inventar número com cara de SLA.
    return {
      uptime:            null,
      mttr:              null,
      incidentsThisMonth: null,
      deployFrequency:   null,
      systems:           null,
    };
  }

  // ─── FULL REPORT (composite) ─────────────────────────────────────────────────

  async getFullReport(period?: string) {
    const [overview, team, financial, expenses, activity, nps, ops] = await Promise.all([
      this.getOverview(period),
      this.getTeamPerformance(),
      this.getFinancialTrend(6),
      this.getExpenseBreakdown(),
      this.getWeeklyActivity(),
      this.getNpsBreakdown(),
      this.getOperationsStatus(),
    ]);

    return { overview, team, financial, expenses, activity, nps, operations: ops };
  }
}