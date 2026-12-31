import { MessagesService } from './messages.service';
import type { PrismaService } from '../../config/prisma.module';
import type { EventsBusService } from '../events/events.service';

/**
 * Mensagem publica a mudança na caixa de quem recebe (ADR 0016).
 *
 * O que este arquivo protege: mensagem direta avisa **só** o destinatário (a
 * caixa de outra pessoa não mudou), broadcast avisa todo mundo, e a central de
 * notificações do broadcast também é avisada — sem isso o badge fica velho até
 * o próximo poll.
 */
function montar() {
  const prisma = {
    message: {
      create: jest.fn(),
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    notification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
  };
  const events = { emit: jest.fn().mockReturnValue(true) };
  const service = new MessagesService(
    prisma as unknown as PrismaService,
    events as unknown as EventsBusService,
  );
  return { prisma, events, service };
}

const REMETENTE = '11111111-1111-4111-8111-111111111111';
const DESTINO = '22222222-2222-4222-8222-222222222222';

describe('MessagesService — publicação no barramento', () => {
  it('mensagem direta avisa só o destinatário', async () => {
    const m = montar();
    m.prisma.user.findUnique.mockResolvedValue({ id: DESTINO });
    m.prisma.message.create.mockResolvedValue({ id: 'm1' });

    await m.service.send(REMETENTE, { recipientId: DESTINO, body: 'oi' });

    expect(m.events.emit).toHaveBeenCalledWith('messages.changed', { usuarios: [DESTINO] }, ['m1']);
  });

  it('broadcast avisa todo mundo e a central de todo mundo', async () => {
    const m = montar();
    m.prisma.message.create.mockResolvedValue({ id: 'm2' });
    m.prisma.user.findMany.mockResolvedValue([{ id: DESTINO }]);

    await m.service.broadcast(REMETENTE, { body: 'aviso geral' });

    expect(m.events.emit).toHaveBeenCalledWith('messages.changed', { todos: true }, ['m2']);
    expect(m.events.emit).toHaveBeenCalledWith('notifications.changed', { todos: true });
  });

  it('marcar como lida avisa só quem leu', async () => {
    const m = montar();
    m.prisma.message.findUnique.mockResolvedValue({
      id: 'm1',
      recipientId: DESTINO,
      senderId: REMETENTE,
      isBroadcast: false,
      starredAt: null,
    });
    m.prisma.message.update.mockResolvedValue({ id: 'm1' });

    await m.service.markRead('m1', DESTINO);

    expect(m.events.emit).toHaveBeenCalledWith('messages.changed', { usuarios: [DESTINO] }, ['m1']);
  });
});
