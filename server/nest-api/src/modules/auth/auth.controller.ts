import {
  Controller, Post, Get, Delete, Body, Patch, Param, HttpCode, HttpStatus,
  UsePipes, Headers,
} from '@nestjs/common';
import {
  ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiOkResponse, ApiCreatedResponse, ApiExtraModels, getSchemaPath,
} from '@nestjs/swagger';
import {
  Login2FARespostaDto, LoginRespostaDto, MensagemRespostaDto,
  RegistroPendenteRespostaDto, SessaoRespostaDto, Setup2FARespostaDto,
  TokenRespostaDto, UsuarioRespostaDto,
} from './dto/auth-response.dto';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import {
  LoginSchema, RegisterSchema, VerifyRegisterSchema, RefreshTokenSchema,
  ChangePasswordSchema, ForgotPasswordSchema, ResetPasswordSchema, Verify2FASchema,
  LoginDto, RegisterDto, VerifyRegisterDto, RefreshTokenDto, ChangePasswordDto,
  ForgotPasswordDto, ResetPasswordDto, Verify2FADto,
} from './auth.schema';
import { ZodValidationPipe } from '../../shared/pipes/zod-validation.pipe';
import { Auth, CurrentUser, IpAddress, Public } from '../../shared/decorators';

@ApiTags('Auth')
@ApiExtraModels(LoginRespostaDto, Login2FARespostaDto)
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ─── Registro — Etapa 1: solicita código por email ─────────────────────────

  @Public()
  @Post('register')
  @Throttle({ default: { ttl: 900_000, limit: 5 } })
  @UsePipes(new ZodValidationPipe(RegisterSchema))
  @ApiOperation({
    summary: 'Solicitar criação de conta',
    description:
      'Valida o código de convite e envia um **código de 6 dígitos** por email. ' +
      'Retorna um `pendingToken` (válido por 10 min) para usar na etapa 2.',
  })
  @ApiCreatedResponse({ type: RegistroPendenteRespostaDto, description: 'Código enviado. Use `pendingToken` em `/register/verify`.' })
  @ApiResponse({ status: 400, description: 'Código de convite inválido/expirado.' })
  @ApiResponse({ status: 409, description: 'Email já cadastrado.' })
  @ApiResponse({ status: 429, description: 'Muitas tentativas. Aguarde 15 minutos.' })
  register(
    @Body() dto: RegisterDto,
    @IpAddress() ip: string,
  ) {
    return this.authService.register(dto, ip);
  }

  // ─── Registro — Etapa 2: confirma código e cria a conta ────────────────────

  @Public()
  @Post('register/verify')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { ttl: 600_000, limit: 10 } })
  @UsePipes(new ZodValidationPipe(VerifyRegisterSchema))
  @ApiOperation({
    summary: 'Confirmar código e criar conta',
    description:
      'Recebe o `pendingToken` retornado pela etapa 1 e o código de 6 dígitos recebido por email. ' +
      'Cria a conta e envia email de boas-vindas.',
  })
  @ApiCreatedResponse({ type: MensagemRespostaDto, description: 'Conta criada. Aguarda aprovação do administrador.' })
  @ApiResponse({ status: 400, description: 'Token expirado ou código incorreto.' })
  @ApiResponse({ status: 409, description: 'Email já cadastrado.' })
  verifyRegister(
    @Body() dto: VerifyRegisterDto,
    @IpAddress() ip: string,
  ) {
    return this.authService.verifyRegister(dto, ip);
  }

  // ─── Login ──────────────────────────────────────────────────────────────────

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 900_000, limit: 10 } })
  @UsePipes(new ZodValidationPipe(LoginSchema))
  @ApiOperation({
    summary: 'Login com email e senha',
    description:
      'Retorna `accessToken` + `refreshToken`, ou `tempToken` + `requires2FA: true` se 2FA estiver ativo.',
  })
  @ApiOkResponse({
    description: 'Sessão aberta, ou o desafio de 2FA.',
    schema: {
      oneOf: [{ $ref: getSchemaPath(LoginRespostaDto) }, { $ref: getSchemaPath(Login2FARespostaDto) }],
    },
  })
  @ApiResponse({ status: 401, description: 'Email ou senha incorretos.' })
  @ApiResponse({ status: 403, description: 'Conta suspensa ou bloqueada.' })
  @ApiResponse({ status: 429, description: 'Muitas tentativas. Aguarde 15 minutos.' })
  login(
    @Body() dto: LoginDto,
    @IpAddress() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    return this.authService.login(dto, ip, userAgent ?? 'unknown');
  }

  // ─── Refresh ────────────────────────────────────────────────────────────────

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @UsePipes(new ZodValidationPipe(RefreshTokenSchema))
  @ApiOperation({ summary: 'Renovar access token' })
  @ApiOkResponse({ type: TokenRespostaDto, description: 'Novo access token gerado.' })
  @ApiResponse({ status: 401, description: 'Refresh token inválido ou sessão expirada.' })
  refresh(@Body() dto: RefreshTokenDto) {
    return this.authService.refreshToken(dto.refreshToken);
  }

  // ─── Logout ─────────────────────────────────────────────────────────────────

  @Auth()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Encerrar sessão' })
  @ApiOkResponse({ type: MensagemRespostaDto, description: 'Logout realizado.' })
  logout(
    @CurrentUser('id') id: string,
    @IpAddress() ip: string,
    @CurrentUser('sessionId') sessionId: string,
  ) {
    return this.authService.logout(id, ip, sessionId);
  }

  // ─── Me ─────────────────────────────────────────────────────────────────────

  @Auth()
  @Get('me')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Dados do usuário autenticado' })
  @ApiOkResponse({ type: UsuarioRespostaDto })
  me(@CurrentUser('id') id: string) {
    return this.authService.me(id);
  }

  // ─── Change password ─────────────────────────────────────────────────────────

  @Auth()
  @Patch('change-password')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(ChangePasswordSchema))
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Alterar senha', description: 'Invalida todas as sessões e envia email de confirmação.' })
  @ApiOkResponse({ type: MensagemRespostaDto, description: 'Senha alterada.' })
  @ApiResponse({ status: 400, description: 'Senha atual incorreta.' })
  changePassword(
    @CurrentUser('id') id: string,
    @Body() dto: ChangePasswordDto,
    @IpAddress() ip: string,
  ) {
    return this.authService.changePassword(id, dto, ip);
  }

  // ─── Forgot password ─────────────────────────────────────────────────────────

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 900_000, limit: 3 } })
  @UsePipes(new ZodValidationPipe(ForgotPasswordSchema))
  @ApiOperation({
    summary: 'Solicitar reset de senha',
    description: 'Sempre retorna a mesma mensagem para não expor quais emails estão cadastrados.',
  })
  @ApiOkResponse({ type: MensagemRespostaDto, description: 'Instruções enviadas (se o email existir).' })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  // ─── Reset password ───────────────────────────────────────────────────────────

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 900_000, limit: 5 } })
  @UsePipes(new ZodValidationPipe(ResetPasswordSchema))
  @ApiOperation({ summary: 'Redefinir senha com token', description: 'Token válido por 1 hora.' })
  @ApiOkResponse({ type: MensagemRespostaDto, description: 'Senha redefinida.' })
  @ApiResponse({ status: 400, description: 'Token inválido ou expirado.' })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  // ─── 2FA Setup ───────────────────────────────────────────────────────────────

  @Auth()
  @Post('2fa/setup')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Iniciar setup do 2FA', description: 'Gera segredo TOTP e retorna QR Code.' })
  @ApiOkResponse({ type: Setup2FARespostaDto, description: 'Segredo e QR Code gerados.' })
  @ApiResponse({ status: 400, description: '2FA já está ativo.' })
  setup2FA(@CurrentUser('id') id: string) {
    return this.authService.setup2FA(id);
  }

  // ─── 2FA Enable ──────────────────────────────────────────────────────────────

  @Auth()
  @Post('2fa/enable')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(Verify2FASchema))
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Confirmar e ativar 2FA' })
  @ApiOkResponse({ type: MensagemRespostaDto, description: '2FA ativado. Email de confirmação enviado.' })
  @ApiResponse({ status: 400, description: 'Código inválido.' })
  enable2FA(
    @CurrentUser('id') id: string,
    @Body() dto: Verify2FADto,
    @IpAddress() ip: string,
  ) {
    return this.authService.enable2FA(id, dto, ip);
  }

  // ─── 2FA Disable ─────────────────────────────────────────────────────────────

  @Auth()
  @Post('2fa/disable')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(Verify2FASchema))
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Desativar 2FA' })
  @ApiOkResponse({ type: MensagemRespostaDto, description: '2FA desativado. Email de alerta enviado.' })
  @ApiResponse({ status: 401, description: 'Código inválido.' })
  disable2FA(
    @CurrentUser('id') id: string,
    @Body() dto: Verify2FADto,
    @IpAddress() ip: string,
  ) {
    return this.authService.disable2FA(id, dto, ip);
  }

  // ─── Sessions ────────────────────────────────────────────────────────────────

  @Auth()
  @Get('sessions')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Listar as sessões abertas (um item por dispositivo)' })
  @ApiOkResponse({ type: [SessaoRespostaDto], description: 'Dispositivos com sessão aberta, com `current` no que fez a requisição.' })
  getSessions(
    @CurrentUser('id') userId: string,
    @CurrentUser('sessionId') sessionId: string,
  ) {
    return this.authService.getSessions(userId, sessionId);
  }

  @Auth()
  @Delete('sessions/all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Revogar todas as sessões ativas' })
  @ApiOkResponse({ type: MensagemRespostaDto, description: 'Todas as sessões revogadas.' })
  revokeAllSessions(
    @CurrentUser('id') userId: string,
    @IpAddress() ip: string,
  ) {
    return this.authService.revokeAllSessions(userId, ip);
  }

  @Auth()
  @Delete('sessions/:id')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Encerrar a sessão de um dispositivo' })
  @ApiOkResponse({ type: MensagemRespostaDto, description: 'Sessão encerrada.' })
  @ApiResponse({ status: 400, description: 'É a sessão atual: use o logout.' })
  @ApiResponse({ status: 404, description: 'Sessão não encontrada.' })
  revokeSession(
    @CurrentUser('id') userId: string,
    @CurrentUser('sessionId') currentSessionId: string,
    @Param('id') id: string,
    @IpAddress() ip: string,
  ) {
    return this.authService.revokeSession(userId, id, currentSessionId, ip);
  }

  // ─── 2FA Verify (pós-login) ───────────────────────────────────────────────────

  @Public()
  @Post('2fa/verify')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { ttl: 300_000, limit: 5 } })
  @UsePipes(new ZodValidationPipe(Verify2FASchema))
  @ApiBearerAuth('access-token')
  @ApiOperation({
    summary: 'Verificar código 2FA após login parcial',
    description: 'Use o `tempToken` como Bearer Token. Retorna `accessToken` e `refreshToken` definitivos.',
  })
  @ApiOkResponse({ type: LoginRespostaDto, description: 'Autenticação completa. Tokens emitidos.' })
  @ApiResponse({ status: 401, description: 'Código 2FA inválido.' })
  verify2FA(
    @Body() dto: Verify2FADto,
    @Headers('authorization') authHeader: string,
    @IpAddress() ip: string,
    @Headers('user-agent') userAgent: string,
  ) {
    const userId = this.authService.extractUserIdFromTempToken(authHeader);
    return this.authService.verify2FA(dto, userId, ip, userAgent ?? 'unknown');
  }
}