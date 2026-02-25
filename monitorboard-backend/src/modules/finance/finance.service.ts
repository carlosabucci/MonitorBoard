import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';

const TransactionSchema = z.object({
  description: z.string().min(1).max(500),
  amount:      z.number().positive(),
  type:        z.enum(['revenue','expense','transfer']),
  category:    z.string().default('Geral'),
  tag:         z.string().default('Geral'),
  tagColor:    z.string().default('var(--blue)'),
  date:        z.string().datetime().optional(),
});

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  async getOverview() {
    const txs = await this.prisma.financeTransaction.findMany({ orderBy: { date: 'desc' } });

    const revenue  = txs.filter(t => t.type === 'revenue' ).reduce((s, t) => s + Number(t.amount), 0);
    const expenses = txs.filter(t => t.type === 'expense'  ).reduce((s, t) => s + Number(t.amount), 0);
    const profit   = revenue - expenses;
    const mrr      = revenue;

    const byCategory = txs
      .filter(t => t.type === 'expense')
      .reduce((acc: Record<string, number>, t) => {
        acc[t.category] = (acc[t.category] || 0) + Number(t.amount);
        return acc;
      }, {});

    return {
      kpis: {
        mrr:        Math.round(mrr),
        arr:        Math.round(mrr * 12),
        expenses:   Math.round(expenses),
        profit:     Math.round(profit),
        profitMargin: revenue > 0 ? Math.round((profit / revenue) * 100) : 0,
      },
      transactions: txs.slice(0, 20).map(t => ({
        ...t,
        amount: Number(t.amount),
        date:   new Date(t.date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }),
        val:    t.type === 'revenue'
          ? `+R$ ${Number(t.amount).toLocaleString('pt-BR')}`
          : `−R$ ${Number(t.amount).toLocaleString('pt-BR')}`,
      })),
      byCategory: Object.entries(byCategory).map(([category, val]) => ({
        category,
        val: Math.round(val as number),
        pct: Math.round(((val as number) / expenses) * 100),
      })).sort((a, b) => b.val - a.val),
    };
  }

  async createTransaction(dto: any, createdById: string) {
    const data = TransactionSchema.parse(dto);
    return this.prisma.financeTransaction.create({
      data: { ...data, date: data.date ? new Date(data.date) : undefined, createdById } as any,
    });
  }

  async getTransactions(page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const [data, total] = await Promise.all([
      this.prisma.financeTransaction.findMany({ skip, take: limit, orderBy: { date: 'desc' } }),
      this.prisma.financeTransaction.count(),
    ]);
    return { data: data.map(t => ({ ...t, amount: Number(t.amount) })), total };
  }
}