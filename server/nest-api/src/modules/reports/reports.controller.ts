import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiOkResponse } from '@nestjs/swagger';
import {
  RelatorioCompletoRespostaDto, VisaoGeralDoRelatorioRespostaDto, DesempenhoDaPessoaDto,
  DiaDeAtividadeDto, NpsRespostaDto, OperacoesRespostaDto,
} from './dto/reports-response.dto';
import { CategoriaDoBreakdownDto, PontoDaTendenciaDto } from '../finance/dto/finance-response.dto';
import { ReportsService } from './reports.service';
import { Auth } from '../../shared/decorators';

@ApiTags('Reports')
@Controller('reports')
@Auth('view:finance_reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  /**
   * GET /reports
   * Full composite report — overview + team + financial + ops + NPS
   */
  @Get()
  @ApiOperation({ summary: '🔒 Relatório completo (KPIs, equipe, financeiro, operações)' })
  @ApiOkResponse({ type: RelatorioCompletoRespostaDto })
  @ApiQuery({ name: 'period', required: false, description: 'Ex: fev, jan, q1, 2024' })
  getFullReport(@Query('period') period?: string) {
    return this.reportsService.getFullReport(period);
  }

  /**
   * GET /reports/overview
   * High-level KPIs: MRR, NPS, Churn, Uptime, Tickets, etc.
   */
  @Get('overview')
  @ApiOperation({ summary: '🔒 KPIs gerais do período' })
  @ApiOkResponse({ type: VisaoGeralDoRelatorioRespostaDto })
  @ApiQuery({ name: 'period', required: false })
  getOverview(@Query('period') period?: string) {
    return this.reportsService.getOverview(period);
  }

  /**
   * GET /reports/team
   * Per-member performance score, task count, messages, commits
   */
  @Get('team')
  @ApiOperation({ summary: '🔒 Desempenho por membro da equipe' })
  @ApiOkResponse({ type: [DesempenhoDaPessoaDto] })
  getTeamPerformance() {
    return this.reportsService.getTeamPerformance();
  }

  /**
   * GET /reports/financial
   * Monthly revenue/expense/profit trend (last N months)
   */
  @Get('financial')
  @ApiOperation({ summary: '🔒 Tendência financeira mensal' })
  @ApiOkResponse({ type: [PontoDaTendenciaDto] })
  @ApiQuery({ name: 'months', required: false, description: 'Número de meses retroativos (default: 6)' })
  getFinancialTrend(@Query('months') months?: string) {
    return this.reportsService.getFinancialTrend(months ? +months : 6);
  }

  /**
   * GET /reports/expenses
   * Expense breakdown by category with % of total
   */
  @Get('expenses')
  @ApiOperation({ summary: '🔒 Breakdown de despesas por categoria' })
  @ApiOkResponse({ type: [CategoriaDoBreakdownDto] })
  getExpenseBreakdown() {
    return this.reportsService.getExpenseBreakdown();
  }

  /**
   * GET /reports/activity
   * 7-day activity chart: tasks, messages, commits per day
   */
  @Get('activity')
  @ApiOperation({ summary: '🔒 Atividade semanal (tarefas, mensagens, commits)' })
  @ApiOkResponse({ type: [DiaDeAtividadeDto] })
  getWeeklyActivity() {
    return this.reportsService.getWeeklyActivity();
  }

  /**
   * GET /reports/nps
   * NPS score + promoters/neutrals/detractors breakdown
   */
  @Get('nps')
  @ApiOperation({ summary: '🔒 NPS Score e distribuição de respondentes' })
  @ApiOkResponse({ type: NpsRespostaDto })
  getNps() {
    return this.reportsService.getNpsBreakdown();
  }

  /**
   * GET /reports/operations
   * System status, uptime, incident counts, deploy frequency
   */
  @Get('operations')
  @ApiOperation({ summary: '🔒 Status de sistemas e métricas operacionais' })
  @ApiOkResponse({ type: OperacoesRespostaDto })
  getOperations() {
    return this.reportsService.getOperationsStatus();
  }
}