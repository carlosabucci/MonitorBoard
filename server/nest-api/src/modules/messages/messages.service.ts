import { Prisma } from '@prisma/client';
import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';
import { AvisoSchema, MensagemSchema, type Aviso, type Mensagem } from './dto/message.schema';
import { PrismaService } from '../../config/prisma.module';
import { getPaginationOptions } from '../../shared/utils/paginate';
import { EventsBusService } from '../events/events.service';

/** Quantas mensagens a caixa devolve por página quando o cliente não pede nada. */
const LIMITE_DA_CAIXA = 100;

/** Quantas letras do corpo vão no `preview` da lista. */
const PREVIEW = 120;

const SENDER_SELECT = {
  id: true, name: true, initials: true, avatarGradient: true, roleName: true, dept: true,
} as const;

const RECIPIENT_SELECT = {
  id: true, name: true, initials: true, avatarGradient: true, roleName: true, dept: true,
} as const;

/** A mensagem como a caixa de entrada a lê: com o remetente resolvido. */
type MensagemRecebida = Prisma.MessageGetPayload<{ include: { sender: { select: typeof SENDER_SELECT } } }>;
/** A mensagem como a pasta de enviados a lê: com o destinatário resolvido. */
type MensagemEnviada = Prisma.MessageGetPayload<{ include: { recipient: { select: typeof RECIPIENT_SELECT } } }>;

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsBusService,
  ) {}

  // ── Inbox: mensagens recebidas + broadcasts ───────────────────────────────
  /**
   * A caixa de entrada, paginada.
   *
   * Antes era `take: 100` fixo: quem tinha 140 mensagens via 100 e não sabia que
   * faltavam 40 (auditoria A17). Agora o cliente pede `page`/`limit`, e o padrão
   * continua 100 para a tela atual não mudar de comportamento antes de aprender
   * a paginar.
   */
  async getInbox(userId: string, page = 1, limit = LIMITE_DA_CAIXA) {
    const { skip, limit: take } = getPaginationOptions({ page, limit });

    const messages = await this.prisma.message.findMany({
      where: {
        OR: [
          // Mensagens diretas para este usuário
          { recipientId: userId, deletedAt: null },
          // Broadcasts de outros usuários
          { isBroadcast: true, deletedAt: null, senderId: { not: userId } },
        ],
      },
      include: { sender: { select: SENDER_SELECT } },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    });

    return messages.map(m => this.formatInbox(m));
  }

  // ── Sent: mensagens enviadas ──────────────────────────────────────────────
  async getSent(userId: string) {
    const messages = await this.prisma.message.findMany({
      where: { senderId: userId, senderDeleted: false },
      include: { recipient: { select: RECIPIENT_SELECT } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return messages.map(m => this.formatSent(m));
  }

  // ── Unread count ──────────────────────────────────────────────────────────
  async getUnreadCount(userId: string) {
    const count = await this.prisma.message.count({
      where: {
        OR: [
          { recipientId: userId, readAt: null, deletedAt: null },
          { isBroadcast: true, readAt: null, deletedAt: null, senderId: { not: userId } },
        ],
      },
    });
    return { count };
  }

  // ── Find one (checa acesso) ───────────────────────────────────────────────
  async findOne(id: string, userId: string) {
    const msg = await this.prisma.message.findUnique({
      where: { id },
      include: {
        sender:    { select: SENDER_SELECT },
        recipient: { select: RECIPIENT_SELECT },
      },
    });
    if (!msg) throw new NotFoundException('Mensagem não encontrada');

    const isRecipient = msg.recipientId === userId || msg.isBroadcast;
    const isSender    = msg.senderId    === userId;
    if (!isRecipient && !isSender) throw new ForbiddenException('Acesso negado');

    return msg;
  }

  // ── Enviar mensagem direta ────────────────────────────────────────────────
  async send(senderId: string, corpo: unknown) {
    const dto: Mensagem = parseInput(MensagemSchema, corpo);

    const recipient = await this.prisma.user.findUnique({ where: { id: dto.recipientId } });
    if (!recipient) throw new NotFoundException('Destinatário não encontrado');

    const mensagem = await this.prisma.message.create({
      data: {
        senderId,
        recipientId: dto.recipientId,
        subject:     dto.subject ?? '',
        body:        dto.body,
        isBroadcast: false,
      },
      include: {
        sender:    { select: SENDER_SELECT },
        recipient: { select: RECIPIENT_SELECT },
      },
    });

    // Só a caixa de quem recebe muda com a mensagem (ADR 0016).
    this.events.emit('messages.changed', { usuarios: [dto.recipientId] }, [mensagem.id]);

    return mensagem;
  }

  // ── Broadcast (owner/admin) ───────────────────────────────────────────────
  async broadcast(senderId: string, corpo: unknown) {
    const dto: Aviso = parseInput(AvisoSchema, corpo);
    // Assunto é opcional no schema e obrigatório na coluna: o vazio é o que o Rust grava.
    const assunto = dto.subject ?? '';

    // Cria um único registro de broadcast — visível a todos via flag isBroadcast
    const msg = await this.prisma.message.create({
      data: {
        senderId,
        recipientId: null,
        subject:     assunto,
        body:        dto.body,
        isBroadcast: true,
      },
      include: { sender: { select: SENDER_SELECT } },
    });

    // Cria notificações para todos os usuários ativos (exceto o remetente)
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null, accountStatus: 'active', id: { not: senderId } },
      select: { id: true },
    });

    if (users.length > 0) {
      await this.prisma.notification.createMany({
        data: users.map(u => ({
          userId:    u.id,
          title:     `📢 ${assunto}`,
          body:      dto.body.slice(0, 200),
          type:      'system',
          icon:      'zap',
          iconBg:    'var(--orange-tint)',
          iconColor: 'var(--orange)',
        })),
      });
    }

    // Broadcast muda a caixa e a central de todo mundo, menos a do remetente.
    this.events.emit('messages.changed', { todos: true }, [msg.id]);
    if (users.length > 0) this.events.emit('notifications.changed', { todos: true });

    return msg;
  }

  // ── Marcar como lida ──────────────────────────────────────────────────────
  async markRead(id: string, userId: string) {
    await this.findOne(id, userId);
    const mensagem = await this.prisma.message.update({
      where: { id },
      data:  { readAt: new Date() },
    });
    this.events.emit('messages.changed', { usuarios: [userId] }, [id]);
    return mensagem;
  }

  // ── Toggle star ───────────────────────────────────────────────────────────
  async toggleStar(id: string, userId: string) {
    const msg = await this.findOne(id, userId);
    const mensagem = await this.prisma.message.update({
      where: { id },
      data:  { starredAt: msg.starredAt ? null : new Date() },
    });
    this.events.emit('messages.changed', { usuarios: [userId] }, [id]);
    return mensagem;
  }

  // ── Arquivar ──────────────────────────────────────────────────────────────
  async archive(id: string, userId: string) {
    await this.findOne(id, userId);
    const mensagem = await this.prisma.message.update({
      where: { id },
      data:  { archivedAt: new Date() },
    });
    this.events.emit('messages.changed', { usuarios: [userId] }, [id]);
    return mensagem;
  }

  // ── Soft delete ───────────────────────────────────────────────────────────
  async softDelete(id: string, userId: string) {
    const msg = await this.findOne(id, userId);
    if (msg.senderId === userId) {
      await this.prisma.message.update({ where: { id }, data: { senderDeleted: true } });
    } else {
      await this.prisma.message.update({ where: { id }, data: { deletedAt: new Date() } });
    }
    this.events.emit('messages.changed', { usuarios: [userId] }, [id]);

    return { message: 'Mensagem removida' };
  }

  // ── Formatters ────────────────────────────────────────────────────────────
  private formatInbox(m: MensagemRecebida) {
    return {
      id:          m.id,
      subject:     m.subject,
      // O corpo **não** vai na lista: a tela desenha com a prévia e busca o
      // texto inteiro em `GET /messages/:id` quando a conversa abre (#1253).
      // O corpo continua sendo lido do banco porque é dele que a prévia sai.
      preview:     this.preview(m.body),
      isBroadcast: m.isBroadcast,
      unread:      !m.readAt,
      starred:     !!m.starredAt,
      archived:    !!m.archivedAt,
      deleted:     !!m.deletedAt,
      time:        this.formatTime(m.createdAt),
      createdAt:   m.createdAt,
      folder:      'inbox' as const,
      sender: {
        id:             m.sender.id,
        name:           m.sender.name,
        initials:       m.sender.initials,
        avatarGradient: m.sender.avatarGradient,
        roleName:       m.sender.roleName,
        dept:           m.sender.dept,
      },
    };
  }

  private formatSent(m: MensagemEnviada) {
    return {
      id:          m.id,
      subject:     m.subject,
      body:        m.body,
      isBroadcast: m.isBroadcast,
      time:        this.formatTime(m.createdAt),
      createdAt:   m.createdAt,
      folder:      'sent' as const,
      recipient:   m.recipient ? {
        id:             m.recipient.id,
        name:           m.recipient.name,
        initials:       m.recipient.initials,
        avatarGradient: m.recipient.avatarGradient,
      } : null,
    };
  }

  /** As primeiras 120 letras do corpo, em uma linha só, para a lista. */
  private preview(body: string): string {
    const linha = body.replace(/\s+/g, ' ').trim();
    return linha.length > PREVIEW ? `${linha.slice(0, PREVIEW)}…` : linha;
  }

  private formatTime(date: Date): string {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1)   return 'Agora';
    if (mins < 60)  return `Há ${mins} min`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24)   return `Há ${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days === 1) return 'Ontem';
    return `Há ${days} dias`;
  }
}