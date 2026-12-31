import { Controller, Get, Post, Delete, Patch, Body, Param, Query, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import {
  CandidatoRespostaDto, EntrevistaRespostaDto, EventoDeEtapaDto, FeedbackDeEntrevistaDto, NotaDeRhRespostaDto, PulseRespostaDto, VagaRespostaDto, KudosRespostaDto,
} from './dto/hr-response.dto';
import { MensagemRespostaDto } from '../auth/dto/auth-response.dto';
import { HrService } from './hr.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

@ApiTags('HR')
@Controller({ path: 'hr', version: '1' })
@Auth('view:hr_notes')
export class HrController {
  constructor(private readonly hrService: HrService) {}

  @Get('notes')
  @ApiOperation({ summary: '🔒 Notas de RH' })
  @ApiOkResponse({ type: [NotaDeRhRespostaDto] })
  getNotes(@CurrentUser('id') uid: string, @Query('subjectId') subjectId?: string) {
    return this.hrService.getNotes(uid, subjectId);
  }

  @Post('notes')
  @ApiOperation({ summary: '🔒 Criar nota de RH' })
  @ApiOkResponse({ type: NotaDeRhRespostaDto })
  createNote(@Body() body: unknown, @CurrentUser('id') uid: string) {
    return this.hrService.createNote(body, uid);
  }

  @Delete('notes/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '🔒 Remover nota de RH', description: 'Só o autor remove, e a remoção deixa rastro no AuditLog.' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  deleteNote(@Param('id') id: string, @CurrentUser('id') uid: string) {
    return this.hrService.deleteNote(id, uid);
  }

  @Get('hiring')
  @ApiOperation({ summary: '🔒 Vagas de recrutamento' })
  @ApiOkResponse({ type: [VagaRespostaDto] })
  getHiringRoles() {
    return this.hrService.getHiringRoles();
  }

  @Post('hiring')
  @ApiOperation({ summary: '🔒 Criar vaga' })
  @ApiOkResponse({ type: VagaRespostaDto })
  createHiringRole(@Body() body: unknown) {
    return this.hrService.createHiringRole(body);
  }

  @Patch('hiring/:id')
  @ApiOperation({ summary: '🔒 Atualizar vaga' })
  @ApiOkResponse({ type: VagaRespostaDto })
  updateHiringRole(@Param('id') id: string, @Body() body: unknown) {
    return this.hrService.updateHiringRole(id, body);
  }

  @Get('hiring/:id/candidates')
  @ApiOperation({ summary: '🔒 Candidatos da vaga' })
  @ApiOkResponse({ type: [CandidatoRespostaDto] })
  getCandidatos(@Param('id') id: string) {
    return this.hrService.getCandidatos(id);
  }

  @Post('hiring/:id/candidates')
  @Permissions('manage:hiring')
  @ApiOperation({ summary: '🔒 Candidatar alguém a uma vaga' })
  @ApiOkResponse({ type: CandidatoRespostaDto })
  createCandidato(@Param('id') id: string, @Body() body: unknown, @CurrentUser('id') uid: string) {
    return this.hrService.createCandidato(id, body, uid);
  }

  @Patch('candidates/:id/stage')
  @Permissions('manage:hiring')
  @ApiOperation({ summary: '🔒 Mover o candidato de etapa', description: 'A mudança grava histórico: de onde veio, para onde foi e quem moveu.' })
  @ApiOkResponse({ type: CandidatoRespostaDto })
  moverCandidato(@Param('id') id: string, @Body() body: unknown, @CurrentUser('id') uid: string) {
    return this.hrService.moverCandidato(id, body, uid);
  }

  @Get('candidates/:id/stage-events')
  @ApiOperation({
    summary: '🔒 Histórico de etapa do candidato',
    description: 'Do mais recente para o mais antigo, com quem moveu. É leitura do que a mudança de etapa já grava.',
  })
  @ApiOkResponse({ type: [EventoDeEtapaDto] })
  getEventosDeEtapa(@Param('id') id: string) {
    return this.hrService.getEventosDeEtapa(id);
  }

  @Get('candidates/:id/interviews')
  @ApiOperation({ summary: '🔒 Entrevistas do candidato' })
  @ApiOkResponse({ type: [EntrevistaRespostaDto] })
  getEntrevistas(@Param('id') id: string) {
    return this.hrService.getEntrevistas(id);
  }

  @Post('candidates/:id/interviews')
  @Permissions('manage:hiring')
  @ApiOperation({ summary: '🔒 Marcar entrevista' })
  @ApiOkResponse({ type: EntrevistaRespostaDto })
  createEntrevista(@Param('id') id: string, @Body() body: unknown) {
    return this.hrService.createEntrevista(id, body);
  }

  @Get('interviews/:id/feedback')
  @ApiOperation({ summary: '🔒 O que saiu da entrevista', description: 'Um registro por entrevistador.' })
  @ApiOkResponse({ type: [FeedbackDeEntrevistaDto] })
  getFeedbackDaEntrevista(@Param('id') id: string) {
    return this.hrService.getFeedbackDaEntrevista(id);
  }

  @Post('interviews/:id/feedback')
  @Permissions('manage:hiring')
  @ApiOperation({
    summary: '🔒 Avaliar a entrevista',
    description: 'Só quem entrevistou avalia. Reavaliar edita a linha de quem escreve, em vez de criar a segunda.',
  })
  @ApiOkResponse({ type: FeedbackDeEntrevistaDto })
  criarFeedback(@Param('id') id: string, @Body() body: unknown, @CurrentUser('id') uid: string) {
    return this.hrService.criarFeedback(id, body, uid);
  }

  @Get('pulse')
  @ApiOperation({ summary: '🔒 Dados do Pulse da empresa + kudos' })
  @ApiOkResponse({ type: PulseRespostaDto })
  getPulse() {
    return this.hrService.getPulse();
  }

  @Post('kudos')
  @ApiOperation({ summary: 'Dar kudos a um colega' })
  @ApiOkResponse({ type: KudosRespostaDto })
  createKudos(@CurrentUser('id') uid: string, @Body() body: { toId: string; message: string; categoria?: string | null }) {
    return this.hrService.createKudos(uid, body);
  }
}