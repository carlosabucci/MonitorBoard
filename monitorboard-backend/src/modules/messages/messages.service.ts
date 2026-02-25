import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';

const SendMessageSchema = z.object({
  body:        z.string().min(1).max(10000),
  recipientIds: z.array(z.string().uuid()).min(1),
});

@Injectable()
export class MessagesService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(userId: string) {
    const messages = await this.prisma.message.findMany({
      where: {
        OR: [
          { senderId: userId },
          { recipients: { some: { userId } } },
        ],
      },
      include: {
        sender: { select: { id: true, name: true, initials: true, avatarGradient: true } },
        recipients: { include: { user: { select: { id: true, name: true, initials: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    return messages.map(m => {
      const myRecipient = m.recipients.find(r => r.userId === userId);
      return {
        id:           m.id,
        name:         m.sender.name,
        initials:     m.sender.initials,
        avatarColor:  m.sender.avatarGradient,
        preview:      m.body.length > 80 ? m.body.slice(0, 80) + '...' : m.body,
        time:         this.formatTime(m.createdAt),
        unread:       myRecipient ? !myRecipient.readAt : false,
        senderId:     m.senderId,
      };
    });
  }

  async send(dto: any, senderId: string) {
    const data = SendMessageSchema.parse(dto);
    const msg  = await this.prisma.message.create({
      data: {
        body: data.body,
        senderId,
        recipients: {
          create: data.recipientIds.map(userId => ({ userId })),
        },
      },
      include: { sender: { select: { id: true, name: true, initials: true } } },
    });

    for (const recipId of data.recipientIds) {
      await this.prisma.notification.create({
        data: {
          userId: recipId,
          title: `Nova mensagem de ${msg.sender.name}`,
          body: data.body.slice(0, 100),
          type: 'message',
          icon: 'mail',
          iconBg: 'var(--blue-tint)',
          iconColor: 'var(--blue)',
        },
      });
    }

    return msg;
  }

  async markRead(messageId: string, userId: string) {
    const rec = await this.prisma.messageRecipient.findUnique({
      where: { messageId_userId: { messageId, userId } },
    });
    if (!rec) throw new NotFoundException('Mensagem não encontrada');
    return this.prisma.messageRecipient.update({
      where: { messageId_userId: { messageId, userId } },
      data: { readAt: new Date() },
    });
  }

  async getUnreadCount(userId: string) {
    const count = await this.prisma.messageRecipient.count({
      where: { userId, readAt: null },
    });
    return { unread: count };
  }

  private formatTime(date: Date): string {
    const now  = new Date();
    const diff = now.getTime() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    return new Date(date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' });
  }
}
