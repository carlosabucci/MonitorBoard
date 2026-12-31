import {
  Controller, Get, Post, Patch, Delete,
  Body, Query, Param,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery, ApiParam, ApiOkResponse } from '@nestjs/swagger';
import {
  VisaoGeralFinanceiraRespostaDto, SaudeFinanceiraRespostaDto, PontoDaTendenciaDto,
  CategoriaDoBreakdownDto, FolhaRespostaDto, PaginaDeTransacoesRespostaDto, TransacaoRespostaDto,
} from './dto/finance-response.dto';
import { MensagemRespostaDto } from '../auth/dto/auth-response.dto';
import { FinanceService } from './finance.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

@ApiTags('Finance')
@Controller('finances')
@Auth('view:finance_reports')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  // ── OVERVIEW ────────────────────────────────────────────────────────────────
  @Get('overview')
  @ApiOperation({ summary: '🔒 Visão geral financeira (KPIs, trend, transações, breakdown)' })
  @ApiOkResponse({ type: VisaoGeralFinanceiraRespostaDto })
  getOverview() {
    return this.financeService.getOverview();
  }

  // ── HEALTH STATS ────────────────────────────────────────────────────────────
  @Get('health')
  @ApiOperation({ summary: '🔒 Indicadores de saúde financeira (margem, runway, healthScore)' })
  @ApiOkResponse({ type: SaudeFinanceiraRespostaDto })
  getHealthStats() {
    return this.financeService.getHealthStats();
  }

  // ── MONTHLY TREND ────────────────────────────────────────────────────────────
  @Get('trend')
  @ApiOperation({ summary: '🔒 Tendência mensal de receita/despesa/lucro' })
  @ApiOkResponse({ type: [PontoDaTendenciaDto] })
  @ApiQuery({ name: 'months', required: false, description: 'Número de meses (default: 6)' })
  getMonthlyTrend(@Query('months') months?: string) {
    return this.financeService.getMonthlyTrend(months ? +months : 6);
  }

  // ── EXPENSE BREAKDOWN ────────────────────────────────────────────────────────
  @Get('breakdown')
  @ApiOperation({ summary: '🔒 Breakdown de despesas por categoria' })
  @ApiOkResponse({ type: [CategoriaDoBreakdownDto] })
  getExpenseBreakdown() {
    return this.financeService.getExpenseBreakdown();
  }

  // ── CATEGORIES ───────────────────────────────────────────────────────────────
  @Get('categories')
  @ApiOperation({ summary: '🔒 Lista de categorias cadastradas' })
  @ApiOkResponse({ type: [String] })
  getCategories() {
    return this.financeService.getCategories();
  }

  // ── TEAM PAYROLL ─────────────────────────────────────────────────────────────
  @Get('payroll')
  @Permissions('view:payroll')
  @ApiOperation({ summary: '🔒 Folha de pagamento e métricas de equipe' })
  @ApiOkResponse({ type: FolhaRespostaDto })
  getTeamPayroll() {
    return this.financeService.getTeamPayroll();
  }

  // ── TRANSACTIONS LIST (filtered + paginated) ─────────────────────────────────
  @Get('transactions')
  @ApiOperation({ summary: '🔒 Listar transações (filtro por tipo, categoria, busca, datas)' })
  @ApiOkResponse({ type: PaginaDeTransacoesRespostaDto })
  @ApiQuery({ name: 'page',     required: false })
  @ApiQuery({ name: 'limit',    required: false })
  @ApiQuery({ name: 'type',     required: false, enum: ['revenue', 'expense', 'transfer', 'all'] })
  @ApiQuery({ name: 'category', required: false })
  @ApiQuery({ name: 'search',   required: false })
  @ApiQuery({ name: 'from',     required: false, description: 'ISO date YYYY-MM-DD' })
  @ApiQuery({ name: 'to',       required: false, description: 'ISO date YYYY-MM-DD' })
  getTransactions(
    @Query('page')     page?:     string,
    @Query('limit')    limit?:    string,
    @Query('type')     type?:     string,
    @Query('category') category?: string,
    @Query('search')   search?:   string,
    @Query('from')     from?:     string,
    @Query('to')       to?:       string,
  ) {
    return this.financeService.getTransactions({ page, limit, type, category, search, from, to });
  }

  // ── CREATE TRANSACTION ───────────────────────────────────────────────────────
  @Post('transactions')
  @Permissions('view:payroll')
  @ApiOperation({ summary: '🔒 Registrar nova transação financeira' })
  @ApiOkResponse({ type: TransacaoRespostaDto })
  createTransaction(@Body() body: unknown, @CurrentUser('id') uid: string) {
    return this.financeService.createTransaction(body, uid);
  }

  // ── UPDATE TRANSACTION ───────────────────────────────────────────────────────
  @Patch('transactions/:id')
  @Permissions('view:payroll')
  @ApiOperation({ summary: '🔒 Atualizar transação existente' })
  @ApiOkResponse({ type: TransacaoRespostaDto })
  @ApiParam({ name: 'id', description: 'ID da transação' })
  updateTransaction(@Param('id') id: string, @Body() body: unknown) {
    return this.financeService.updateTransaction(id, body);
  }

  // ── DELETE TRANSACTION ───────────────────────────────────────────────────────
  @Delete('transactions/:id')
  @Permissions('view:payroll')
  @ApiOperation({ summary: '🔒 Remover transação' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  @ApiParam({ name: 'id', description: 'ID da transação' })
  deleteTransaction(@Param('id') id: string) {
    return this.financeService.deleteTransaction(id);
  }
}