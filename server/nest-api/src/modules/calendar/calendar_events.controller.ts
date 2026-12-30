import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, HttpCode, HttpStatus, ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { EventoRespostaDto } from './dto/calendar-response.dto';
import { MensagemRespostaDto } from '../auth/dto/auth-response.dto';
import { CalendarEventsService } from './calendar_events.service';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Calendar Events')
@Controller({ path: 'calendar/events', version: '1' })
@Auth()
export class CalendarEventsController {
  constructor(private readonly service: CalendarEventsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar todos os eventos do calendário' })
  @ApiOkResponse({ type: [EventoRespostaDto] })
  findAll(@CurrentUser('id') userId: string) {
    return this.service.findAll(userId);
  }

  @Post()
  @ApiOperation({ summary: 'Criar evento — envia notificação para todos os membros' })
  @ApiOkResponse({ type: EventoRespostaDto })
  create(
    @Body() body: Record<string, any>,
    @CurrentUser('id') userId: string,
  ) {
    return this.service.create(body, userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar evento — reenvia notificação de alteração' })
  @ApiOkResponse({ type: EventoRespostaDto })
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
  @ApiOkResponse({ type: MensagemRespostaDto })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
  ) {
    return this.service.remove(id, userId);
  }
}