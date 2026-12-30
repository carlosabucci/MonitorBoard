import { Controller, Get, Query, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { PaginaDeAuditoriaRespostaDto, ResumoDaAuditoriaRespostaDto } from './dto/audit-response.dto';
import { AuditService } from './audit.service';
import { Auth } from '../../shared/decorators';

@ApiTags('Audit')
@Controller('audit')
@Auth('view:audit_logs')
export class AuditController {
  constructor(private readonly auditService: AuditService) {}

  @Get()
  @ApiOperation({ summary: '🔒 Logs de auditoria paginados' })
  @ApiOkResponse({ type: PaginaDeAuditoriaRespostaDto })
  findAll(
    @Query('page') page = 1,
    @Query('limit') limit = 50,
    @Query('userId') userId?: string,
    @Query('action') action?: string,
  ) {
    return this.auditService.findAll(+page, +limit, userId, action);
  }

  @Get('summary')
  @ApiOperation({ summary: '🔒 Resumo de auditoria dos últimos 7 dias' })
  @ApiOkResponse({ type: ResumoDaAuditoriaRespostaDto })
  summary() {
    return this.auditService.getSummary();
  }
}
