import { BadRequestException } from '@nestjs/common';
import type { PrismaService } from '../../config/prisma.module';
import type { EventsBusService } from '../events/events.service';
import { CreateTaskSchema, TasksService } from './tasks.service';

/**
 * O corpo da tarefa sem título (#1148).
 *
 * `title` é obrigatório no `CreateTaskSchema` desde sempre, mas nada provava: quem
 * mexesse no schema podia trocar o 400 por um 500 no Prisma sem teste nenhum acusar.
 * O serviço recebe um Prisma de mentira porque a recusa acontece no `parseInput`,
 * antes de qualquer consulta — se ela deixar de acontecer, este teste falha.
 */
describe('criar tarefa sem título (#1148)', () => {
  const prismaDeMentira = {} as never;
  const barramentoDeMentira = { emit: jest.fn() } as unknown as EventsBusService;
  const servico = new TasksService(prismaDeMentira, barramentoDeMentira);
  const criador = '11111111-1111-4111-8111-111111111111';

  it('recusa corpo sem `title` com 400, não 500', async () => {
    const corpo = { description: 'sem título' };

    await expect(servico.create(corpo, criador)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('a mensagem do 400 diz qual campo faltou', async () => {
    const corpo = { description: 'sem título' };

    await expect(servico.create(corpo, criador)).rejects.toThrow(/title/);
  });

  it('recusa `title` vazio com 400', async () => {
    const corpo = { title: '' };

    await expect(servico.create(corpo, criador)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('recusa `title` só com espaço com 400 (#1151)', async () => {
    const corpo = { title: '   ' };

    await expect(servico.create(corpo, criador)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('título com espaço nas pontas entra aparado (#1151)', async () => {
    // O `trim` não pode virar recusa de título legítimo: só espaço some, o resto fica.
    const esquema = CreateTaskSchema;

    const resultado = esquema.safeParse({ title: '  Revisar contrato  ' });

    expect(resultado.success).toBe(true);
    expect(resultado.success && resultado.data.title).toBe('Revisar contrato');
  });
});

/**
 * A publicação da mudança de tarefa (ADR 0016).
 *
 * Tarefa é o dado mais quente da tela: quem cria, quem recebe e quem perde a
 * tarefa precisam saber na hora. O evento leva só o id, e a audiência é do
 * servidor — este arquivo confere que ela inclui o responsável anterior (senão
 * a tarefa fica na lista de quem deixou de ser responsável) e os cargos que
 * enxergam todas.
 */
describe('tarefa publica a mudança no barramento', () => {
  function montar() {
    const prisma = {
      user:      { findUnique: jest.fn() },
      task:      { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), delete: jest.fn() },
      activity:  { create: jest.fn() },
    };
    const events = { emit: jest.fn().mockReturnValue(true) };
    const servico = new TasksService(prisma as unknown as PrismaService, events as unknown as EventsBusService);
    return { prisma, events, servico };
  }

  // UUID de verdade: o schema valida `assigneeId` e um id inventado morre em 400.
  const U1 = '11111111-1111-4111-8111-111111111111';
  const U2 = '22222222-2222-4222-8222-222222222222';
  const U3 = '33333333-3333-4333-8333-333333333333';

  const tarefa = (extra: Record<string, unknown> = {}) => ({
    id: 't1',
    title: 'Revisar contrato',
    creator: { id: U1 },
    assignee: { id: U2 },
    ...extra,
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('criar avisa criador, responsável e os cargos que veem tudo', async () => {
    const m = montar();
    m.prisma.user.findUnique.mockResolvedValue({ name: 'Ana' });
    m.prisma.task.create.mockResolvedValue(tarefa());
    m.prisma.activity.create.mockResolvedValue({});

    await m.servico.create({ title: 'Revisar contrato', assigneeId: U2 }, U1);

    expect(m.events.emit).toHaveBeenCalledWith(
      'tasks.changed',
      { usuarios: [U1, U2], cargos: ['owner', 'admin', 'manager'] },
      ['t1'],
    );
  });

  it('trocar o responsável avisa também quem era o responsável antes', async () => {
    const m = montar();
    m.prisma.task.findUnique.mockResolvedValue({ id: 't1', creatorId: U1, assigneeId: U2 });
    m.prisma.task.update.mockResolvedValue(tarefa({ assignee: { id: U3 } }));

    await m.servico.update('t1', { done: true }, U1, 'employee');

    const [, escopo, ids] = m.events.emit.mock.calls[0];
    expect(escopo.usuarios).toEqual(expect.arrayContaining([U1, U2, U3]));
    expect(ids).toEqual(['t1']);
  });

  it('remover avisa criador e responsável', async () => {
    const m = montar();
    m.prisma.task.findUnique.mockResolvedValue({ creatorId: U1, assigneeId: U2 });
    m.prisma.task.update.mockResolvedValue({});

    await m.servico.remove('t1', U1, 'employee');

    expect(m.events.emit).toHaveBeenCalledWith(
      'tasks.changed',
      { usuarios: [U1, U2], cargos: ['owner', 'admin', 'manager'] },
      ['t1'],
    );
  });

  it('tarefa sem responsável não põe `undefined` na audiência', async () => {
    const m = montar();
    m.prisma.user.findUnique.mockResolvedValue({ name: 'Ana' });
    m.prisma.task.create.mockResolvedValue(tarefa({ assignee: null }));
    m.prisma.activity.create.mockResolvedValue({});

    await m.servico.create({ title: 'Sozinha' }, U1);

    const [, escopo] = m.events.emit.mock.calls[0];
    expect(escopo.usuarios).toEqual([U1]);
  });
});

/**
 * `GET /tasks/chart` — a série diária do gráfico da visão geral.
 *
 * A rota era chamada pelo app e não existia: o cliente caía num fallback que
 * carregava a lista inteira de tarefas para contar por dia em JS. Aqui a
 * contagem vem do banco, uma consulta só, com o mesmo escopo da lista.
 */
describe('gráfico de tarefas por dia', () => {
  function montar(linhas: { data: string; criadas: number; concluidas: number }[]) {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue(linhas) };
    const events = { emit: jest.fn() } as unknown as EventsBusService;
    return { service: new TasksService(prisma as never, events), prisma };
  }

  it('devolve um ponto por dia, com o rótulo do dia da semana', async () => {
    const { service } = montar([
      { data: '2027-01-04', criadas: 3, concluidas: 1 }, // segunda
      { data: '2027-01-05', criadas: 0, concluidas: 2 }, // terça
    ]);

    const serie = await service.getChart('u1', 'junior_dev', 7);

    expect(serie).toEqual([
      { day: 'Seg', date: '2027-01-04', created: 3, completed: 1 },
      { day: 'Ter', date: '2027-01-05', created: 0, completed: 2 },
    ]);
  });

  it('consulta o banco uma vez e não carrega tarefa nenhuma', async () => {
    const { service, prisma } = montar([]);

    await expect(service.getChart('u1', 'admin', 7)).resolves.toEqual([]);
    expect(prisma.$queryRaw).toHaveBeenCalledTimes(1);
  });

  it('quem não é admin leva o próprio recorte para o SQL; admin não', async () => {
    const comum = montar([]);
    await comum.service.getChart('u1', 'junior_dev', 7);
    const valoresDoComum = comum.prisma.$queryRaw.mock.calls[0].slice(1)
      .map((v: unknown) => JSON.stringify(v)).join(' ');
    expect(valoresDoComum).toContain('u1');

    const admin = montar([]);
    await admin.service.getChart('u1', 'owner', 7);
    const valoresDoAdmin = admin.prisma.$queryRaw.mock.calls[0].slice(1)
      .map((v: unknown) => JSON.stringify(v)).join(' ');
    expect(valoresDoAdmin).not.toContain('u1');
  });
});
