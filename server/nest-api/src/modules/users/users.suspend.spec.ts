import { UsersService } from './users.service';

/**
 * Suspender conta encerra as sessões de todos os aparelhos.
 *
 * Antes, `suspend()` zerava `User.refreshToken` e deixava as linhas de `Session`
 * de pé: o aparelho suspenso continuava renovando pelo caminho por dispositivo.
 * Este teste trava as duas coisas ao mesmo tempo — a suspensão e o encerramento.
 */
describe('suspender conta', () => {
  const alvo = { id: 'user-2', name: 'Pessoa', email: 'p@exemplo.com', accountStatus: 'suspended' };

  function montar() {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue({ ...alvo, accountStatus: 'active' }),
        update: jest.fn().mockResolvedValue(alvo),
      },
      session: { deleteMany: jest.fn().mockResolvedValue({ count: 3 }) },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
      $transaction: jest.fn((operacoes: Promise<unknown>[]) => Promise.all(operacoes)),
    };
    const events = { emit: jest.fn() };

    return { service: new UsersService(prisma as never, events as never), prisma, events };
  }

  it('marca a conta como suspensa e encerra as sessões na mesma transação', async () => {
    const { service, prisma, events } = montar();

    const resultado = await service.suspend('user-2', 'admin-1', '127.0.0.1');

    expect(resultado).toEqual(alvo);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-2' },
        data: { accountStatus: 'suspended', refreshToken: null, refreshTokenExp: null },
      }),
    );
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-2' } });
    expect(prisma.auditLog.create).toHaveBeenCalled();
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(events.emit).toHaveBeenCalledWith('user.changed', { todos: true }, ['user-2']);
  });
});
