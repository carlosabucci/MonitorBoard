import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { AuthService } from './auth.service';
import { PrismaService } from '../../config/prisma.module';
import { MailService } from '../../shared/mail/mail.service';
import { hashPassword } from '../../shared/utils/bcrypt';

/**
 * O bloqueio por tentativas existe de verdade.
 *
 * `handleFailedLogin` gravava `lastFailedLoginIp`, campo que não existe no
 * schema: o Prisma recusava o update e o `.catch(() => null)` escondia a falha,
 * então `failedLoginCount` nunca subia e o bloqueio de 10 tentativas nunca
 * disparava. Este teste vai até o bloqueio, que é o que o contador serve para
 * fazer.
 */
describe('AuthService: bloqueio por tentativas', () => {
  const SENHA = 'SenhaCerta123!';

  async function montar(contadorInicial: number) {
    const usuario = {
      id: 'u-1',
      email: 'pessoa@example.com',
      passwordHash: await hashPassword(SENHA),
      accountStatus: 'active',
      roleName: 'employee',
      failedLoginCount: contadorInicial,
      failedLoginResetAt: null as Date | null,
      lastFailedLoginAt: null as Date | null,
      twoFactorEnabled: false,
    };

    const prisma = {
      user: {
        findUnique: jest.fn().mockResolvedValue(usuario),
        update: jest.fn(async ({ data }: { data: Record<string, unknown> }) => {
          Object.assign(usuario, data);
          return usuario;
        }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };

    const modulo = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: prisma },
        { provide: JwtService, useValue: { signAsync: jest.fn().mockResolvedValue('token') } },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        { provide: MailService, useValue: { sendLoginAlert: jest.fn().mockResolvedValue(undefined) } },
      ],
    }).compile();

    return { servico: modulo.get(AuthService), prisma, usuario };
  }

  it('senha errada incrementa o contador em vez de ser engolida', async () => {
    const { servico, prisma, usuario } = await montar(3);

    await expect(
      servico.login({ email: usuario.email, password: 'errada' } as never, '10.0.0.1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    expect(usuario.failedLoginCount).toBe(4);
  });

  it('na décima tentativa falha, a conta fica bloqueada', async () => {
    const { servico, usuario } = await montar(9);

    await expect(
      servico.login({ email: usuario.email, password: 'errada' } as never, '10.0.0.1'),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(usuario.failedLoginCount).toBe(10);

    // A próxima tentativa, mesmo com a senha certa, bate no bloqueio.
    await expect(
      servico.login({ email: usuario.email, password: SENHA } as never, '10.0.0.1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
