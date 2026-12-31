import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, Query, HttpCode, HttpStatus, ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiOkResponse } from '@nestjs/swagger';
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
  @ApiOperation({
    summary: 'Listar os eventos do calendário na janela pedida',
    description:
      'Janela por `from`/`to` (YYYY-MM-DD). Sem eles, devolve o mês atual com um mês de folga para cada lado.',
  })
  @ApiQuery({ name: 'from', required: false, description: 'Início da janela, YYYY-MM-DD' })
  @ApiQuery({ name: 'to',   required: false, description: 'Fim da janela, YYYY-MM-DD' })
  @ApiOkResponse({ type: [EventoRespostaDto] })
  findAll(
    @CurrentUser('id') userId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.service.findAll(userId, { from, to });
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
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.service.update(id, body, userId, roleName);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancelar/remover evento — remove notificações relacionadas' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.service.remove(id, userId, roleName);
  }
}