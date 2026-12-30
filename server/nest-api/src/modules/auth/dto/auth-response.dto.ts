import { ApiProperty } from '@nestjs/swagger';

/** O usuário que vai junto com a sessão (#837). */
export class UsuarioDaSessaoDto {
  @ApiProperty({ example: '9f1b2c3d-4e5f-4a6b-8c9d-0e1f2a3b4c5d' })
  id: string;

  @ApiProperty({ example: 'Ana Ribeiro' })
  name: string;

  @ApiProperty({ example: 'ana@empresa.com' })
  email: string;

  @ApiProperty({ example: 'AR' })
  initials: string;

  @ApiProperty({ example: 'Produto' })
  dept: string;

  @ApiProperty({ example: 'admin' })
  roleName: string;

  @ApiProperty({ example: 'linear-gradient(135deg,#6d5efc,#b18cff)' })
  avatarGradient: string;
}

/** `POST /auth/login` e `POST /auth/2fa/verify` quando a sessão abre. */
export class LoginRespostaDto {
  @ApiProperty({ description: 'Token de acesso, 15 minutos.' })
  accessToken: string;

  @ApiProperty({ description: 'Token de renovação, 7 dias.' })
  refreshToken: string;

  @ApiProperty({ type: UsuarioDaSessaoDto })
  user: UsuarioDaSessaoDto;
}

/** `POST /auth/login` quando a conta tem 2FA: ainda não há sessão, só o desafio. */
export class Login2FARespostaDto {
  @ApiProperty({ example: true })
  requires2FA: boolean;

  @ApiProperty({ description: 'Use como Bearer em `POST /auth/2fa/verify`.' })
  tempToken: string;
}

/** `GET /auth/me`. */
export class UsuarioRespostaDto extends UsuarioDaSessaoDto {
  @ApiProperty({ enum: ['online', 'away', 'offline'] })
  status: string;

  @ApiProperty({ required: false, nullable: true })
  avatarUrl?: string | null;

  @ApiProperty({ example: false })
  twoFactorEnabled: boolean;

  @ApiProperty({ example: true })
  emailVerified: boolean;

  @ApiProperty({ required: false, nullable: true, example: '2026-12-30T11:00:00.000Z' })
  lastLoginAt?: string | null;

  @ApiProperty({ example: '2026-12-01T09:00:00.000Z' })
  createdAt: string;
}

/** `GET /auth/sessions` — um item por dispositivo com sessão aberta. */
export class SessaoRespostaDto {
  @ApiProperty()
  id: string;

  @ApiProperty({ example: 'Chrome', description: 'Navegador deduzido do user-agent.' })
  browser: string;

  @ApiProperty({ example: 'Windows' })
  os: string;

  @ApiProperty({ example: '189.0.0.1' })
  ip: string;

  @ApiProperty({ example: true, description: 'É a sessão que fez a requisição.' })
  current: boolean;

  @ApiProperty({ example: '2026-12-30T11:00:00.000Z' })
  lastUsed: string;

  @ApiProperty({ required: false, nullable: true })
  userAgent?: string | null;
}

/** Resposta simples com mensagem, usada por logout, troca de senha e revogações. */
export class MensagemRespostaDto {
  @ApiProperty({ example: 'Sessão encerrada.' })
  message: string;
}

/** `POST /auth/2fa/setup`. */
export class Setup2FARespostaDto {
  @ApiProperty({ description: 'Segredo TOTP em base32, para digitar no autenticador.' })
  secret: string;

  @ApiProperty({ description: 'URI `otpauth://` para gerar o QR Code.' })
  qrCode: string;
}

/** `POST /auth/register`: o cadastro fica pendente até o código ser confirmado. */
export class RegistroPendenteRespostaDto {
  @ApiProperty({ example: 'Código de verificação enviado para o seu email. Válido por 10 minutos.' })
  message: string;

  @ApiProperty({ description: 'Token curto que identifica o cadastro pendente em `/register/verify`.' })
  pendingToken: string;
}

/** `POST /auth/refresh`: só o access token é renovado. */
export class TokenRespostaDto {
  @ApiProperty({ description: 'Novo access token.' })
  accessToken: string;
}
