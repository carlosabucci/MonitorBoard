import { Controller, Get, Patch, Body, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { EstatisticasDaEquipeDto, MembroDaEquipeRespostaDto, StatusDePresencaRespostaDto } from './dto/team-response.dto';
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

  @Patch('status')
  @ApiOperation({ summary: 'Atualizar próprio status de presença' })
  @ApiOkResponse({ type: StatusDePresencaRespostaDto })
  updateStatus(@CurrentUser('id') id: string, @Body('status') status: 'online' | 'away' | 'offline') {
    return this.teamService.updateStatus(id, status);
  }
}
