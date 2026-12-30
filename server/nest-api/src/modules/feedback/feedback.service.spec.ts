import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { FeedbackService } from './feedback.service';

/**
 * Feedback (#168): quem entra, quem muda o status e quem apaga.
 *
 * A tela de feedback é uma caixa de sugestões interna: o acesso é por lista
 * branca do owner, e não por cargo. As regras aqui são todas de permissão, e é
 * onde errar calado custa caro — deixar alguém de fora é constrangedor, deixar
 * alguém de mais dentro é pior.
 */
describe('FeedbackService', () => {
  const prisma = {
    feedbackAccess: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
      delete: jest.fn(),
    },
    feedback: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    user: { findUnique: jest.fn(), findMany: jest.fn() },
  };

  const servico = new FeedbackService(prisma as never);

  const pedido = {
    title: 'Botão não responde',
    description: 'O botão de salvar não faz nada quando o formulário está vazio.',
    type: 'bug_report' as const,
  };

  beforeEach(() => jest.clearAllMocks());

  describe('acesso', () => {
    it('owner entra sempre, sem consultar a lista branca', async () => {
      await expect(servico.checkAccess('u1', 'owner')).resolves.toEqual({ hasAccess: true, isOwner: true });
      expect(prisma.feedbackAccess.findUnique).not.toHaveBeenCalled();
    });

    it('quem está na lista branca entra', async () => {
      prisma.feedbackAccess.findUnique.mockResolvedValue({ userId: 'u2' });

      await expect(servico.checkAccess('u2', 'junior_dev')).resolves.toEqual({
        hasAccess: true,
        isOwner: false,
      });
    });

    it('quem não está na lista branca não entra, nem sendo admin', async () => {
      prisma.feedbackAccess.findUnique.mockResolvedValue(null);

      await expect(servico.checkAccess('u3', 'admin')).resolves.toEqual({
        hasAccess: false,
        isOwner: false,
      });
    });

    it('sem acesso, ler e criar são 403', async () => {
      prisma.feedbackAccess.findUnique.mockResolvedValue(null);

      await expect(servico.getFeedback('u3', 'admin')).rejects.toBeInstanceOf(ForbiddenException);
      await expect(servico.createFeedback(pedido, 'u3', 'admin')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      expect(prisma.feedback.findMany).not.toHaveBeenCalled();
      expect(prisma.feedback.create).not.toHaveBeenCalled();
    });
  });

  describe('gerenciar a lista branca', () => {
    it('só o owner concede, e não para si mesmo', async () => {
      await expect(servico.grantAccess('u2', 'u1', 'admin')).rejects.toBeInstanceOf(ForbiddenException);

      prisma.feedbackAccess.findUnique.mockResolvedValue(null);
      await expect(servico.grantAccess('u1', 'u1', 'owner')).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('conceder para quem não existe é 404', async () => {
      prisma.user.findUnique.mockResolvedValue(null);

      await expect(servico.grantAccess('fantasma', 'u1', 'owner')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });

    it('conceder duas vezes é 409, não duplica', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u2' });
      prisma.feedbackAccess.findUnique.mockResolvedValue({ userId: 'u2' });

      await expect(servico.grantAccess('u2', 'u1', 'owner')).rejects.toBeInstanceOf(ConflictException);
      expect(prisma.feedbackAccess.create).not.toHaveBeenCalled();
    });

    it('concede quando a pessoa existe e ainda não tem acesso', async () => {
      prisma.user.findUnique.mockResolvedValue({ id: 'u2' });
      prisma.feedbackAccess.findUnique.mockResolvedValue(null);
      prisma.feedbackAccess.create.mockResolvedValue({ userId: 'u2' });

      await expect(servico.grantAccess('u2', 'u1', 'owner')).resolves.toEqual({ userId: 'u2' });
      expect(prisma.feedbackAccess.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: { userId: 'u2', grantedBy: 'u1' } }),
      );
    });

    it('revogar sem acesso é 404; revogar o que existe remove', async () => {
      prisma.feedbackAccess.findUnique.mockResolvedValue(null);
      await expect(servico.revokeAccess('u2', 'owner')).rejects.toBeInstanceOf(NotFoundException);

      prisma.feedbackAccess.findUnique.mockResolvedValue({ userId: 'u2' });
      prisma.feedbackAccess.delete.mockResolvedValue({});
      await expect(servico.revokeAccess('u2', 'owner')).resolves.toEqual({
        message: 'Acesso revogado com sucesso',
      });
      expect(prisma.feedbackAccess.delete).toHaveBeenCalledWith({ where: { userId: 'u2' } });
    });

    it('a lista de usuários marca quem já tem acesso', async () => {
      prisma.feedbackAccess.findMany.mockResolvedValue([{ userId: 'u2' }]);
      prisma.user.findMany.mockResolvedValue([
        { id: 'u1', name: 'Ana' },
        { id: 'u2', name: 'Bia' },
      ]);

      const lista = await servico.getUsers('owner');

      expect(lista).toEqual([
        { id: 'u1', name: 'Ana', hasAccess: false },
        { id: 'u2', name: 'Bia', hasAccess: true },
      ]);
    });
  });

  describe('criar', () => {
    beforeEach(() => prisma.feedbackAccess.findUnique.mockResolvedValue({ userId: 'u2' }));

    it('recusa corpo fora do formato antes de gravar', async () => {
      await expect(
        servico.createFeedback({ ...pedido, description: 'curto' }, 'u2', 'junior_dev'),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.feedback.create).not.toHaveBeenCalled();
    });

    it('grava com o autor de quem chamou e a prioridade padrão', async () => {
      prisma.feedback.create.mockResolvedValue({ id: 'f1' });

      await servico.createFeedback(pedido, 'u2', 'junior_dev');

      expect(prisma.feedback.create).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ ...pedido, priority: 'medium', authorId: 'u2' }) }),
      );
    });
  });

  describe('status', () => {
    it('só o owner muda o status, e status fora da lista é recusado', async () => {
      await expect(servico.updateStatus('f1', 'resolved', 'admin')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
      await expect(servico.updateStatus('f1', 'talvez', 'owner')).rejects.toBeInstanceOf(
        ForbiddenException,
      );
    });

    it('resolvido carimba a data; voltar atrás limpa o carimbo', async () => {
      prisma.feedback.findUnique.mockResolvedValue({ id: 'f1' });
      prisma.feedback.update.mockResolvedValue({ id: 'f1' });

      await servico.updateStatus('f1', 'resolved', 'owner');
      expect(prisma.feedback.update).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ status: 'resolved', resolvedAt: expect.any(Date) }) }),
      );

      await servico.updateStatus('f1', 'open', 'owner');
      expect(prisma.feedback.update).toHaveBeenLastCalledWith(
        expect.objectContaining({ data: { status: 'open', resolvedAt: null } }),
      );
    });
  });

  describe('apagar', () => {
    it('owner apaga qualquer um; autor apaga o próprio só enquanto está aberto', async () => {
      prisma.feedback.findUnique.mockResolvedValue({ id: 'f1', authorId: 'u2', status: 'resolved' });
      await expect(servico.deleteFeedback('f1', 'u2', 'junior_dev')).rejects.toBeInstanceOf(
        ForbiddenException,
      );

      prisma.feedback.delete.mockResolvedValue({});
      await expect(servico.deleteFeedback('f1', 'u9', 'owner')).resolves.toEqual({
        message: 'Feedback removido',
      });

      prisma.feedback.findUnique.mockResolvedValue({ id: 'f1', authorId: 'u2', status: 'open' });
      await expect(servico.deleteFeedback('f1', 'u2', 'junior_dev')).resolves.toEqual({
        message: 'Feedback removido',
      });
    });

    it('feedback que não existe é 404', async () => {
      prisma.feedback.findUnique.mockResolvedValue(null);
      await expect(servico.deleteFeedback('nada', 'u1', 'owner')).rejects.toBeInstanceOf(
        NotFoundException,
      );
    });
  });
});
