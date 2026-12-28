import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { getPaginationOptions, buildPaginatedResult } from '../../shared/utils/paginate';

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(page = 1, limit = 50, userId?: string, action?: string) {
    const { skip } = getPaginationOptions({ page, limit });
    const where: any = {};
    if (userId) where.userId = userId;
    if (action) where.action = action;

    const [data, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { user: { select: { id: true, name: true, email: true, roleName: true } } },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return buildPaginatedResult(data, total, page, limit);
  }

  async getSummary() {
    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [total, logins, roleChanges, sensitiveActions] = await Promise.all([
      this.prisma.auditLog.count({ where: { createdAt: { gte: since } } }),
      this.prisma.auditLog.count({ where: { action: 'login', createdAt: { gte: since } } }),
      this.prisma.auditLog.count({ where: { action: 'role_change', createdAt: { gte: since } } }),
      this.prisma.auditLog.count({ where: { action: { in: ['finance_view','hr_view','user_delete','user_suspend'] }, createdAt: { gte: since } } }),
    ]);
    return { totalLastWeek: total, logins, roleChanges, sensitiveActions };
  }
}
