import {
  Injectable, UnauthorizedException, ConflictException,
  BadRequestException, NotFoundException, ForbiddenException,
  Logger, ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuditAction } from '@prisma/client';
import type { User } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import * as speakeasy from 'speakeasy';
import * as QRCode from 'qrcode';
import { PrismaService } from '../../config/prisma.module';
import { navegadorDe, sistemaDe } from '../../shared/utils/user-agent';
import { hashPassword, comparePassword } from '../../shared/utils/bcrypt';
import { MailService } from '../../shared/mail/mail.service';
import {
  LoginDto, RegisterDto, VerifyRegisterDto, ChangePasswordDto,
  ForgotPasswordDto, ResetPasswordDto, Verify2FADto,
} from './auth.schema';
import { abrirSegredo, chaveDoAmbiente, cifrarSegredo, SegredoTotpError } from '../../shared/totp-secret';

/**
 * Campos de bloqueio por tentativa. Não estão no model do Prisma hoje (por isso o
 * cast), mas ficam tipados: `any` aqui escondia erro de escrita e barrava o lint.
 */
type CamposDeBloqueio = {
  failedLoginCount?: number | null;
  failedLoginResetAt?: Date | string | null;
};

const REFRESH_TOKEN_DAYS  = 7;
const RESET_TOKEN_TTL_MS  = 60 * 60 * 1000;       // 1h
const TEMP_2FA_TOKEN_TTL  = '5m';
const PENDING_REG_TTL     = '10m';
const MAX_FAILED_ATTEMPTS = 10;
const LOCKOUT_MINUTES     = 15;

// Payload armazenado no pendingToken (JWT temporário de registro)
interface PendingRegistrationPayload {
  sub:         'pending_registration';
  email:       string;
  name:        string;
  passwordHash: string;
  inviteCode:  string;
  code:        string;            // código de 6 dígitos hasheado
  iat?:        number;
  exp?:        number;
}

/** Senha que ninguém usa: só existe para o hash abaixo ter o custo de um compare real. */
const SENHA_FALSA = 'dummy_plaintext_para_tempo_constante';

/**
 * Hash reserva, `$2b$12$` válido, da mesma senha, gerado com o próprio bcrypt.
 *
 * Existe para o caso de a geração no boot falhar (build do bcrypt nativo quebrado
 * no ambiente): sem ele a promessa rejeitada derrubava o processo no boot ou
 * virava 500 no login de e-mail inexistente — justamente o caminho que o
 * `dummyHash` atende.
 */
const HASH_FALSO_RESERVA = '$2b$12$h8Kcz0E2ssemR7geYFy/ZuWxV93Ks/Zyc7oaw9mAMgaaYVW2g/8AS';

