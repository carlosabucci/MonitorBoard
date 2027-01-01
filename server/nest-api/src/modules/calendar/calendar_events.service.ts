import {
  Injectable, NotFoundException, ForbiddenException, BadRequestException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../config/prisma.module';
import { EventsBusService } from '../events/events.service';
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

// ─── JANELA DE LEITURA ───────────────────────────────────────────────────────

/**
 * Teto de segurança da leitura.
 *
 * A janela já limita o que vem; o `take` é a segunda trava, para um `from`/`to`
 * absurdo (1970 até 2100) não voltar a trazer o histórico inteiro.
 */
const LIMITE_DA_JANELA = 500;

/** Data de calendário, como a coluna guarda: `YYYY-MM-DD`, sem hora e sem fuso. */
const DataDeCalendario = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato: YYYY-MM-DD');

const JanelaSchema = z.object({
  from: DataDeCalendario.optional(),
  to:   DataDeCalendario.optional(),
}).strict();

const comoData = (d: Date) => d.toISOString().slice(0, 10);
/** Primeiro dia do mês (o mês aceita fora de 0–11: `-1` é dezembro do ano anterior). */
const inicioDoMes = (ano: number, mes: number) => comoData(new Date(Date.UTC(ano, mes, 1)));
/** Último dia do mês: o dia 0 do mês seguinte. */
const fimDoMes = (ano: number, mes: number) => comoData(new Date(Date.UTC(ano, mes + 1, 0)));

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

/** Quem edita e cancela evento dos outros — o mesmo trio do `tasks.service`. */
const PAPEIS_DE_ADMIN = ['owner', 'admin', 'manager'];

@Injectable()
export class CalendarEventsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsBusService,
  ) {}

  private eventSelect = SELECAO_DO_EVENTO;

  // ── READ ────────────────────────────────────────────────────────────────────

  /**
   * Os eventos da pessoa dentro de uma janela de datas.
   *
   * A rota devolvia **todo** evento desde sempre, sem filtro e sem teto
   * (auditoria P5): nove anos de histórico davam 7.054 eventos, 7,5 MB de JSON
   * e 237 ms por abertura de tela, para o app desenhar um mês. Agora a janela
   * vem por `?from=&to=` e, quando o cliente não manda nada, o padrão é o mês
   * atual com um mês de folga para cada lado — assim a rota não depende do app
   * mudar no mesmo PR, e nenhum recorte fica sem teto.
   */
  async findAll(userId: string, janela?: { from?: string; to?: string }) {
    const { from, to } = this.resolverJanela(janela);

    const events = await this.prisma.calendarEvent.findMany({
      where: {
        deletedAt: null,
        date: { gte: from, lte: to },
        OR: [
          { creatorId: userId },
          { attendees: { some: { userId } } },
        ],
      },
      select: this.eventSelect,
      orderBy: [{ date: 'asc' }, { time: 'asc' }],
      take: LIMITE_DA_JANELA,
    });
    return events.map((evento) => this.mapEvent(evento));
  }

  /** A janela pedida ou o padrão (mês atual ±1), sempre como data de calendário. */
  private resolverJanela(janela?: { from?: string; to?: string }) {
    const pedido = parseInput(JanelaSchema, janela ?? {});
    const hoje   = new Date();
    const from   = pedido.from ?? inicioDoMes(hoje.getFullYear(), hoje.getMonth() - 1);
    const to     = pedido.to   ?? fimDoMes(hoje.getFullYear(), hoje.getMonth() + 1);

    if (from > to) throw new BadRequestException('from precisa ser anterior ou igual a to');
    return { from, to };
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

    const targetIds = this.resolveAttendees(attendeeIds, creatorId);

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

    this.avisarEvento([creatorId, ...targetIds], event.id);
    if (notifTargets.length > 0) {
      this.events.emit('notifications.changed', { usuarios: notifTargets }, [event.id]);
    }

    return this.mapEvent(event);
  }

  // ── UPDATE ──────────────────────────────────────────────────────────────────

  async update(id: string, dto: unknown, userId: string, roleName: string) {
    // Os campos que o PATCH pode mudar vêm na leitura: é a comparação entre o
    // que está gravado e o que chegou que decide se há aviso a mandar.
    const existing = await this.prisma.calendarEvent.findUnique({
      where: { id },
      select: {
        creatorId: true, title: true, description: true, date: true,
        time: true, endTime: true, color: true, type: true,
      },
    });
    if (!existing) throw new NotFoundException('Evento não encontrado');

    // O papel já vem no JWT: uma query de usuário por escrita era round trip à toa.
    const isAdmin = PAPEIS_DE_ADMIN.includes(roleName);
    if (existing.creatorId !== userId && !isAdmin)
      throw new ForbiddenException('Sem permissão para editar este evento');

    const data = parseInput(UpdateEventSchema, dto);
    // `attendeeIds` sai do payload: os participantes têm rota própria.
    const { attendeeIds, ...rest } = data;
    void attendeeIds;

    // Só avisa quando algo mudou de verdade (auditoria: todo PATCH notificava
    // todos os participantes). O app salva o formulário inteiro, então um PATCH
    // com os mesmos valores — abrir e fechar o modal — avisava a equipe à toa.
    const mudou = Object.entries(rest).some(
      ([campo, valor]) => (existing as Record<string, unknown>)[campo] !== valor,
    );
    if (!mudou) {
      const atual = await this.prisma.calendarEvent.findUnique({
        where: { id },
        select: this.eventSelect,
      });
      return this.mapEvent(atual!);
    }

    const updated = await this.prisma.calendarEvent.update({
      where: { id },
      data: { ...rest },
      select: this.eventSelect,
    });

    // O stream avisa a agenda de quem tem o evento — quem editou inclusive, que
    // pode ter outra aba aberta. O aviso no sino é outra coisa: quem editou não
    // recebe aviso do próprio salvamento, quem participa sim.
    this.avisarEvento(
      [userId, ...updated.attendees.map((a) => a.user.id), existing.creatorId],
      updated.id,
    );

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

  async remove(id: string, userId: string, roleName: string) {
    const existing = await this.prisma.calendarEvent.findUnique({
      where: { id },
      select: {
        creatorId: true, title: true,
        attendees: { select: { userId: true } },
        notifications: { select: { id: true } },
      },
    });
    if (!existing) throw new NotFoundException('Evento não encontrado');

    // O papel já vem no JWT: uma query de usuário por escrita era round trip à toa.
    const isAdmin = PAPEIS_DE_ADMIN.includes(roleName);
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

    // Depois do commit: avisar antes faria o app rebuscar a agenda velha.
    this.avisarEvento(
      [userId, existing.creatorId, ...existing.attendees.map((a) => a.userId)],
      id,
    );
    if (attendeeUserIds.length > 0) {
      this.events.emit('notifications.changed', { usuarios: attendeeUserIds }, [id]);
    }

    return { message: 'Evento removido e notificações limpas' };
  }

  // ── HELPERS ─────────────────────────────────────────────────────────────────

  /**
   * Publica a mudança para criador e participantes — a mesma audiência que a
   * leitura usa (`findAll` filtra por criador ou participante). O evento leva só
   * o id; quem consome rebusca a agenda (ADR 0016).
   */
  private avisarEvento(usuarios: string[], eventoId: string): void {
    this.events.emit('calendar.changed', { usuarios: [...new Set(usuarios)] }, [eventoId]);
  }

  /**
   * Quem participa do evento.
   *
   * Sem `attendeeIds`, o evento é só de quem criou. Antes, sem convidados, o
   * serviço inscrevia **todos** os usuários ativos e notificava cada um
   * (auditoria): um evento pessoal caía na agenda da empresa inteira.
   */
  private resolveAttendees(ids: string[] | undefined, creatorId: string): string[] {
    if (!ids || ids.length === 0) return [creatorId];
    // O criador sempre participa do próprio evento.
    return [...new Set([creatorId, ...ids])];
  }

  /**
   * Um aviso por evento e pessoa.
   *
   * O aviso que ainda está no sino é atualizado em vez de empilhar outro igual:
   * antes, cada salvamento do evento criava mais uma notificação para todo
   * mundo, e o sino virava uma pilha de "Evento atualizado" do mesmo evento.
   */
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

    const pendentes = await this.prisma.notification.findMany({
      where: {
        calendarEventId: payload.eventId,
        userId: { in: userIds },
        readAt: null,
        type: 'calendar',
      },
      select: { id: true, userId: true },
    });

    if (pendentes.length > 0) {
      await this.prisma.notification.updateMany({
        where: { id: { in: pendentes.map(n => n.id) } },
        data: {
          title: payload.title,
          body: payload.body,
          icon: payload.icon,
          iconBg: payload.iconBg,
          iconColor: payload.iconColor,
          isNew: true,
        },
      });
    }

    const semAviso = userIds.filter(uid => !pendentes.some(n => n.userId === uid));
    if (semAviso.length === 0) return;

    await this.prisma.notification.createMany({
      data: semAviso.map(userId => ({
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