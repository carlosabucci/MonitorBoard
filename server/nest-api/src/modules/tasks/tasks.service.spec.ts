import { BadRequestException } from '@nestjs/common';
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
  const servico = new TasksService(prismaDeMentira);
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
 * `GET /tasks/chart` — a série diária do gráfico da visão geral.
 *
 * A rota era chamada pelo app e não existia: o cliente caía num fallback que
 * carregava a lista inteira de tarefas para contar por dia em JS. Aqui a
 * contagem vem do banco, uma consulta só, com o mesmo escopo da lista.
 */
describe('gráfico de tarefas por dia', () => {
  function montar(linhas: { data: string; criadas: number; concluidas: number }[]) {
    const prisma = { $queryRaw: jest.fn().mockResolvedValue(linhas) };
    return { service: new TasksService(prisma as never), prisma };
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
