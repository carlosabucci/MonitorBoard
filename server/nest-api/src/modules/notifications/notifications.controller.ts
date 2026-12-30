import { Controller, Get, Patch, Param, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { ContagemDeNaoLidasDto, NotificacaoRespostaDto } from './dto/notification-response.dto';
import { NotificationsService } from './notifications.service';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Notifications')
@Controller({ path: 'notifications', version: '1' })
@Auth()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Notificações do usuário autenticado', description: 'Últimas 50, da mais nova para a mais antiga.' })
  @ApiOkResponse({ type: [NotificacaoRespostaDto] })
  findAll(@CurrentUser('id') uid: string) {
    return this.notificationsService.findAll(uid);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Contagem de não lidas' })
  @ApiOkResponse({ type: ContagemDeNaoLidasDto })
  unreadCount(@CurrentUser('id') uid: string) {
    return this.notificationsService.getUnreadCount(uid);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Marcar todas como lidas' })
  @ApiOkResponse({ schema: { type: 'object', properties: { message: { type: 'string' } } } })
  markAllRead(@CurrentUser('id') uid: string) {
    return this.notificationsService.markAllRead(uid);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Marcar notificação como lida' })
  @ApiOkResponse({ schema: { type: 'object', properties: { message: { type: 'string' } } } })
  markRead(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.notificationsService.markRead(id, uid);
  }
}
