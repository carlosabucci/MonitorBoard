import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { FeedbackService } from './feedback.service';
import {
  AcessoAoFeedbackRespostaDto, AcessoConcedidoRespostaDto, FeedbackRespostaDto,
  PessoaComAcessoRespostaDto,
} from './dto/feedback-response.dto';
import { MensagemRespostaDto } from '../auth/dto/auth-response.dto';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Feedback')
@Controller({ path: 'feedback', version: '1' })
@Auth()
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  // ── Access check (qualquer usuário autenticado pode checar) ─────────────────

  @Get('access/check')
  @ApiOperation({ summary: 'Verificar se o usuário atual tem acesso ao módulo de feedback' })
  @ApiOkResponse({ type: AcessoAoFeedbackRespostaDto })
  checkAccess(
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.feedbackService.checkAccess(userId, roleName);
  }

  // ── Access management (owner only) ─────────────────────────────────────────

  @Get('access')
  @ApiOperation({ summary: '🔒 [Owner] Listar usuários com acesso ao feedback' })
  @ApiOkResponse({ type: [AcessoConcedidoRespostaDto] })
  getAccessList(@CurrentUser('roleName') roleName: string) {
    return this.feedbackService.getAccessList(roleName);
  }

  @Get('access/users')
  @ApiOperation({ summary: '🔒 [Owner] Listar todos os usuários para gerenciar acesso' })
  @ApiOkResponse({ type: [PessoaComAcessoRespostaDto] })
  getUsers(@CurrentUser('roleName') roleName: string) {
    return this.feedbackService.getUsers(roleName);
  }

  @Post('access')
  @ApiOperation({ summary: '🔒 [Owner] Conceder acesso a um usuário' })
  @ApiOkResponse({ type: AcessoConcedidoRespostaDto })
  grantAccess(
    @Body() body: { userId: string },
    @CurrentUser('id') grantedBy: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.feedbackService.grantAccess(body.userId, grantedBy, roleName);
  }

  @Delete('access/:userId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '🔒 [Owner] Revogar acesso de um usuário' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  revokeAccess(
    @Param('userId') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.feedbackService.revokeAccess(userId, roleName);
  }

  // ── Feedback CRUD ───────────────────────────────────────────────────────────

  @Get()
  @ApiOperation({ summary: 'Listar feedbacks (apenas usuários autorizados)' })
  @ApiOkResponse({ type: [FeedbackRespostaDto] })
  getFeedback(
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.feedbackService.getFeedback(userId, roleName);
  }

  @Post()
  @ApiOperation({ summary: 'Criar novo feedback (apenas usuários autorizados)' })
  @ApiOkResponse({ type: FeedbackRespostaDto })
  createFeedback(
    @Body() body: unknown,
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.feedbackService.createFeedback(body, userId, roleName);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: '🔒 [Owner] Atualizar status de um feedback' })
  @ApiOkResponse({ type: FeedbackRespostaDto })
  updateStatus(
    @Param('id') id: string,
    @Body() body: { status: string },
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.feedbackService.updateStatus(id, body.status, roleName);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Deletar feedback (autor se aberto, ou owner)' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  deleteFeedback(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.feedbackService.deleteFeedback(id, userId, roleName);
  }
}
