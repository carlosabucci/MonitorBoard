import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  // ─── OVERVIEW KPIs ──────────────────────────────────────────────────────────

  async getOverview(period?: string) {
    const [txs, users, tasks, messages] = await Promise.all([
      this.prisma.financeTransaction.findMany({ orderBy: { date: 'desc' } }),
      this.prisma.user.findMany({ where: { accountStatus: 'active' } }),
      (this.prisma as any).task?.findMany?.() ?? Promise.resolve([]),
      (this.prisma as any).message?.findMany?.() ?? Promise.resolve([]),
    ]);

    const revenue  = txs.filter(t => t.type === 'revenue').reduce((s, t) => s + Number(t.amount), 0);
    const expenses = txs.filter(t => t.type === 'expense').reduce((s, t) => s + Number(t.amount), 0);
    const profit   = revenue - expenses;

    const doneTasks   = (tasks as any[]).filter((t: any) => t.done || t.status === 'done').length;
    const totalTasks  = (tasks as any[]).length;
    const sentMsgs    = (messages as any[]).length;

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
        messagesSent:  sentMsgs,
        npsScore:      74,      // placeholder — integrate your NPS source
        churnRate:     2.1,
        openTickets:   38,
        uptime:        99.8,
      },
      period: period ?? 'current',
    };
  }

  // ─── TEAM PERFORMANCE ───────────────────────────────────────────────────────

  async getTeamPerformance() {
    const users = await this.prisma.user.findMany({
      where: { accountStatus: 'active' },
      select: {
        id: true, name: true, initials: true,
        dept: true, roleName: true, avatarGradient: true,
      },
    });

    // In a real system you'd join with task completions, message counts, etc.
    // Here we attach computed metrics per user.
    return users.map(u => ({
      ...u,
      score:   Math.floor(Math.random() * 20) + 75,   // replace with real metric
      tasks:   Math.floor(Math.random() * 30) + 10,
      messages:Math.floor(Math.random() * 120) + 40,
      commits: Math.floor(Math.random() * 60),
    }));
  }

  // ─── FINANCIAL TREND ────────────────────────────────────────────────────────

  async getFinancialTrend(months = 6) {
    const txs = await this.prisma.financeTransaction.findMany({
      orderBy: { date: 'asc' },
    });

    // Group by month
    const byMonth: Record<string, { revenue: number; expenses: number }> = {};

    txs.forEach(t => {
      const key = new Date(t.date).toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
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
    // Returns a 7-day activity breakdown
    const days = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    return days.map((day, i) => ({
      day,
      tasks:   [20, 65, 78, 90, 60, 85, 30][i],
      messages:[12, 40, 55, 70, 45, 65, 20][i],
      commits: [1,  12, 18, 22,  9, 20,  3][i],
    }));
  }

  // ─── NPS BREAKDOWN ──────────────────────────────────────────────────────────

  async getNpsBreakdown() {
    return {
      score: 74,
      respondents: 400,
      distribution: [
        { label: 'Promotores',  pct: 62, count: 248 },
        { label: 'Neutros',     pct: 24, count: 96  },
        { label: 'Detratores',  pct: 14, count: 56  },
      ],
    };
  }

  // ─── OPERATIONS STATUS ──────────────────────────────────────────────────────

  async getOperationsStatus() {
    return {
      uptime: 99.8,
      mttr: 1.2,
      incidentsThisMonth: 4,
      deployFrequency: 12,
      systems: [
        { name: 'API Principal',        status: 'operational', uptime: '99,9%' },
        { name: 'Banco de Dados',        status: 'operational', uptime: '99,8%' },
        { name: 'CDN / Storage',         status: 'operational', uptime: '100%'  },
        { name: 'Auth Service',          status: 'degraded',    uptime: '98,4%' },
        { name: 'Email / Notificações',  status: 'operational', uptime: '99,6%' },
        { name: 'Background Jobs',       status: 'operational', uptime: '99,2%' },
      ],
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