import {
  Controller, Get, Post, Patch, Delete, Body, Param, Query, HttpCode, HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse, ApiQuery } from '@nestjs/swagger';
import {
  MensagemDaCaixaRespostaDto, MensagemEnviadaRespostaDto, MensagemRespostaDto,
  ContagemDeNaoLidasRespostaDto,
} from './dto/message-response.dto';
import { MessagesService } from './messages.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';
import { inteiro } from '../../shared/utils/query';

@ApiTags('Messages')
@Controller({ path: 'messages', version: '1' })
@Auth()
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  // ── Inbox: messages received by the current user (including broadcasts) ──────
  @Get('inbox')
  @ApiOperation({
    summary: 'Mensagens recebidas pelo usuário autenticado',
    description: 'Paginada por `page`/`limit` (padrão 100, teto 100).',
  })
  @ApiQuery({ name: 'page',  required: false })
  @ApiQuery({ name: 'limit', required: false })
  @ApiOkResponse({ type: [MensagemDaCaixaRespostaDto] })
  getInbox(
    @CurrentUser('id') uid: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.messagesService.getInbox(
      uid,
      inteiro(page, 'page', 1, 1),
      inteiro(limit, 'limit', 100, 1),
    );
  }

  // ── Sent: messages sent by the current user ───────────────────────────────────
  @Get('sent')
  @ApiOperation({ summary: 'Mensagens enviadas pelo usuário autenticado' })
  @ApiOkResponse({ type: [MensagemEnviadaRespostaDto] })
  getSent(@CurrentUser('id') uid: string) {
    return this.messagesService.getSent(uid);
  }

  // ── All (inbox + sent) for the sidebar unread count ──────────────────────────
  @Get('unread-count')
  @ApiOperation({ summary: 'Contagem de mensagens não lidas' })
  @ApiOkResponse({ type: ContagemDeNaoLidasRespostaDto })
  unreadCount(@CurrentUser('id') uid: string) {
    return this.messagesService.getUnreadCount(uid);
  }

  // ── Get a single message (checks ownership) ───────────────────────────────────
  @Get(':id')
  @ApiOperation({ summary: 'Buscar mensagem por ID' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  findOne(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.messagesService.findOne(id, uid);
  }

  // ── Send a message to a specific user ─────────────────────────────────────────
  @Post()
  @ApiOperation({ summary: 'Enviar mensagem para um usuário' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  send(
    @Body() body: { recipientId: string; subject: string; body: string },
    @CurrentUser('id') uid: string,
  ) {
    return this.messagesService.send(uid, body);
  }

  // ── Broadcast (owner / admin only) ───────────────────────────────────────────
  @Post('broadcast')
  @Permissions('manage:users')
  @ApiOperation({ summary: 'Broadcast para todos os usuários (owner/admin)' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  broadcast(
    @Body() body: { subject: string; body: string },
    @CurrentUser('id') uid: string,
  ) {
    return this.messagesService.broadcast(uid, body);
  }

  // ── Mark as read ─────────────────────────────────────────────────────────────
  @Patch(':id/read')
  @ApiOperation({ summary: 'Marcar mensagem como lida' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  markRead(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.messagesService.markRead(id, uid);
  }

  // ── Toggle star ───────────────────────────────────────────────────────────────
  @Patch(':id/star')
  @ApiOperation({ summary: 'Favoritar / desfavoritar mensagem' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  toggleStar(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.messagesService.toggleStar(id, uid);
  }

  // ── Archive ───────────────────────────────────────────────────────────────────
  @Patch(':id/archive')
  @ApiOperation({ summary: 'Arquivar mensagem' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  archive(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.messagesService.archive(id, uid);
  }

  // ── Soft-delete (move to trash) ───────────────────────────────────────────────
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Mover mensagem para a lixeira' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  remove(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.messagesService.softDelete(id, uid);
  }
}