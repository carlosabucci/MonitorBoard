import { Controller, Get, Post, Patch, Delete, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { TasksService } from './tasks.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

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
    @Query('page') page = 1,
    @Query('limit') limit = 20,
    @Query('filter') filter?: string,
  ) {
    return this.tasksService.findAll(userId, roleName, +page, +limit, filter);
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
  @ApiOperation({ summary: 'Criar tarefa' })
  create(@Body() body: any, @CurrentUser('id') userId: string) {
    return this.tasksService.create(body, userId);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Atualizar tarefa' })
  update(
    @Param('id') id: string,
    @Body() body: any,
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.tasksService.update(id, body, userId, roleName);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remover tarefa' })
  remove(
    @Param('id') id: string,
    @CurrentUser('id') userId: string,
    @CurrentUser('roleName') roleName: string,
  ) {
    return this.tasksService.remove(id, userId, roleName);
  }
}