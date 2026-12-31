import { ConflictException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../../config/prisma.module';
import type { EventsBusService } from '../events/events.service';
import { UsersService } from './users.service';

type Mocks = ReturnType<typeof montar>;

function montar() {
  const prisma = {
    user: {
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
    auditLog: { create: jest.fn() },
  };
  const events = { emit: jest.fn() };
  const service = new UsersService(prisma as unknown as PrismaService, events as unknown as EventsBusService);
  return { prisma, events, service };
}

describe('UsersService.deleteOwnAccount — autoexclusão', () => {
  let m: Mocks;

  beforeEach(() => {
    m = montar();
    m.prisma.user.update.mockResolvedValue({ id: 'u1' });
    m.prisma.auditLog.create.mockResolvedValue({});
  });

  it('remove a própria conta com soft delete, zera o refresh e registra o audit', async () => {
    m.prisma.user.findUnique.mockResolvedValue({ id: 'u1', roleName: 'employee', deletedAt: null });

    const resposta = await m.service.deleteOwnAccount('u1', '203.0.113.9');

    expect(resposta).toEqual({ message: 'Conta removida' });

    const [atualizacao] = m.prisma.user.update.mock.calls[0];
    expect(atualizacao.where).toEqual({ id: 'u1' });
    expect(atualizacao.data.accountStatus).toBe('deleted');
    expect(atualizacao.data.deletedAt).toBeInstanceOf(Date);
    expect(atualizacao.data.refreshToken).toBeNull();
    expect(atualizacao.data.refreshTokenExp).toBeNull();

    const [auditoria] = m.prisma.auditLog.create.mock.calls[0];
    expect(auditoria.data).toMatchObject({
      userId: 'u1',
      action: 'user_delete',
      resource: 'users',
      resourceId: 'u1',
      ipAddress: '203.0.113.9',
      metadata: { self: true },
    });

    expect(m.events.emit).toHaveBeenCalledWith('user.changed', { todos: true }, ['u1']);
  });

  it('só toca na conta do dono do token, nunca em outra', async () => {
    m.prisma.user.findUnique.mockResolvedValue({ id: 'u1', roleName: 'employee', deletedAt: null });

    await m.service.deleteOwnAccount('u1', '203.0.113.9');

    for (const [chamada] of m.prisma.user.update.mock.calls) {
      expect(chamada.where).toEqual({ id: 'u1' });
    }
    for (const [chamada] of m.prisma.auditLog.create.mock.calls) {
      expect(chamada.data.userId).toBe('u1');
      expect(chamada.data.resourceId).toBe('u1');
    }
  });

  it('recusa o último owner ativo, que deixaria a conta sem administração', async () => {
    m.prisma.user.findUnique.mockResolvedValue({ id: 'dono', roleName: 'owner', deletedAt: null });
    m.prisma.user.count.mockResolvedValue(0);

    await expect(m.service.deleteOwnAccount('dono', '203.0.113.9')).rejects.toThrow(ConflictException);
    await expect(m.service.deleteOwnAccount('dono', '203.0.113.9')).rejects.toThrow(
      'O último owner da conta não pode se excluir',
    );
    expect(m.prisma.user.update).not.toHaveBeenCalled();
    expect(m.prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it('deixa o owner sair quando existe outro owner ativo', async () => {
    m.prisma.user.findUnique.mockResolvedValue({ id: 'dono', roleName: 'owner', deletedAt: null });
    m.prisma.user.count.mockResolvedValue(1);

    await expect(m.service.deleteOwnAccount('dono', '203.0.113.9')).resolves.toEqual({
      message: 'Conta removida',
    });
    expect(m.prisma.user.update).toHaveBeenCalled();
  });

  it('não consulta a contagem de owners para cargo que não é owner', async () => {
    m.prisma.user.findUnique.mockResolvedValue({ id: 'u1', roleName: 'admin', deletedAt: null });

    await m.service.deleteOwnAccount('u1', '203.0.113.9');

    expect(m.prisma.user.count).not.toHaveBeenCalled();
  });

  it('deixa a conta pending se excluir, como qualquer outra', async () => {
    m.prisma.user.findUnique.mockResolvedValue({ id: 'novo', roleName: 'pending', deletedAt: null });

    await expect(m.service.deleteOwnAccount('novo', '203.0.113.9')).resolves.toEqual({
      message: 'Conta removida',
    });
  });

  it('conta que já não existe é 404, não 500', async () => {
    m.prisma.user.findUnique.mockResolvedValue(null);

    await expect(m.service.deleteOwnAccount('fantasma', '203.0.113.9')).rejects.toThrow(NotFoundException);
    expect(m.prisma.user.update).not.toHaveBeenCalled();
  });

  it('conta já removida é 404: a segunda chamada não audita de novo', async () => {
    m.prisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      roleName: 'employee',
      deletedAt: new Date('2026-12-01T10:00:00Z'),
    });

    await expect(m.service.deleteOwnAccount('u1', '203.0.113.9')).rejects.toThrow(NotFoundException);
    expect(m.prisma.user.update).not.toHaveBeenCalled();
    expect(m.prisma.auditLog.create).not.toHaveBeenCalled();
  });
});
