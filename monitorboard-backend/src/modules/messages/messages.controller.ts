import { Controller, Get, Post, Patch, Body, Param, Version } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { MessagesService } from './messages.service';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Messages')
@Controller('messages')

@Auth()
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Get()
  @ApiOperation({ summary: 'Inbox do usuário autenticado' })
  findAll(@CurrentUser('id') uid: string) {
    return this.messagesService.findAll(uid);
  }

  @Get('unread-count')
  @ApiOperation({ summary: 'Contagem de mensagens não lidas' })
  unreadCount(@CurrentUser('id') uid: string) {
    return this.messagesService.getUnreadCount(uid);
  }

  @Post()
  @ApiOperation({ summary: 'Enviar mensagem' })
  send(@Body() body: any, @CurrentUser('id') uid: string) {
    return this.messagesService.send(body, uid);
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Marcar mensagem como lida' })
  markRead(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.messagesService.markRead(id, uid);
  }
}
