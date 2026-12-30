import { Controller, Get, Post, Patch, Delete, Body, Param, HttpCode, HttpStatus, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse, ApiCreatedResponse, ApiNotFoundResponse } from '@nestjs/swagger';
import { MensagemRespostaDto } from '../auth/dto/auth-response.dto';
import { ProjetoRespostaDto } from './dto/project-response.dto';
import { ProjectsService } from './projects.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

@ApiTags('Projects')
@Controller('projects')
@Auth()
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar todos os projetos', description: 'Com o time, a contagem de tarefas e a situação derivada pelo servidor.' })
  @ApiOkResponse({ type: [ProjetoRespostaDto] })
  findAll() { return this.projectsService.findAll(); }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhes de um projeto' })
  @ApiOkResponse({ type: ProjetoRespostaDto })
  @ApiNotFoundResponse({ description: 'Projeto não encontrado.' })
  findOne(@Param('id') id: string) { return this.projectsService.findOne(id); }

  @Post()
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Criar projeto' })
  @ApiCreatedResponse({ type: ProjetoRespostaDto })
  create(@Body() body: any, @CurrentUser('id') uid: string) { return this.projectsService.create(body, uid); }

  @Patch(':id')
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Atualizar projeto' })
  @ApiOkResponse({ type: ProjetoRespostaDto })
  update(@Param('id') id: string, @Body() body: any) { return this.projectsService.update(id, body); }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Remover projeto' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  remove(@Param('id') id: string) { return this.projectsService.remove(id); }
}
