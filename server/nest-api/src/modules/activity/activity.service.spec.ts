import { BadRequestException } from '@nestjs/common';
import { ActivityService } from './activity.service';

/**
 * Feed de atividade (#168): a validação de `limit` e o tempo relativo.
 *
 * `formatTime` é o tipo de função que erra em silêncio — "Há 1 dias" numa tela
 * ninguém percebe no code review, mas aparece para o usuário.
 */
describe('ActivityService', () => {
  const linha = {
    id: 'a1',
    text: 'moveu 3 tarefas para {Concluída}',
    boldParts: ['Concluída'],
    dotColor: 'var(--blue)',
    createdAt: new Date(),
    user: { id: 'u1', name: 'Ana', initials: 'AB', avatarGradient: 'linear-gradient()' },
  };

  function montar(linhas: unknown[] = [linha]) {
    const prisma = {
      activity: { findMany: jest.fn().mockResolvedValue(linhas) },
    };
    return { service: new ActivityService(prisma as never), prisma };
  }

  it('recusa limite que não é inteiro nem negativo', async () => {
    const { service, prisma } = montar();

    await expect(service.findAll(Number.NaN)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.findAll(-1)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.activity.findMany).not.toHaveBeenCalled();
  });

  it('devolve a linha com o tempo relativo e o instante', async () => {
    const { service, prisma } = montar();

    const [resultado] = await service.findAll(20);

    expect(prisma.activity.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ take: 20, orderBy: { createdAt: 'desc' } }),
    );
    expect(resultado).toMatchObject({
      id: 'a1',
      boldParts: ['Concluída'],
      user: expect.objectContaining({ name: 'Ana' }),
      createdAt: linha.createdAt,
    });
    expect(resultado.time).toMatch(/^Há /);
  });

  it('escreve o tempo em minutos, horas e dias', async () => {
    const agora = Date.now();
    jest.spyOn(Date, 'now').mockReturnValue(agora);

    const { service } = montar([
      { ...linha, id: 'min', createdAt: new Date(agora - 5 * 60_000) },
      { ...linha, id: 'hora', createdAt: new Date(agora - 3 * 3_600_000) },
      { ...linha, id: 'dia', createdAt: new Date(agora - 2 * 86_400_000) },
      { ...linha, id: 'quase-hora', createdAt: new Date(agora - 59 * 60_000) },
      { ...linha, id: 'quase-dia', createdAt: new Date(agora - 23 * 3_600_000) },
    ]);

    const feed = await service.findAll(20);
    const tempo = Object.fromEntries(feed.map(l => [l.id, l.time]));

    expect(tempo.min).toBe('Há 5 min');
    expect(tempo['quase-hora']).toBe('Há 59 min');
    expect(tempo.hora).toBe('Há 3h');
    expect(tempo['quase-dia']).toBe('Há 23h');
    expect(tempo.dia).toBe('Há 2 dias');

    jest.restoreAllMocks();
  });
});
