import { Controller, Get, Post, Patch, Body, Param, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse, ApiCreatedResponse } from '@nestjs/swagger';
import { EstatisticasDaEquipeDto, MembroDaEquipeRespostaDto, StatusDePresencaRespostaDto } from './dto/team-response.dto';
import { ComentarioDaPessoaRespostaDto } from './dto/team-comment.dto';
import { TeamService } from './team.service';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Team')
@Controller('team')

@Auth()
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  @Get()
  @ApiOperation({ summary: 'Listar membros da equipe com status e cargo' })
  @ApiOkResponse({ type: [MembroDaEquipeRespostaDto] })
  findAll() { return this.teamService.findAll(); }

  @Get('stats')
  @ApiOperation({ summary: 'Contadores de status da equipe' })
  @ApiOkResponse({ type: EstatisticasDaEquipeDto })
  stats() { return this.teamService.getStats(); }

  @Get(':id/comments')
  @ApiOperation({ summary: 'Comentários da página da pessoa, mais recentes primeiro' })
  @ApiOkResponse({ type: [ComentarioDaPessoaRespostaDto] })
  comments(@Param('id') id: string) { return this.teamService.listComments(id); }

  @Post(':id/comments')
  @ApiOperation({ summary: 'Comentar na página da pessoa' })
  @ApiCreatedResponse({ type: ComentarioDaPessoaRespostaDto })
  addComment(@Param('id') id: string, @CurrentUser('id') autorId: string, @Body() corpo: unknown) {
    return this.teamService.addComment(id, autorId, corpo);
  }

  @Patch('status')
  @ApiOperation({ summary: 'Atualizar próprio status de presença' })
  @ApiOkResponse({ type: StatusDePresencaRespostaDto })
  updateStatus(@CurrentUser('id') id: string, @Body('status') status: 'online' | 'away' | 'offline') {
    return this.teamService.updateStatus(id, status);
  }
}
