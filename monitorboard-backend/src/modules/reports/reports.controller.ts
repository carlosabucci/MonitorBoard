import { Controller, Get, Version } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { Auth } from '../../shared/decorators';

@ApiTags('Reports')
@Controller('reports')
@Auth()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get('weekly-activity')
  @ApiOperation({ summary: 'Atividade semanal (tasks + messages por dia)' })
  weeklyActivity() { return this.reportsService.getWeeklyActivity(); }

  @Get('summary')
  @ApiOperation({ summary: 'Resumo geral da plataforma' })
  summary() { return this.reportsService.getSummary(); }
}
