import { Controller, Get, Post, Delete, Patch, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { HrService } from './hr.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

@ApiTags('HR')
@Controller({ path: 'hr', version: '1' })
@Auth('view:hr_notes')
export class HrController {
  constructor(private readonly hrService: HrService) {}

  @Get('notes')
  @ApiOperation({ summary: '🔒 Notas de RH' })
  getNotes(@CurrentUser('id') uid: string, @Query('subjectId') subjectId?: string) {
    return this.hrService.getNotes(uid, subjectId);
  }

  @Post('notes')
  @ApiOperation({ summary: '🔒 Criar nota de RH' })
  createNote(@Body() body: any, @CurrentUser('id') uid: string) {
    return this.hrService.createNote(body, uid);
  }

  @Delete('notes/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '🔒 Remover nota de RH' })
  deleteNote(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.hrService.deleteNote(id, uid);
  }

  @Get('hiring')
  @ApiOperation({ summary: '🔒 Vagas de recrutamento' })
  getHiringRoles() {
    return this.hrService.getHiringRoles();
  }

  @Post('hiring')
  @ApiOperation({ summary: '🔒 Criar vaga' })
  createHiringRole(@Body() body: any) {
    return this.hrService.createHiringRole(body);
  }

  @Patch('hiring/:id')
  @ApiOperation({ summary: '🔒 Atualizar vaga' })
  updateHiringRole(@Param('id') id: string, @Body() body: any) {
    return this.hrService.updateHiringRole(id, body);
  }

  @Get('pulse')
  @ApiOperation({ summary: '🔒 Dados do Pulse da empresa + kudos' })
  getPulse() {
    return this.hrService.getPulse();
  }

  @Post('kudos')
  @ApiOperation({ summary: 'Dar kudos a um colega' })
  createKudos(@CurrentUser('id') uid: string, @Body() body: { toId: string; message: string }) {
    return this.hrService.createKudos(uid, body);
  }
}