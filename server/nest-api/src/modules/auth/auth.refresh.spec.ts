import { UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';

/**
 * Refresh de conta suspensa ou removida.
 *
 * O defeito que este teste trava: a suspensão zerava `User.refreshToken`, mas as
 * linhas de `Session` continuavam de pé e o refresh por dispositivo não olhava o
 * estado da conta — então o aparelho seguia renovando. O token de acesso saía e
 * era recusado no `JwtStrategy`, mas a sessão ficava viva, e ao reativar a conta
 * o aparelho voltava sem passar pelo login.
 */
describe('refresh token e estado da conta', () => {
  const token = 'refresh-de-teste';
  const hash = bcrypt.hashSync(token, 4);
  const sessao = {
    id: 'sessao-1',
    userId: 'user-1',
    refreshTokenHash: hash,
    expiresAt: new Date(Date.now() + 3_600_000),
  };

  function montar(conta: Record<string, unknown>) {
    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(conta),
        update: jest.fn().mockResolvedValue({}),
      },
      session: {
        findUnique: jest.fn().mockResolvedValue(sessao),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue({}),
      },
    };
    const jwt = {
      verify: jest.fn().mockReturnValue({ sub: conta.id, jti: sessao.id }),
      sign: jest.fn().mockReturnValue('token-de-acesso-novo'),
    };
    const config = {
      getOrThrow: jest.fn().mockReturnValue('segredo-de-teste-com-32-caracteres'),
      get: jest.fn((_chave: string, padrao: unknown) => padrao),
    };
    const mail = { sendLoginAlert: jest.fn().mockResolvedValue(undefined) };

    return {
      auth: new AuthService(prisma as never, jwt as never, config as never, mail as never),
      prisma,
    };
  }

  const contaAtiva = { id: 'user-1', email: 'a@exemplo.com', roleName: 'admin', accountStatus: 'active', deletedAt: null };

  it('renova a sessão de uma conta ativa', async () => {
    const { auth, prisma } = montar(contaAtiva);

    await expect(auth.refreshToken(token)).resolves.toEqual({ accessToken: 'token-de-acesso-novo' });
    expect(prisma.session.deleteMany).not.toHaveBeenCalled();
  });

  it('recusa e encerra as sessões de uma conta suspensa', async () => {
    const { auth, prisma } = montar({ ...contaAtiva, accountStatus: 'suspended' });

    await expect(auth.refreshToken(token)).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(auth.refreshToken(token)).rejects.toThrow(/suspensa/i);

    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { refreshToken: null, refreshTokenExp: null },
    });
  });

  it('recusa e encerra as sessões de uma conta removida', async () => {
    const { auth, prisma } = montar({ ...contaAtiva, accountStatus: 'deleted' });

    await expect(auth.refreshToken(token)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
  });

  it('recusa conta ativa com deletedAt preenchido', async () => {
    const { auth, prisma } = montar({ ...contaAtiva, deletedAt: new Date() });

    await expect(auth.refreshToken(token)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { userId: 'user-1' } });
  });

  it('não renova sessão cujo hash não bate com o token', async () => {
    const { auth, prisma } = montar(contaAtiva);
    prisma.session.findUnique.mockResolvedValue({ ...sessao, refreshTokenHash: bcrypt.hashSync('outro', 4) });

    await expect(auth.refreshToken(token)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.deleteMany).toHaveBeenCalledWith({ where: { id: 'sessao-1' } });
  });
});
