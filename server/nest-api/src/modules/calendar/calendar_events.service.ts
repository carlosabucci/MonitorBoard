import {
  Injectable, NotFoundException, ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../config/prisma.module';
import { z } from 'zod';
import { parseInput } from '../../shared/pipes/zod-validation.pipe';

// ─── SCHEMAS ──────────────────────────────────────────────────────────────────

/** Campos do evento sem padrão: o padrão fica só na criação (auditoria A1). */
const camposDoEvento = {
  title:       z.string().min(1).max(300),
  description: z.string().max(2000).optional(),
  date:        z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format: YYYY-MM-DD'),
  time:        z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime:     z.string().regex(/^\d{2}:\d{2}$/).optional(),
  color:       z.string(),
  type:        z.enum(['event', 'meeting']),
  /**
   * IDs de membros que serão notificados.
   * Se vazio/omitido, notifica todos os usuários ativos.
   */
  attendeeIds: z.array(z.string().uuid()).optional(),
};

const CreateEventSchema = z.object({
  ...camposDoEvento,
  color: camposDoEvento.color.default('var(--blue)'),
  type:  camposDoEvento.type.default('event'),
}).strict();

// Não é `CreateEventSchema.partial()`: no Zod 4 o `.partial()` mantém os
// `.default()` ligados, e todo PATCH de evento devolvia `color` e `type` ao
// padrão (auditoria A1).
export const UpdateEventSchema = z.object(camposDoEvento).partial().strict();

// ─── SERVICE ─────────────────────────────────────────────────────────────────

/** O que toda leitura de evento traz: os campos da tela, o criador e os participantes. */
const SELECAO_DO_EVENTO = {
  id: true, title: true, description: true, date: true, time: true, endTime: true,
  color: true, type: true, createdAt: true, updatedAt: true,
  creator: { select: { id: true, name: true, initials: true } },
  attendees: {
    select: {
      user: { select: { id: true, name: true, initials: true, avatarGradient: true } },
    },
  },
} as const;

/** A linha que `mapEvent` recebe: exatamente o que a seleção acima devolve. */
type EventoSelecionado = Prisma.CalendarEventGetPayload<{ select: typeof SELECAO_DO_EVENTO }>;

@Injectable()
export class CalendarEventsService {
  constructor(private readonly prisma: PrismaService) {}

  private eventSelect = SELECAO_DO_EVENTO;

  // ── READ ────────────────────────────────────────────────────────────────────

  async findAll(userId: string) {
    const events = await this.prisma.calendarEvent.findMany({
      where: {
        deletedAt: null,
        OR: [
          { creatorId: userId },
          { attendees: { some: { userId } } },
        ],
      },
      select: this.eventSelect,
      orderBy: [{ date: 'asc' }, { time: 'asc' }],
    });
    return events.map((evento) => this.mapEvent(evento));
  }

  // ── CREATE ──────────────────────────────────────────────────────────────────

  async create(dto: unknown, creatorId: string) {
    const data = parseInput(CreateEventSchema, dto);
    // `attendeeIds` sai do payload: os participantes têm rota própria.
    const { attendeeIds, ...rest } = data;
    void attendeeIds;

    const creator = await this.prisma.user.findUnique({
      where: { id: creatorId },
      select: { name: true },
    });
    const creatorName = creator?.name ?? 'Alguém';

    // If no attendeeIds specified, notify all active users
    const targetIds = await this.resolveAttendees(attendeeIds, creatorId);

    const event = await this.prisma.calendarEvent.create({
      data: {
        ...rest,
        creatorId,
        attendees: {
          create: targetIds.map(uid => ({ userId: uid })),
        },
      },
      select: this.eventSelect,
    });

    // Send notifications to all attendees (except creator)
    const notifTargets = targetIds.filter(uid => uid !== creatorId);
    await this.sendEventNotifications(notifTargets, {
      eventId: event.id,
      title: `📅 Novo evento: ${event.title}`,
      body: this.buildNotifBody(event, creatorName, 'created'),
      icon: '📅',
      iconBg: 'rgba(0,113,227,0.12)',
      iconColor: 'var(--blue)',
    });

    // Activity log
    await this.prisma.activity.create({
      data: {
        userId: creatorId,
        text: `{${creatorName}} criou o evento {${event.title}}`,
        boldParts: [creatorName, event.title],
        dotColor: 'var(--blue)',
      },
    }).catch(() => {});

    return this.mapEvent(event);
  }

  // ── UPDATE ──────────────────────────────────────────────────────────────────

  async update(id: string, dto: unknown, userId: string) {
    const existing = await this.prisma.calendarEvent.findUnique({
      where: { id },
      select: { creatorId: true, title: true },
    });
    if (!existing) throw new NotFoundException('Evento não encontrado');

    const isAdmin = await this.isAdmin(userId);
    if (existing.creatorId !== userId && !isAdmin)
      throw new ForbiddenException('Sem permissão para editar este evento');

    const data = parseInput(UpdateEventSchema, dto);
    // `attendeeIds` sai do payload: os participantes têm rota própria.
    const { attendeeIds, ...rest } = data;
    void attendeeIds;

    const updated = await this.prisma.calendarEvent.update({
      where: { id },
      data: { ...rest },
      select: this.eventSelect,
    });

    // Notify attendees of the change
    const attendeeUserIds = updated.attendees.map((a) => a.user.id).filter((uid) => uid !== userId);
    if (attendeeUserIds.length > 0) {
      await this.sendEventNotifications(attendeeUserIds, {
        eventId: id,
        title: `✏️ Evento atualizado: ${updated.title}`,
        body: `O evento "${updated.title}" foi modificado.`,
        icon: '✏️',
        iconBg: 'rgba(255,149,0,0.12)',
        iconColor: 'var(--orange)',
      });
    }

    return this.mapEvent(updated);
  }

  // ── DELETE ──────────────────────────────────────────────────────────────────

  async remove(id: string, userId: string) {
    const existing = await this.prisma.calendarEvent.findUnique({
      where: { id },
      select: {
        creatorId: true, title: true,
        attendees: { select: { userId: true } },
        notifications: { select: { id: true } },
      },
    });
    if (!existing) throw new NotFoundException('Evento não encontrado');

    const isAdmin = await this.isAdmin(userId);
    if (existing.creatorId !== userId && !isAdmin)
      throw new ForbiddenException('Sem permissão para remover este evento');

    const attendeeUserIds = existing.attendees
      .map(a => a.userId)
      .filter(uid => uid !== userId);

    // 1. Limpa as notificações antigas do evento, cria o aviso de cancelamento e faz o
    // soft delete na mesma transação. Fora dela, uma falha no meio deixaria o evento
    // removido sem aviso; e a limpeza condicional (só quando a leitura achava notificação)
    // deixava passar notificação criada depois da leitura (#466).
    await this.prisma.$transaction(async (tx) => {
      await tx.notification.deleteMany({ where: { calendarEventId: id } });

      if (attendeeUserIds.length > 0) {
        await tx.notification.createMany({
          data: attendeeUserIds.map(userId => ({
            userId,
            title: `🚫 Evento cancelado: ${existing.title}`,
            body: `O evento "${existing.title}" foi cancelado.`,
            icon: '🚫',
            iconBg: 'rgba(255,59,48,0.10)',
            iconColor: 'var(--red)',
            calendarEventId: id,
            type: 'calendar',
            isNew: true,
          })),
          skipDuplicates: true,
        });
      }

      await tx.calendarEvent.update({
        where: { id },
        data: { deletedAt: new Date() },
      });
    });

    return { message: 'Evento removido e notificações limpas' };
  }

  // ── HELPERS ─────────────────────────────────────────────────────────────────

  private async resolveAttendees(ids: string[] | undefined, creatorId: string): Promise<string[]> {
    if (ids && ids.length > 0) {
      // Always include creator
      return [...new Set([creatorId, ...ids])];
    }
    // Notify all active users
    const users = await this.prisma.user.findMany({
      where: { deletedAt: null },
      select: { id: true },
    });
    return users.map((u: { id: string }) => u.id);
  }

  private async sendEventNotifications(
    userIds: string[],
    payload: {
      eventId: string;
      title: string;
      body: string;
      icon: string;
      iconBg: string;
      iconColor: string;
    },
  ) {
    if (userIds.length === 0) return;
    await this.prisma.notification.createMany({
      data: userIds.map(userId => ({
        userId,
        title: payload.title,
        body: payload.body,
        icon: payload.icon,
        iconBg: payload.iconBg,
        iconColor: payload.iconColor,
        calendarEventId: payload.eventId,
        type: 'calendar',
        isNew: true,
      })),
      skipDuplicates: true,
    });
  }

  private async isAdmin(userId: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { roleName: true },
    });
    return ['owner', 'admin', 'manager'].includes(user?.roleName ?? '');
  }

  private buildNotifBody(
    event: Pick<EventoSelecionado, 'date' | 'time' | 'title'>,
    creatorName: string,
    action: 'created' | 'updated',
  ): string {
    const dateStr = event.date;
    const timeStr = event.time ? ` às ${event.time}` : '';
    return `${creatorName} ${action === 'created' ? 'criou' : 'atualizou'} o evento "${event.title}" para ${dateStr}${timeStr}.`;
  }

  private mapEvent(ev: EventoSelecionado) {
    return {
      id:          ev.id,
      title:       ev.title,
      description: ev.description ?? null,
      date:        ev.date,
      time:        ev.time ?? null,
      endTime:     ev.endTime ?? null,
      color:       ev.color,
      type:        ev.type,
      createdAt:   ev.createdAt,
      updatedAt:   ev.updatedAt,
      creator:     ev.creator ?? null,
      attendees:   ev.attendees.map((a) => a.user),
    };
  }
}