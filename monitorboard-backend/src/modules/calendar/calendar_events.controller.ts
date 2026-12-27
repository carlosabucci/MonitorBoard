import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, HttpCode, HttpStatus, ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { CalendarEventsService } from './calendar_events.service';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Calendar Events')
@Controller({ path: 'calendar/events', version: '1' })
@Auth()
export class CalendarEventsController {
  constructor(private readonly service: CalendarEventsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar todos os eventos do calendário' })
  findAll(@CurrentUser('id') userId: string) {
    return this.service.findAll(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Criar evento — envia notificação para todos os membros' })
  create(
    @Body() body: Record<string, any>,
    @CurrentUser('id') userId: string,
  ) {
    return this.service.create(body, userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar evento — reenvia notificação de alteração' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser('id') userId: string,
  ) {
    return this.service.update(id, body, userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancelar/remover evento — remove notificações relacionadas' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.service.remove(id, userId);
  }
}