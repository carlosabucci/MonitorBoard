import { Controller, Get, Post, Body, Query, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { FinanceService } from './finance.service';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';

@ApiTags('Finance')
@Controller('finance')

@Auth('view:finance_reports')
export class FinanceController {
  constructor(private readonly financeService: FinanceService) {}

  @Get()
  @ApiOperation({ summary: '🔒 Visão geral financeira (KPIs, transações, breakdown)' })
  getOverview() {
    return this.financeService.getOverview();
  }

  @Get('transactions')
  @ApiOperation({ summary: '🔒 Listar transações paginadas' })
  getTransactions(@Query('page') page = 1, @Query('limit') limit = 20) {
    return this.financeService.getTransactions(+page, +limit);
  }

  @Post('transactions')
  @Permissions('view:payroll')
  @ApiOperation({ summary: '🔒 Registrar transação financeira' })
  create(@Body() body: any, @CurrentUser('id') uid: string) {
    return this.financeService.createTransaction(body, uid);
  }
}
