import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CalendarEventsService } from './calendar_events.service';

/**
 * Agenda (#168): quem edita o evento de quem, e o que o cancelamento limpa.
 *
 * As duas regras que doem quando erram: só quem criou (ou owner/admin/manager)
 * mexe no evento, e cancelar apaga as notificações antigas e avisa os
 * participantes na mesma transação — senão sobra aviso de evento que não existe
 * mais (#466).
 */
describe('CalendarEventsService', () => {
  const evento = {
    id: 'e1',
    title: 'Planejamento',
    description: null,
    date: '2027-01-05',
    time: '10:00',
    endTime: '11:00',
    color: 'var(--blue)',
    type: 'meeting',
    createdAt: new Date(),
    updatedAt: new Date(),
    creator: { id: 'u1', name: 'Ana', initials: 'AB' },
    attendees: [
      { user: { id: 'u1', name: 'Ana', initials: 'AB', avatarGradient: 'g' } },
      { user: { id: 'u2', name: 'Bia', initials: 'BB', avatarGradient: 'g' } },
    ],
  };

  function montar(usuario: { id: string; roleName: string } = { id: 'u1', roleName: 'junior_dev' }) {
    const tx = {
      notification: { deleteMany: jest.fn().mockResolvedValue({ count: 2 }), createMany: jest.fn() },
      calendarEvent: { update: jest.fn().mockResolvedValue({}) },
    };

    const prisma = {
      calendarEvent: {
        findMany: jest.fn().mockResolvedValue([evento]),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(evento),
        update: jest.fn().mockResolvedValue(evento),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue(usuario),
        findMany: jest.fn().mockResolvedValue([{ id: 'u1' }, { id: 'u2' }, { id: 'u3' }]),
      },
      notification: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        findMany:   jest.fn().mockResolvedValue([]),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      activity: { create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn((fn: (t: unknown) => unknown) => fn(tx)),
    };

    return { service: new CalendarEventsService(prisma as never, { emit: jest.fn() } as never), prisma, tx };
  }

  it('lista só os eventos da pessoa e achata os participantes', async () => {
    const { service, prisma } = montar();

    const lista = await service.findAll('u2');

    expect(prisma.calendarEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          deletedAt: null,
          OR: [{ creatorId: 'u2' }, { attendees: { some: { userId: 'u2' } } }],
        }),
      }),
    );
    expect(lista[0].attendees).toEqual([
      { id: 'u1', name: 'Ana', initials: 'AB', avatarGradient: 'g' },
      { id: 'u2', name: 'Bia', initials: 'BB', avatarGradient: 'g' },
    ]);
  });

  describe('janela de datas (auditoria P5)', () => {
    const data = (ano: number, mes: number, dia: number) =>
      new Date(Date.UTC(ano, mes, dia)).toISOString().slice(0, 10);

    it('sem janela, o padrão é o mês atual com um mês de folga para cada lado', async () => {
      const { service, prisma } = montar();
      const hoje = new Date();
      const ano = hoje.getFullYear();
      const mes = hoje.getMonth();

      await service.findAll('u1');

      const consulta = prisma.calendarEvent.findMany.mock.calls[0][0];
      expect(consulta.where.date).toEqual({
        gte: data(ano, mes - 1, 1),
        lte: data(ano, mes + 2, 0),
      });
      // Teto de segurança: a leitura nunca volta sem `take`.
      expect(consulta.take).toBe(500);
    });

    it('a janela pedida vai direto para o filtro de data', async () => {
      const { service, prisma } = montar();

      await service.findAll('u1', { from: '2027-01-01', to: '2027-03-31' });

      expect(prisma.calendarEvent.findMany.mock.calls[0][0].where.date).toEqual({
        gte: '2027-01-01',
        lte: '2027-03-31',
      });
    });

    it('data fora do formato é 400, não um filtro silencioso', async () => {
      const { service, prisma } = montar();

      await expect(service.findAll('u1', { from: '01/01/2027' })).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(prisma.calendarEvent.findMany).not.toHaveBeenCalled();
    });

    it('janela invertida é 400', async () => {
      const { service } = montar();

      await expect(
        service.findAll('u1', { from: '2027-03-31', to: '2027-01-01' }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  it('sem lista de convidados, o evento é só de quem criou e ninguém é notificado', async () => {
    const { service, prisma } = montar();

    await service.create({ title: 'Planejamento', date: '2027-01-05' }, 'u1');

    const criado = prisma.calendarEvent.create.mock.calls[0][0];
    // Antes, sem convidados, o serviço inscrevia todos os usuários ativos e
    // notificava cada um: um evento pessoal aparecia na agenda da empresa.
    expect(criado.data.attendees.create.map((a: { userId: string }) => a.userId)).toEqual(['u1']);
    expect(prisma.notification.createMany).not.toHaveBeenCalled();
    // E não precisa mais varrer a tabela de usuários para descobrir quem avisar.
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it('com lista de convidados, inclui o criador e não repete', async () => {
    const { service, prisma } = montar();
    // attendeeIds é validado como UUID na entrada, então os ids do payload são UUIDs de verdade.
    const ana = '11111111-1111-4111-8111-111111111111';
    const bia = '22222222-2222-4222-8222-222222222222';

    await service.create({ title: 'Planejamento', date: '2027-01-05', attendeeIds: [ana, bia] }, ana);

    const criado = prisma.calendarEvent.create.mock.calls[0][0];
    expect(criado.data.attendees.create.map((a: { userId: string }) => a.userId)).toEqual([ana, bia]);
  });

  it('quem não criou o evento não edita, a não ser que seja admin', async () => {
    const { service, prisma } = montar({ id: 'u2', roleName: 'junior_dev' });
    prisma.calendarEvent.findUnique.mockResolvedValue({ creatorId: 'u1', title: 'Planejamento' });

    await expect(service.update('e1', { title: 'Outro' }, 'u2', 'junior_dev')).rejects.toBeInstanceOf(
      ForbiddenException,
    );

    const admin = montar({ id: 'u2', roleName: 'admin' });
    admin.prisma.calendarEvent.findUnique.mockResolvedValue({ creatorId: 'u1', title: 'Planejamento' });

    await expect(admin.service.update('e1', { title: 'Outro' }, 'u2', 'admin')).resolves.toBeDefined();
  });

  describe('aviso só quando o evento muda (auditoria)', () => {
    const gravado = {
      creatorId: 'u1',
      title: 'Planejamento',
      description: null,
      date: '2027-01-05',
      time: '10:00',
      endTime: '11:00',
      color: 'var(--blue)',
      type: 'meeting',
    };

    it('PATCH com os mesmos valores não escreve nem notifica ninguém', async () => {
      const { service, prisma } = montar();
      prisma.calendarEvent.findUnique
        .mockResolvedValueOnce(gravado)   // leitura da comparação
        .mockResolvedValueOnce(evento);   // leitura do evento para a resposta

      const salvo = await service.update(
        'e1',
        { title: 'Planejamento', date: '2027-01-05', time: '10:00', endTime: '11:00', color: 'var(--blue)', type: 'meeting' },
        'u1',
        'junior_dev',
      );

      expect(prisma.calendarEvent.update).not.toHaveBeenCalled();
      expect(prisma.notification.createMany).not.toHaveBeenCalled();
      expect(prisma.notification.updateMany).not.toHaveBeenCalled();
      expect(salvo.id).toBe('e1');
    });

    it('PATCH com mudança real avisa os participantes, menos quem editou', async () => {
      const { service, prisma } = montar();
      prisma.calendarEvent.findUnique.mockResolvedValue(gravado);

      await service.update('e1', { time: '12:00' }, 'u1', 'junior_dev');

      expect(prisma.calendarEvent.update).toHaveBeenCalled();
      const avisados = prisma.notification.createMany.mock.calls[0][0].data.map(
        (n: { userId: string }) => n.userId,
      );
      expect(avisados).toEqual(['u2']);
    });

    it('o papel vem do JWT: editar não consulta a tabela de usuários', async () => {
      const { service, prisma } = montar();
      prisma.calendarEvent.findUnique.mockResolvedValue(gravado);

      await service.update('e1', { time: '12:00' }, 'u1', 'junior_dev');

      expect(prisma.user.findUnique).not.toHaveBeenCalled();
    });

    it('o aviso que ainda está no sino é atualizado, não duplicado', async () => {
      const { service, prisma } = montar();
      prisma.calendarEvent.findUnique.mockResolvedValue(gravado);
      prisma.notification.findMany.mockResolvedValue([{ id: 'n1', userId: 'u2' }]);

      await service.update('e1', { time: '12:00' }, 'u1', 'junior_dev');

      expect(prisma.notification.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: { in: ['n1'] } } }),
      );
      expect(prisma.notification.createMany).not.toHaveBeenCalled();
    });
  });

  it('evento que não existe é 404 em editar e em remover', async () => {
    const { service } = montar();

    await expect(service.update('nada', { title: 'x' }, 'u1', 'junior_dev')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('nada', 'u1', 'junior_dev')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('cancelar limpa os avisos antigos, avisa os outros e faz soft delete', async () => {
    const { service, prisma, tx } = montar();
    prisma.calendarEvent.findUnique.mockResolvedValue({
      creatorId: 'u1',
      title: 'Planejamento',
      attendees: [{ userId: 'u1' }, { userId: 'u2' }],
      notifications: [{ id: 'n1' }],
    });

    await expect(service.remove('e1', 'u1', 'junior_dev')).resolves.toEqual({
      message: 'Evento removido e notificações limpas',
    });

    expect(tx.notification.deleteMany).toHaveBeenCalledWith({ where: { calendarEventId: 'e1' } });
    const avisados = tx.notification.createMany.mock.calls[0][0].data.map(
      (n: { userId: string }) => n.userId,
    );
    expect(avisados).toEqual(['u2']);
    expect(tx.calendarEvent.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'e1' }, data: { deletedAt: expect.any(Date) } }),
    );
  });

  it('quem não criou o evento não cancela', async () => {
    const { service, prisma, tx } = montar({ id: 'u2', roleName: 'junior_dev' });
    prisma.calendarEvent.findUnique.mockResolvedValue({
      creatorId: 'u1',
      title: 'Planejamento',
      attendees: [],
      notifications: [],
    });

    await expect(service.remove('e1', 'u2', 'junior_dev')).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.notification.deleteMany).not.toHaveBeenCalled();
  });
});

/**
 * A agenda publica a mudança para criador e participantes (ADR 0016).
 *
 * A audiência tem de ser a mesma da leitura: `findAll` filtra por criador ou
 * participante, então quem não é nenhum dos dois não pode receber o evento.
 */
describe('CalendarEventsService publica a mudança', () => {
  const U1 = '11111111-1111-4111-8111-111111111111';
  const U2 = '22222222-2222-4222-8222-222222222222';

  const evento = {
    id: 'e1',
    title: 'Planejamento',
    description: null,
    date: '2027-01-05',
    time: '10:00',
    endTime: '11:00',
    color: 'var(--blue)',
    type: 'meeting',
    createdAt: new Date(),
    updatedAt: new Date(),
    creator: { id: U1, name: 'Ana', initials: 'AB' },
    attendees: [{ user: { id: U2, name: 'Bia', initials: 'BB', avatarGradient: 'g' } }],
  };

  function montar() {
    const prisma = {
      calendarEvent: {
        findUnique: jest.fn().mockResolvedValue({ creatorId: U1, title: evento.title }),
        create: jest.fn().mockResolvedValue(evento),
        update: jest.fn().mockResolvedValue(evento),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({ name: 'Ana', roleName: 'junior_dev' }),
        findMany: jest.fn().mockResolvedValue([{ id: U1 }, { id: U2 }]),
      },
      notification: {
        findMany:   jest.fn().mockResolvedValue([]),
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
        update:     jest.fn().mockResolvedValue({}),
      },
      activity: { create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn((fn: (t: unknown) => unknown) => fn({
        notification: { deleteMany: jest.fn(), createMany: jest.fn() },
        calendarEvent: { update: jest.fn() },
      })),
    };
    const events = { emit: jest.fn().mockReturnValue(true) };
    const service = new CalendarEventsService(prisma as never, events as never);
    return { prisma, events, service };
  }

  it('criar avisa criador e participantes, e a central de quem foi avisado', async () => {
    const m = montar();

    await m.service.create({ title: 'Planejamento', date: '2027-01-05', attendeeIds: [U2] }, U1);

    expect(m.events.emit).toHaveBeenCalledWith(
      'calendar.changed',
      { usuarios: [U1, U2] },
      ['e1'],
    );
    expect(m.events.emit).toHaveBeenCalledWith('notifications.changed', { usuarios: [U2] }, ['e1']);
  });

  it('cancelar avisa criador e participantes depois do commit', async () => {
    const m = montar();
    m.prisma.calendarEvent.findUnique.mockResolvedValue({
      creatorId: U1,
      title: 'Planejamento',
      attendees: [{ userId: U2 }],
      notifications: [],
    });

    await m.service.remove('e1', U1, 'junior_dev');

    expect(m.events.emit).toHaveBeenCalledWith(
      'calendar.changed',
      { usuarios: [U1, U2] },
      ['e1'],
    );
  });
});
