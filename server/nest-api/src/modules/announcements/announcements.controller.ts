import { Controller, Get, Post, Patch, Delete, Body, Param, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { ComunicadoRespostaDto } from './dto/announcement-response.dto';
import { MensagemRespostaDto } from '../auth/dto/auth-response.dto';
import { AnnouncementsService } from './announcements.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

@ApiTags('Announcements')
@Controller({ path: 'announcements', version: '1' })
@Auth()
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get()
  @ApiOperation({ summary: 'Listar comunicados', description: 'Fixados primeiro, depois os mais recentes.' })
  @ApiOkResponse({ type: [ComunicadoRespostaDto] })
  findAll() { return this.announcementsService.findAll(); }

  @Get(':id')
  @ApiOperation({ summary: 'Comunicado por ID' })
  @ApiOkResponse({ type: ComunicadoRespostaDto })
  findOne(@Param('id') id: string) { return this.announcementsService.findOne(id); }

  @Post()
  @Permissions('create:announcement')
  @ApiOperation({ summary: 'Publicar comunicado' })
  @ApiOkResponse({ type: ComunicadoRespostaDto })
  create(@Body() body: unknown, @CurrentUser('id') uid: string) { return this.announcementsService.create(body, uid); }

  @Patch(':id')
  @Permissions('create:announcement')
  @ApiOperation({ summary: 'Editar comunicado' })
  @ApiOkResponse({ type: ComunicadoRespostaDto })
  update(@Param('id') id: string, @Body() body: unknown) { return this.announcementsService.update(id, body); }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Permissions('delete:any')
  @ApiOperation({ summary: 'Remover comunicado' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  remove(@Param('id') id: string) { return this.announcementsService.remove(id); }
}