import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getWeeklyActivity() {
    const days = ['Seg','Ter','Qua','Qui','Sex','Sáb','Dom'];
    const result = [];
    for (let i = 6; i >= 0; i--) {
      const from = new Date();
      from.setDate(from.getDate() - i);
      from.setHours(0, 0, 0, 0);
      const to = new Date(from);
      to.setHours(23, 59, 59, 999);

      const [tasks, msgs] = await Promise.all([
        this.prisma.task.count({ where: { createdAt: { gte: from, lte: to } } }),
        this.prisma.message.count({ where: { createdAt: { gte: from, lte: to } } }),
      ]);
      result.push({ label: days[from.getDay() === 0 ? 6 : from.getDay() - 1], tasks, msgs });
    }
    return result;
  }

  async getSummary() {
    const [users, tasks, projects, okrs] = await Promise.all([
      this.prisma.user.count({ where: { accountStatus: 'active', deletedAt: null } }),
      this.prisma.task.count({ where: { deletedAt: null } }),
      this.prisma.project.count({ where: { deletedAt: null } }),
      this.prisma.oKR.count(),
    ]);

    const tasksByStatus = await this.prisma.task.groupBy({
      by: ['status'], where: { deletedAt: null }, _count: true,
    });

    return {
      users, tasks, projects, okrs,
      tasksByStatus: tasksByStatus.map(t => ({ status: t.status, count: t._count })),
    };
  }
}
