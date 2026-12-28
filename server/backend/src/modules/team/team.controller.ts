import { Controller, Get, Patch, Body, Version } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { TeamService } from './team.service';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Team')
@Controller('team')

@Auth()
export class TeamController {
  constructor(private readonly teamService: TeamService) {}

  @Get()
  @ApiOperation({ summary: 'Listar membros da equipe com status e cargo' })
  findAll() { return this.teamService.findAll(); }

  @Get('stats')
  @ApiOperation({ summary: 'Contadores de status da equipe' })
  stats() { return this.teamService.getStats(); }

  @Patch('status')
  @ApiOperation({ summary: 'Atualizar próprio status de presença' })
  updateStatus(@CurrentUser('id') id: string, @Body('status') status: 'online' | 'away' | 'offline') {
    return this.teamService.updateStatus(id, status);
  }
}
