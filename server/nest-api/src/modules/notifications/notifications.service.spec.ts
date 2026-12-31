import { NotificationsService } from './notifications.service';
import type { PrismaService } from '../../config/prisma.module';
import type { EventsBusService } from '../events/events.service';

/**
 * A central de notificações publica no barramento (ADR 0016).
 *
 * `create` é o ponto único por onde todo aviso nasce — é lá que o evento entra,
 * e não em cada um dos dez chamadores. Marcar como lida também muda o contador,
 * então também avisa.
 */
function montar() {
  const prisma = {
    notification: {
      create: jest.fn().mockResolvedValue({ id: 'n1' }),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const events = { emit: jest.fn().mockReturnValue(true) };
  const service = new NotificationsService(
    prisma as unknown as PrismaService,
    events as unknown as EventsBusService,
  );
  return { prisma, events, service };
}

const USUARIO = '11111111-1111-4111-8111-111111111111';

describe('NotificationsService — publicação no barramento', () => {
  it('aviso novo avisa o dono da central', async () => {
    const m = montar();

    await m.service.create(USUARIO, { title: 'Nova tarefa', body: 'te atribuíram uma tarefa' });

    expect(m.events.emit).toHaveBeenCalledWith('notifications.changed', { usuarios: [USUARIO] }, ['n1']);
  });

  it('marcar todas como lidas avisa o dono da central', async () => {
    const m = montar();

    await m.service.markAllRead(USUARIO);

    expect(m.events.emit).toHaveBeenCalledWith('notifications.changed', { usuarios: [USUARIO] });
  });
});
