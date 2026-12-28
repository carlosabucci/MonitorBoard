import { Controller, Get, Version } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { StatsService } from './stats.service';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Stats')
@Controller('stats')
@Auth()
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get()
  @ApiOperation({ summary: 'Estatísticas do dashboard para o usuário autenticado' })
  getDashboard(@CurrentUser('id') uid: string) {
    return this.statsService.getDashboard(uid);
  }
}
