import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';

@Injectable()
export class StatsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboard(userId: string) {
    const [
      inboxTotal, inboxUnread,
      todoTotal, todoPending,
      notifCount,
      onlineNow, teamTotal,
    ] = await Promise.all([
      this.prisma.messageRecipient.count({ where: { userId } }),
      this.prisma.messageRecipient.count({ where: { userId, readAt: null } }),
      this.prisma.task.count({ where: { deletedAt: null, OR: [{ assigneeId: userId }, { creatorId: userId }] } }),
      this.prisma.task.count({ where: { deletedAt: null, OR: [{ assigneeId: userId }, { creatorId: userId }], status: { in: ['todo','in_progress','review'] } } }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
      this.prisma.user.count({ where: { status: 'online', accountStatus: 'active' } }),
      this.prisma.user.count({ where: { accountStatus: 'active', deletedAt: null } }),
    ]);

    return {
      inbox: inboxTotal,
      inboxUnread,
      todo: todoTotal,
      todoPending,
      notifications: notifCount,
      onlineNow,
      onlineTotal: teamTotal,
    };
  }
}
