import {
  Controller, Get, Post, Patch, Delete,
  Body, Param, Query, HttpCode, HttpStatus, ParseUUIDPipe,
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { TasksService } from './tasks.service';
import { Auth, CurrentUser } from '../../shared/decorators';
import { inteiro } from '../../shared/utils/query';

@ApiTags('Tasks')
@Controller({ path: 'tasks', version: '1' })
@Auth()
export class TasksController {
  constructor(private readonly tasksService: TasksService) {}

  @Get()
  @ApiOperation({ summary: 'Listar tarefas' })
  findAll(
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('filter') filter?: string,
  ) {
    return this.tasksService.findAll(
      userId,
      roleName,
      inteiro(page, 'page', 1, 1),
      inteiro(limit, 'limit', 20, 1),
      filter,
    );
  }

  @Get('stats')
  @ApiOperation({ summary: 'Estatísticas de tarefas' })
  getStats(
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.tasksService.getStats(userId, roleName);
  }

  @Post()
  @ApiOperation({ summary: 'Criar tarefa — suporta assigneeIds[] (múltiplos responsáveis)' })
  create(
    @Body() body: Record<string, any>,
    @CurrentUser('id') userId: string,
  ) {
    return this.tasksService.create(body, userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar tarefa — suporta assigneeIds[] para substituir responsáveis' })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: Record<string, any>,
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.tasksService.update(id, body, userId, roleName);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover tarefa (soft-delete com fallback para hard-delete)' })
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.tasksService.remove(id, userId, roleName);
  }
}