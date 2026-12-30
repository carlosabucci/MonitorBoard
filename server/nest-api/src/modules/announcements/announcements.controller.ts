import { Controller, Get, Post, Patch, Delete, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AnnouncementsService } from './announcements.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

@ApiTags('Announcements')
@Controller({ path: 'announcements', version: '1' })
@Auth()
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar comunicados' })
  findAll() { return this.announcementsService.findAll(); }

  @Get(':id')
  @ApiOperation({ summary: 'Detalhe de um comunicado' })
  findOne(@Param('id') id: string) { return this.announcementsService.findOne(id); }

  @Post()
  @ApiOperation({ summary: 'Criar comunicado' })
  @Permissions('create:announcement')
  create(@Body() body: any, @CurrentUser('id') uid: string) { return this.announcementsService.create(body, uid); }

  @Patch(':id')
  @ApiOperation({ summary: 'Editar comunicado' })
  @Permissions('create:announcement')
  update(@Param('id') id: string, @Body() body: any) { return this.announcementsService.update(id, body); }

  @Delete(':id')
  @ApiOperation({ summary: 'Remover comunicado' })
  @HttpCode(HttpStatus.OK)
  @Permissions('delete:any')
  remove(@Param('id') id: string) { return this.announcementsService.remove(id); }
}