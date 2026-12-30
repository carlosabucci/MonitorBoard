import { Controller, Get, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { PainelRespostaDto } from './dto/stats-response.dto';
import { StatsService } from './stats.service';
import { Auth, CurrentUser } from '../../shared/decorators';

@ApiTags('Stats')
@Controller('stats')
@Auth()
export class StatsController {
  constructor(private readonly statsService: StatsService) {}

  @Get()
  @ApiOperation({ summary: 'Estatísticas do dashboard para o usuário autenticado' })
  @ApiOkResponse({ type: PainelRespostaDto })
  getDashboard(@CurrentUser('id') uid: string) {
    return this.statsService.getDashboard(uid);
  }
}
