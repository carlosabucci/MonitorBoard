import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TeamService } from './team.service';

/**
 * Comentários da página da pessoa, sem banco: o Prisma é dublado.
 *
 * O que importa aqui é o que o serviço decide antes de chegar ao banco — pessoa
 * inexistente vira 404 em vez de lista vazia, e corpo vazio não vira comentário.
 * O SQL em si é assunto do teste de integração da #842.
 */
describe('comentários da pessoa', () => {
  const prisma = {
    user: { findFirst: jest.fn() },
    personComment: { findMany: jest.fn(), create: jest.fn() },
  };

  const servico = new TeamService(prisma as never);

  const pessoa = { id: 'pessoa-1' };
  const autor = 'autor-1';
  const comentario = {
    id: 'comentario-1',
    body: 'Combinado para segunda.',
    createdAt: new Date('2026-12-30T12:00:00.000Z'),
    author: { id: autor, name: 'Ana', initials: 'AR', avatarGradient: '', avatarUrl: null },
  };

  beforeEach(() => jest.clearAllMocks());

  it('lista os comentários da pessoa, mais recentes primeiro', async () => {
    prisma.user.findFirst.mockResolvedValue(pessoa);
    prisma.personComment.findMany.mockResolvedValue([comentario]);

    const lista = await servico.listComments('pessoa-1');

    expect(lista).toEqual([comentario]);
    expect(prisma.personComment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { subjectId: 'pessoa-1' },
        orderBy: { createdAt: 'desc' },
      }),
    );
  });

  it('pessoa inexistente ou apagada é 404, não lista vazia', async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(servico.listComments('nao-existe')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.personComment.findMany).not.toHaveBeenCalled();
  });

  it('grava o comentário com o autor de quem chamou', async () => {
    prisma.user.findFirst.mockResolvedValue(pessoa);
    prisma.personComment.create.mockResolvedValue(comentario);

    await servico.addComment('pessoa-1', autor, { body: '  Combinado para segunda.  ' });

    expect(prisma.personComment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { subjectId: 'pessoa-1', authorId: autor, body: 'Combinado para segunda.' },
      }),
    );
  });

  it('corpo vazio não vira comentário', async () => {
    prisma.user.findFirst.mockResolvedValue(pessoa);

    await expect(servico.addComment('pessoa-1', autor, { body: '   ' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(prisma.personComment.create).not.toHaveBeenCalled();
  });

  it('corpo acima de 2000 caracteres é recusado com o motivo', async () => {
    prisma.user.findFirst.mockResolvedValue(pessoa);

    await expect(
      servico.addComment('pessoa-1', autor, { body: 'a'.repeat(2001) }),
    ).rejects.toThrow(/2000/);
    expect(prisma.personComment.create).not.toHaveBeenCalled();
  });

  it('não comenta na página de quem não existe', async () => {
    prisma.user.findFirst.mockResolvedValue(null);

    await expect(servico.addComment('nao-existe', autor, { body: 'oi' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.personComment.create).not.toHaveBeenCalled();
  });
});
