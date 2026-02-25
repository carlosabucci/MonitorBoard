import { Controller, Get, Post, Patch, Delete, Body, Param, HttpCode, HttpStatus, Version } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ProjectsService } from './projects.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

@ApiTags('Projects')
@Controller('projects')
@Auth()
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar todos os projetos' })
  findAll() { return this.projectsService.findAll(); }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhes de um projeto' })
  findOne(@Param('id') id: string) { return this.projectsService.findOne(id); }

  @Post()
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Criar projeto' })
  create(@Body() body: any, @CurrentUser('id') uid: string) { return this.projectsService.create(body, uid); }

  @Patch(':id')
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Atualizar projeto' })
  update(@Param('id') id: string, @Body() body: any) { return this.projectsService.update(id, body); }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Remover projeto' })
  remove(@Param('id') id: string) { return this.projectsService.remove(id); }
}
