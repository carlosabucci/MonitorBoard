import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { EventsBusService } from '../events/events.service';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsBusService,
  ) {}

  async findAll(userId: string) {
    const notifs = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    return notifs.map(n => ({
      ...n,
      time: this.formatTime(n.createdAt),
    }));
  }

  async getUnreadCount(userId: string) {
    const count = await this.prisma.notification.count({ where: { userId, readAt: null } });
    return { count };
  }

  async markRead(id: string, userId: string) {
    const resultado = await this.prisma.notification.updateMany({
      where: { id, userId },
      data: { readAt: new Date(), isNew: false },
    });
    // Só quem lê precisa saber: o contador é por usuário (ADR 0016).
    this.events.emit('notifications.changed', { usuarios: [userId] }, [id]);
    return resultado;
  }

  async markAllRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date(), isNew: false },
    });
    this.events.emit('notifications.changed', { usuarios: [userId] });
    return { message: 'Todas as notificações marcadas como lidas' };
  }

  async create(userId: string, data: { title: string; body: string; type?: any; icon?: string; iconBg?: string; iconColor?: string }) {
    const notificacao = await this.prisma.notification.create({ data: { userId, ...data } });
    // Todo aviso nasce aqui: é o ponto único de quem recebe notificação nova.
    this.events.emit('notifications.changed', { usuarios: [userId] }, [notificacao.id]);
    return notificacao;
  }

  private formatTime(date: Date): string {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `Há ${mins} min`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `Há ${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days === 1) return 'Ontem';
    return `Há ${days} dias`;
  }
}
