import { Controller, Get, Patch, Param, Version } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { NotificationsService } from './notifications.service';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Notifications')
@Controller({ path: 'notifications', version: '1' })
@Auth()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'Notificações do usuário autenticado' })
  findAll(@CurrentUser('id') uid: string) {
    return this.notificationsService.findAll(uid);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Contagem de não lidas' })
  unreadCount(@CurrentUser('id') uid: string) {
    return this.notificationsService.getUnreadCount(uid);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Marcar todas como lidas' })
  markAllRead(@CurrentUser('id') uid: string) {
    return this.notificationsService.markAllRead(uid);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Marcar notificação como lida' })
  markRead(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.notificationsService.markRead(id, uid);
  }
}