const HASH_FALSO = hashPassword(SENHA_FALSA).catch(erro => {
  new Logger('AuthService').warn(
    `bcrypt indisponível para gerar o hash do dummyHash; usando o hash reserva: ${erro}`,
  );
  return HASH_FALSO_RESERVA;
});

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma:  PrismaService,
    private readonly jwt:     JwtService,
    private readonly config:  ConfigService,
    private readonly mail:    MailService,
  ) {}

  // ─── Token helpers ──────────────────────────────────────────────────────────

  private signAccess(sub: string, email: string, roleName: string, sessionId: string): string {
    return this.jwt.sign(
      { sub, email, roleName },
      {
        secret:    this.config.getOrThrow('JWT_SECRET'),
        expiresIn: this.config.get('JWT_EXPIRES_IN', '15m'),
        // O `jti` é o id da sessão: é ele que diz qual linha de `Session` é a atual,
        // no logout e em "encerrar sessão" por dispositivo (#502).
        jwtid:     sessionId,
        issuer:    this.config.get('APP_NAME', 'Inserth'),
        audience:  'inserth-client',
      },
    );
  }

  private signRefresh(sub: string, jti: string): string {
    return this.jwt.sign(
      { sub, jti },
      {
        secret:    this.config.getOrThrow('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get('JWT_REFRESH_EXPIRES_IN', '7d'),
        issuer:    this.config.get('APP_NAME', 'Inserth'),
        audience:  'inserth-client',
      },
    );
  }

  // ─── Brute-force helpers ─────────────────────────────────────────────────────

  private async handleFailedLogin(email: string, ip: string): Promise<never> {
    const user = await this.prisma.user.findUnique({ where: { email } });

    if (user) {
      const bloqueio = user as unknown as CamposDeBloqueio;
      const count    = bloqueio.failedLoginCount ?? 0;
      const resetAt = new Date(Date.now() + LOCKOUT_MINUTES * 60_000);

      // `lastFailedLoginIp` não existe no schema: o Prisma recusava o update
      // inteiro e o `.catch(() => null)` escondia a falha, então
      // `failedLoginCount` nunca subia e o bloqueio por tentativas nunca
      // acontecia. Aqui ficam só os campos que existem, e erro de escrita é
      // registrado em vez de engolido — perder o contador é perder o bloqueio.
      try {
        await this.prisma.user.update({
          where: { id: user.id },
          data: {
            failedLoginCount:   count + 1,
            failedLoginResetAt: resetAt,
            lastFailedLoginAt:  new Date(),
          },
        });
      } catch (erro) {
        this.logger.error(`não foi possível registrar a tentativa falha de ${user.id}`, erro as Error);
      }

      await this.prisma.auditLog.create({
        data: {
          userId:    user.id,
          action:    AuditAction.login,
          resource:  'auth',
          ipAddress: ip,
          metadata:  { email, failed: true, reason: 'invalid_credentials', attempt: count + 1 },
        },
      }).catch(() => null);
    } else {
      await this.prisma.auditLog.create({
        data: {
          action:    AuditAction.login,
          resource:  'auth',
          ipAddress: ip,
          metadata:  { failed: true, reason: 'invalid_credentials', email },
        },
      }).catch(() => null);
    }

    throw new UnauthorizedException('Email ou senha incorretos');
  }

  private isLocked(user: unknown): boolean {
    const bloqueio = user as CamposDeBloqueio;

    if (!bloqueio.failedLoginCount || bloqueio.failedLoginCount < MAX_FAILED_ATTEMPTS) return false;
    if (!bloqueio.failedLoginResetAt) return false;

    return new Date() < new Date(bloqueio.failedLoginResetAt);
  }

  private async resetFailedAttempts(userId: string): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginCount:   0,
        failedLoginResetAt: null,
        lastFailedLoginAt:  null,
      },
    }).catch(() => null);
  }

  // ─── Register — Etapa 1 ──────────────────────────────────────────────────────
  // Valida convite + email disponível → envia código → retorna pendingToken

  async register(dto: RegisterDto, ip: string) {
    // Valida invite code
    const code   = dto.inviteCode.toUpperCase();
    const masterCode = this.config.get<string>('COMPANY_INVITE_CODE');
    const isMaster   = masterCode && code === masterCode.trim().toUpperCase();

    const invite = isMaster ? null : await this.prisma.inviteCode.findUnique({ where: { code } });

    if (!isMaster) {
      if (!invite)                       throw new BadRequestException('Código de convite inválido');
      if (invite.usedAt)                 throw new BadRequestException('Código de convite já utilizado');
      if (invite.revokedAt)              throw new BadRequestException('Código de convite revogado');
      if (invite.expiresAt < new Date()) throw new BadRequestException('Código de convite expirado');
    }

    // Verifica se email já existe
    const exists = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (exists) throw new ConflictException('Email já cadastrado');

    // Gera código de 6 dígitos
    const verificationCode = String(Math.floor(100000 + Math.random() * 900000));

    // Hash da senha e do código (não salva nada no banco ainda)
    const saltRounds = Number(this.config.get('BCRYPT_SALT_ROUNDS', 12));
    const [passwordHash, codeHash] = await Promise.all([
      hashPassword(dto.password, saltRounds),
      hashPassword(verificationCode, 10),
    ]);

    // Assina pendingToken com todos os dados necessários para a etapa 2
    const pendingToken = this.jwt.sign(
      {
        sub:          'pending_registration',
        email:        dto.email,
        name:         dto.name.trim(),
        passwordHash,
        inviteCode:   code,
        code:         codeHash,
      } satisfies Omit<PendingRegistrationPayload, 'iat' | 'exp'>,
      {
        secret:    this.config.getOrThrow('JWT_SECRET'),
        expiresIn: PENDING_REG_TTL,
      },
    );

    // Envia email com o código (não bloqueia a resposta)
    this.mail.sendVerificationCode(dto.email, dto.name.trim(), verificationCode)
      .catch((err: unknown) => this.logger.error(`Falha ao enviar código de verificação: ${(err as Error).message}`));

    this.logger.log(`Código de verificação enviado para ${dto.email} (IP: ${ip})`);

    return {
      message:      'Código de verificação enviado para o seu email. Válido por 10 minutos.',
      pendingToken,
    };
  }

  // ─── Register — Etapa 2 ──────────────────────────────────────────────────────
  // Valida pendingToken + código → cria usuário

  async verifyRegister(dto: VerifyRegisterDto, ip: string) {
    // Verifica e decodifica o pendingToken
    let payload: PendingRegistrationPayload;
    try {
      payload = this.jwt.verify<PendingRegistrationPayload>(dto.pendingToken, {
        secret: this.config.getOrThrow('JWT_SECRET'),
      });
    } catch {
      throw new BadRequestException('Token expirado ou inválido. Refaça o cadastro.');
    }

    if (payload.sub !== 'pending_registration') {
      throw new BadRequestException('Token inválido.');
    }

    // Valida código de verificação (timing-safe via bcrypt)
    const codeValid = await comparePassword(dto.code, payload.code);
    if (!codeValid) {
      await this.prisma.auditLog.create({
        data: {
          action:    AuditAction.register,
          resource:  'auth',
          ipAddress: ip,
          metadata:  { failed: true, reason: 'invalid_verification_code', email: payload.email },
        },
      }).catch(() => null);
      throw new BadRequestException('Código de verificação incorreto.');
    }

    // Re-verifica se email ainda está disponível (pode ter sido cadastrado durante os 10min)
    const exists = await this.prisma.user.findUnique({ where: { email: payload.email } });
    if (exists) throw new ConflictException('Email já cadastrado');

    // Re-valida o invite code (pode ter sido usado por outro durante os 10min)
    const masterCode2 = this.config.get<string>('COMPANY_INVITE_CODE')?.trim().toUpperCase();
    const isMaster2   = !!masterCode2 && payload.inviteCode.toUpperCase() === masterCode2;

    const invite = isMaster2
      ? null
      : await this.prisma.inviteCode.findUnique({ where: { code: payload.inviteCode } });

    if (!isMaster2 && (!invite || invite.usedAt || invite.revokedAt || invite.expiresAt < new Date())) {
      throw new BadRequestException('Código de convite não está mais disponível. Solicite um novo.');
    }

    // Monta initials e avatar
    const nameParts      = payload.name.split(/\s+/);
    const initials       = nameParts.length >= 2
      ? (nameParts[0][0] + nameParts[nameParts.length - 1][0]).toUpperCase()
      : payload.name.slice(0, 2).toUpperCase();
    const gradients      = [
      'linear-gradient(135deg,#0071e3,#5856d6)',
      'linear-gradient(135deg,#28cd41,#0071e3)',
      'linear-gradient(135deg,#af52de,#5856d6)',
      'linear-gradient(135deg,#ff9500,#ff3b30)',
      'linear-gradient(135deg,#32ade6,#28cd41)',
    ];
    const avatarGradient = gradients[Math.floor(Math.random() * gradients.length)];

    // Cria o usuário
    const user = await this.prisma.user.create({
      data: {
        email:         payload.email,
        passwordHash:  payload.passwordHash,
        name:          payload.name,
        initials,
        avatarGradient,
        roleName:      'pending',
        accountStatus: 'active',
        emailVerified: true,              // email já confirmado neste fluxo
      },
    });

    // Marca invite como usado (apenas se não for o código master do .env)
    if (!isMaster2 && invite) {
      await this.prisma.inviteCode.update({
        where: { code: invite.code },
        data:  { usedAt: new Date(), usedById: user.id },
      });
    }

    await this.prisma.auditLog.create({
      data: { userId: user.id, action: AuditAction.register, resource: 'auth', ipAddress: ip },
    });

    // Envia boas-vindas
    this.mail.sendWelcome(user.email, user.name)
      .catch((err: unknown) => this.logger.error(`Falha ao enviar boas-vindas: ${(err as Error).message}`));

    return { message: 'Conta criada com sucesso! Aguarde atribuição de cargo pelo administrador.' };
  }

  // ─── Login ──────────────────────────────────────────────────────────────────

  async login(dto: LoginDto, ip: string, userAgent = 'unknown') {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });

    const passwordValid = user
      ? await comparePassword(dto.password, user.passwordHash)
      : await this.dummyHash();

    if (!user || !passwordValid) {
      return this.handleFailedLogin(dto.email, ip);
    }

    if (user.accountStatus === 'deleted')    return this.handleFailedLogin(dto.email, ip);
    if (user.accountStatus === 'suspended')  throw new ForbiddenException('Conta suspensa. Entre em contato com o administrador.');

    if (this.isLocked(user)) {
      throw new ForbiddenException(
        `Conta bloqueada por excesso de tentativas. Tente novamente em ${LOCKOUT_MINUTES} minutos.`,
      );
    }

    await this.resetFailedAttempts(user.id);

    if (user.twoFactorEnabled) {
      return {
        requires2FA: true,
        tempToken: this.jwt.sign(
          { sub: user.id, step: '2fa' },
          { secret: this.config.getOrThrow('JWT_SECRET'), expiresIn: TEMP_2FA_TOKEN_TTL, jwtid: uuidv4() },
        ),
      };
    }

    this.sendLoginAlertIfNeeded(user, ip, userAgent);
    return this.issueTokens(user, ip, userAgent);
  }

  private sendLoginAlertIfNeeded(
    user: { email: string; name: string; lastLoginIp?: string | null },
    ip: string,
    userAgent: string,
  ): void {
    const lastIp = user.lastLoginIp;
    if (!lastIp || lastIp !== ip) {
      this.mail.sendLoginAlert(user.email, user.name, ip, userAgent)
        .catch((err: unknown) => this.logger.warn(`Falha ao enviar alerta de login: ${(err as Error).message}`));
    }
  }

  // ─── Verify 2FA ─────────────────────────────────────────────────────────────

  /**
   * Extrai e valida o userId do tempToken enviado como Bearer no header Authorization.
   * Lança UnauthorizedException se o token for inválido, expirado ou não for um tempToken 2FA.
   */
  extractUserIdFromTempToken(authHeader: string | undefined): string {
    const token = authHeader?.replace(/^Bearer\s+/i, '').trim();
    if (!token) throw new UnauthorizedException('Token 2FA ausente');
    try {
      const payload = this.jwt.verify<{ step?: string; sub?: string }>(token, {
        secret: this.config.getOrThrow('JWT_SECRET'),
      });
      if (payload.step !== '2fa') throw new UnauthorizedException('Token inválido para este endpoint');
      if (!payload.sub)           throw new UnauthorizedException('Token sem identificador de usuário');
      return payload.sub;
    } catch (e) {
      if (e instanceof UnauthorizedException) throw e;
      throw new UnauthorizedException('Token 2FA inválido ou expirado');
    }
  }

  async verify2FA(dto: Verify2FADto, userId: string, ip: string, userAgent = 'unknown') {
    if (!userId) throw new UnauthorizedException('Usuário não identificado');
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.twoFactorSecret) throw new BadRequestException('2FA não configurado');

    const valid = speakeasy.totp.verify({
      secret:   this.abrirSegredoGuardado(user.twoFactorSecret),
      encoding: 'base32',
      token:    dto.token,
      window:   Number(this.config.get('TOTP_WINDOW', 1)),
    });

    if (!valid) {
      await this.prisma.auditLog.create({
        data: { userId, action: AuditAction.login, resource: 'auth', ipAddress: ip, metadata: { failed: true, reason: '2fa_invalid' } },
      }).catch(() => null);
      throw new UnauthorizedException('Código 2FA inválido');
    }

    this.sendLoginAlertIfNeeded(user, ip, userAgent);
    return this.issueTokens(user, ip, userAgent);
  }

  // ─── Issue tokens ────────────────────────────────────────────────────────────

  private async issueTokens(user: User, ip: string, userAgent = 'unknown') {
    const sessao  = uuidv4();
    const access  = this.signAccess(user.id, user.email, user.roleName, sessao);
    const refresh = this.signRefresh(user.id, sessao);

    const refreshExp = new Date();
    refreshExp.setDate(refreshExp.getDate() + REFRESH_TOKEN_DAYS);
    const refreshHash = await hashPassword(refresh, 10);

    // Sessão por dispositivo (#502): a linha guarda o hash do refresh, o IP e o
    // dispositivo, e os dois tokens levam o id dela no `jti`. A coluna única de `User`
    // continua em dia, porque é ela que o refresh confere hoje.
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          refreshToken:    refreshHash,
          refreshTokenExp: refreshExp,
          lastLoginAt:     new Date(),
          lastLoginIp:     ip,
          status:          'online',
        },
      }),
      this.prisma.session.create({
        data: {
          id:               sessao,
          userId:           user.id,
          refreshTokenHash: refreshHash,
          expiresAt:        refreshExp,
          ip,
          userAgent:        (userAgent || 'unknown').slice(0, 200),
        },
      }),
      // Varredura barata: o que venceu sai no login seguinte desta conta.
      this.prisma.session.deleteMany({
        where: { userId: user.id, expiresAt: { lt: new Date() } },
      }),
    ]);

    await this.prisma.auditLog.create({
      data: { userId: user.id, action: AuditAction.login, resource: 'auth', ipAddress: ip },
    });

    return {
      accessToken:  access,
      refreshToken: refresh,
      user: {
        id:             user.id,
        name:           user.name,
        email:          user.email,
        initials:       user.initials,
        dept:           user.dept,
        roleName:       user.roleName,
        avatarGradient: user.avatarGradient,
        avatarUrl:      user.avatarUrl ?? null,
      },
    };
  }

  // ─── Refresh ─────────────────────────────────────────────────────────────────

  async refreshToken(token: string) {
    let payload: { sub: string; jti?: string };
    try {
      payload = this.jwt.verify<{ sub: string; jti?: string }>(token, {
        secret:   this.config.getOrThrow('JWT_REFRESH_SECRET'),
        issuer:   this.config.get('APP_NAME', 'Inserth'),
        audience: 'inserth-client',
      });
    } catch {
      throw new UnauthorizedException('Sessão inválida ou expirada');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new UnauthorizedException('Sessão inválida');

    // Conta suspensa ou removida não renova a sessão.
    //
    // Antes daqui, o refresh não olhava o estado da conta: a suspensão zerava
    // `User.refreshToken`, mas as linhas de `Session` continuavam de pé, e o
    // caminho por dispositivo renovava sem consultar a coluna única. O token de
    // acesso que saísse daqui seria recusado pelo `JwtStrategy`, mas a sessão
    // seguia viva: ao reativar a conta, o aparelho voltava sozinho, sem passar
    // pelo login — e o "encerrar sessão" da suspensão era só cosmético.
    // Aqui a sessão é encerrada de verdade, nas duas colunas.
    if (user.accountStatus === 'suspended' || user.accountStatus === 'deleted' || user.deletedAt) {
      await this.prisma.session.deleteMany({ where: { userId: user.id } });
      await this.prisma.user.update({
        where: { id: user.id },
        data:  { refreshToken: null, refreshTokenExp: null },
      });

      throw new UnauthorizedException(
        user.accountStatus === 'suspended' ? 'Conta suspensa' : 'Conta removida',
      );
    }

    // A sessão por dispositivo é a fonte: cada aparelho tem o seu hash, então dois
    // aparelhos renovam sem derrubar um ao outro. Sessão encerrada não tem linha e
    // não renova — é o que faz o "encerrar sessão" valer de verdade (#502).
    const sessao = payload.jti
      ? await this.prisma.session.findUnique({ where: { id: payload.jti } })
      : null;

    if (sessao && sessao.userId === user.id) {
      const daSessao = await comparePassword(token, sessao.refreshTokenHash);

      if (!daSessao) {
        await this.prisma.session.deleteMany({ where: { id: sessao.id } });
        this.logger.warn(`Possível roubo de refresh token — sessionId=${sessao.id}`);
        throw new UnauthorizedException('Sessão inválida. Faça login novamente.');
      }

      if (new Date() > sessao.expiresAt) {
        throw new UnauthorizedException('Sessão expirada. Faça login novamente.');
      }

      await this.prisma.session.update({
        where: { id: sessao.id },
        data:  { lastUsedAt: new Date() },
      });

      return { accessToken: this.signAccess(user.id, user.email, user.roleName, sessao.id) };
    }

    // Token emitido antes da sessão por dispositivo: confere na coluna única, uma vez,
    // até o aparelho fazer login de novo e ganhar a linha dele.
    if (!user.refreshToken) throw new UnauthorizedException('Sessão inválida');

    const valid = await comparePassword(token, user.refreshToken);
    if (!valid) {
      await this.prisma.user.update({
        where: { id: user.id },
        data:  { refreshToken: null, refreshTokenExp: null },
      });
      this.logger.warn(`Possível roubo de refresh token — userId=${user.id}`);
      throw new UnauthorizedException('Sessão inválida. Faça login novamente.');
    }

    if (user.refreshTokenExp && new Date() > user.refreshTokenExp) {
      throw new UnauthorizedException('Sessão expirada. Faça login novamente.');
    }

    const access = this.signAccess(user.id, user.email, user.roleName, payload.jti);
    return { accessToken: access };
  }

  // ─── Logout ──────────────────────────────────────────────────────────────────

  async logout(userId: string, ip: string, sessionId?: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data:  { refreshToken: null, refreshTokenExp: null, status: 'offline' },
    });
    if (sessionId) {
      await this.prisma.session.deleteMany({ where: { id: sessionId, userId } });
    }
    await this.prisma.auditLog.create({
      data: { userId, action: AuditAction.logout, resource: 'auth', ipAddress: ip },
    });
    return { message: 'Logout realizado com sucesso' };
  }

  // ─── Change password ─────────────────────────────────────────────────────────

  async changePassword(userId: string, dto: ChangePasswordDto, ip: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado');

    const valid = await comparePassword(dto.currentPassword, user.passwordHash);
    if (!valid) throw new BadRequestException('Senha atual incorreta');

    const saltRounds = Number(this.config.get('BCRYPT_SALT_ROUNDS', 12));

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash:    await hashPassword(dto.newPassword, saltRounds),
        refreshToken:    null,
        refreshTokenExp: null,
      },
    });
    // Trocar a senha derruba todas as sessões, não só a coluna única.
    await this.prisma.session.deleteMany({ where: { userId } });

    await this.prisma.auditLog.create({
      data: { userId, action: AuditAction.password_change, resource: 'auth', ipAddress: ip },
    });

    this.mail.sendPasswordChanged(user.email, user.name, ip)
      .catch((err: unknown) => this.logger.warn(`Falha ao enviar email de alteração de senha: ${(err as Error).message}`));

    return { message: 'Senha alterada com sucesso. Faça login novamente.' };
  }

  // ─── Forgot password ─────────────────────────────────────────────────────────

  async forgotPassword(dto: ForgotPasswordDto) {
    const genericResponse = { message: 'Se o email existir, você receberá as instruções.' };

    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    if (!user) return genericResponse;

    const token  = uuidv4();
    const expiry = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await this.prisma.user.update({
      where: { id: user.id },
      data:  { passwordResetToken: token, passwordResetExp: expiry },
    });

    await this.prisma.auditLog.create({
      data: { userId: user.id, action: AuditAction.password_change, resource: 'auth', metadata: { phase: 'request' } },
    });

    const frontendUrl = this.config.get<string>('FRONTEND_URL', 'http://localhost:5173');
    const resetUrl: string = `${frontendUrl}/reset-password?token=${token}`;

    this.mail.sendPasswordReset(user.email, user.name, resetUrl)
      .catch((err: unknown) => this.logger.error(`Falha ao enviar email de reset: ${(err as Error).message}`));

    return genericResponse;
  }

  // ─── Reset password ───────────────────────────────────────────────────────────

  async resetPassword(dto: ResetPasswordDto) {
    const user = await this.prisma.user.findFirst({
      where: {
        passwordResetToken: dto.token,
        passwordResetExp:   { gt: new Date() },
      },
    });
    if (!user) throw new BadRequestException('Token inválido ou expirado');

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash:       await hashPassword(dto.newPassword, 12),
        passwordResetToken: null,
        passwordResetExp:   null,
        refreshToken:       null,
        refreshTokenExp:    null,
      },
    });

    await this.prisma.auditLog.create({
      data: { userId: user.id, action: AuditAction.password_change, resource: 'auth', metadata: { phase: 'reset' } },
    });

    this.mail.sendPasswordChanged(user.email, user.name, 'reset-via-email')
      .catch((err: unknown) => this.logger.warn(`Falha ao enviar email pós-reset: ${(err as Error).message}`));

    return { message: 'Senha redefinida com sucesso. Faça login.' };
  }

  /**
   * Chave que cifra o segredo de 2FA, derivada da `TOTP_ENC_KEY`.
   *
   * Sem chave a resposta é 503: gravar em claro daria o segundo fator inteiro a
   * quem lesse o banco, e é o mesmo comportamento da API em Rust.
   */
  private chaveTotp(): Buffer {
    const chave = chaveDoAmbiente(this.config.get<string>('TOTP_ENC_KEY'));

    if (!chave) {
      this.logger.error('TOTP_ENC_KEY ausente ou curta: 2FA indisponível nesta instância');

      throw new ServiceUnavailableException('2FA indisponível');
    }

    return chave;
  }

  /** Abre o segredo guardado, cifrado ou no formato antigo em texto claro. */
  private abrirSegredoGuardado(guardado: string): string {
    try {
      return abrirSegredo(guardado, this.chaveTotp());
    } catch (erro) {
      if (erro instanceof SegredoTotpError) {
        this.logger.error(`segredo de 2FA não abre: ${erro.message}`);

        throw new ServiceUnavailableException('2FA indisponível');
      }

      throw erro;
    }
  }

  // ─── 2FA Setup ────────────────────────────────────────────────────────────────

  async setup2FA(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    if (user.twoFactorEnabled) throw new BadRequestException('2FA já está ativo');

    const issuer = this.config.get<string>('TOTP_ISSUER', 'Inserth');
    const secret = speakeasy.generateSecret({
      name:   `${issuer}:${user.email}`,
      issuer,
      length: 32,
    });

    // Cifra antes de gravar: sem chave, `chaveTotp` já respondeu 503 e nada vai
    // para o banco. O QR e o segredo devolvidos abaixo são os do app da pessoa.
    const guardado = cifrarSegredo(secret.base32, this.chaveTotp());

    await this.prisma.user.update({
      where: { id: userId },
      data:  { twoFactorSecret: guardado, twoFactorEnabled: false },
    });

    const qrCode = await QRCode.toDataURL(secret.otpauth_url);
    return { secret: secret.base32, qrCode };
  }

  // ─── 2FA Enable ──────────────────────────────────────────────────────────────

  async enable2FA(userId: string, dto: Verify2FADto, ip: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.twoFactorSecret) throw new BadRequestException('Inicie o setup do 2FA primeiro');
    if (user.twoFactorEnabled)  throw new BadRequestException('2FA já está ativo');

    const valid = speakeasy.totp.verify({
      secret: this.abrirSegredoGuardado(user.twoFactorSecret), encoding: 'base32', token: dto.token, window: 1,
    });
    if (!valid) throw new BadRequestException('Código inválido');

    await this.prisma.user.update({
      where: { id: userId },
      data:  { twoFactorEnabled: true },
    });

    await this.prisma.auditLog.create({
      data: { userId, action: AuditAction.totp_enable, resource: 'auth', ipAddress: ip },
    });

    this.mail.send2FAEnabled(user.email, user.name, ip)
      .catch((err: unknown) => this.logger.warn(`Falha ao enviar email 2FA enable: ${(err as Error).message}`));

    return { message: '2FA ativado com sucesso' };
  }

  // ─── 2FA Disable ─────────────────────────────────────────────────────────────

  async disable2FA(userId: string, dto: Verify2FADto, ip: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user?.twoFactorEnabled) throw new BadRequestException('2FA não está ativo');

    const valid = speakeasy.totp.verify({
      secret: this.abrirSegredoGuardado(user.twoFactorSecret), encoding: 'base32', token: dto.token, window: 1,
    });
    if (!valid) throw new UnauthorizedException('Código 2FA inválido');

    await this.prisma.user.update({
      where: { id: userId },
      data:  { twoFactorEnabled: false, twoFactorSecret: null },
    });

    await this.prisma.auditLog.create({
      data: { userId, action: AuditAction.totp_disable, resource: 'auth', ipAddress: ip },
    });

    this.mail.send2FADisabled(user.email, user.name, ip)
      .catch((err: unknown) => this.logger.warn(`Falha ao enviar email 2FA disable: ${(err as Error).message}`));

    return { message: '2FA desativado' };
  }

  // ─── Me ──────────────────────────────────────────────────────────────────────

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, email: true, name: true, initials: true,
        dept: true, roleName: true, status: true, avatarGradient: true, avatarUrl: true,
        twoFactorEnabled: true, emailVerified: true,
        lastLoginAt: true, createdAt: true,
      },
    });
    if (!user) throw new NotFoundException('Usuário não encontrado');
    return user;
  }

  // ─── Sessions ────────────────────────────────────────────────────────────────

  /**
   * As sessões abertas da conta, da mais recente para a mais antiga.
   *
   * A forma é a que o app lê (`ApiSession`): lista de dispositivos, com `current`
   * marcando o que fez a requisição. Sessão vencida não entra.
   */
  async getSessions(userId: string, currentSessionId?: string) {
    const sessoes = await this.prisma.session.findMany({
      where:   { userId, expiresAt: { gt: new Date() } },
      orderBy: [{ lastUsedAt: { sort: 'desc', nulls: 'last' } }, { createdAt: 'desc' }],
    });

    return sessoes.map((sessao) => ({
      id:        sessao.id,
      browser:   navegadorDe(sessao.userAgent),
      os:        sistemaDe(sessao.userAgent),
      ip:        sessao.ip ?? 'Desconhecido',
      current:   sessao.id === currentSessionId,
      lastUsed:  (sessao.lastUsedAt ?? sessao.expiresAt).toISOString(),
      userAgent: sessao.userAgent ?? null,
    }));
  }

  /**
   * Encerra a sessão de um dispositivo da conta.
   *
   * A sessão atual não se encerra por aqui: o cliente ficaria sem token e sem troca de
   * refresh, e o caminho certo nesse caso é o logout.
   */
  async revokeSession(
    userId: string,
    sessionId: string,
    currentSessionId: string | undefined,
    ip: string,
  ) {
    const sessao = await this.prisma.session.findFirst({ where: { id: sessionId, userId } });
    if (!sessao) throw new NotFoundException('Sessão não encontrada');
    if (sessionId === currentSessionId) {
      throw new BadRequestException('Não é possível encerrar a sessão atual');
    }

    await this.prisma.session.delete({ where: { id: sessionId } });

    // A coluna única guarda o hash do último login. Se era esta a sessão, ela sai
    // junto: senão o refresh cairia no caminho da coluna e a sessão encerrada
    // continuaria valendo.
    const user = await this.prisma.user.findUnique({
      where:  { id: userId },
      select: { refreshToken: true },
    });
    if (user?.refreshToken && user.refreshToken === sessao.refreshTokenHash) {
      await this.prisma.user.update({
        where: { id: userId },
        data:  { refreshToken: null, refreshTokenExp: null },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        userId,
        action:     AuditAction.logout,
        resource:   'auth',
        resourceId: sessionId,
        ipAddress:  ip,
        metadata:   { device: true },
      },
    });

    return { message: 'Sessão encerrada' };
  }

  async revokeAllSessions(userId: string, ip: string) {
    await this.prisma.user.update({
      where: { id: userId },
      data:  { refreshToken: null, refreshTokenExp: null },
    });
    await this.prisma.session.deleteMany({ where: { userId } });
    await this.prisma.auditLog.create({
      data: {
        userId,
        action:    AuditAction.logout,
        resource:  'auth',
        ipAddress: ip,
        metadata:  { revokeAll: true },
      },
    });
    return { message: 'Todas as sessões foram revogadas' };
  }

  // ─── Timing-safe dummy ───────────────────────────────────────────────────────

  /**
   * Um `compare` de verdade para gastar o mesmo tempo do login real.
   *
   * A constante que ficava aqui não era hash válido: o bcrypt saía na validação
   * de formato em 0,003 ms contra 261 ms de um compare real, então a resposta de
   * e-mail inexistente voltava ~260 ms mais rápida — a enumeração de usuário por
   * tempo que este método existe para evitar (auditoria S2).
   *
   * O hash é gerado a partir de uma senha que ninguém usa. Começa a ser gerado
   * no boot (a promessa nasce com o módulo, e o bcrypt nativo não bloqueia o
   * event loop), então o primeiro login já encontra o hash pronto.
   */
  private async dummyHash(): Promise<boolean> {
    await comparePassword('senha_que_nao_importa', await HASH_FALSO);
    return false;
  }
}