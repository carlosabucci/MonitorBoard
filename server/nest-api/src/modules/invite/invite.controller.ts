import {
  Controller, Post, Get, Delete, Body, Param,
  HttpCode, HttpStatus, UsePipes,
} from '@nestjs/common';
import {
  ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam, ApiCreatedResponse, ApiOkResponse,
} from '@nestjs/swagger';
import { InviteService } from './invite.service';
import {
  GenerateInviteSchema, RevokeInviteSchema,
  GenerateInviteDto, RevokeInviteDto,
} from './invite.schema';
import { ZodValidationPipe } from '../../shared/pipes/zod-validation.pipe';
import {
  ConviteGeradoRespostaDto, ConviteRespostaDto, EstatisticasDeConvitesRespostaDto,
} from './dto/invite-response.dto';
import { MensagemRespostaDto } from '../auth/dto/auth-response.dto';
import { Auth, CurrentUser, Roles } from '../../shared/decorators';

@ApiTags('Invite Codes')
@ApiBearerAuth('access-token')
@Auth()
@Roles('admin')
@Controller({ path: 'invites', version: '1' })
export class InviteController {
  constructor(private readonly inviteService: InviteService) {}

  @Post()
  @UsePipes(new ZodValidationPipe(GenerateInviteSchema))
  @ApiOperation({
    summary: 'Gerar novo código de convite',
    description: 'Gera um código no formato `ABCD-1234`. Expiração padrão de 48 horas.',
  })
  @ApiCreatedResponse({ type: ConviteGeradoRespostaDto, description: 'Código gerado com sucesso.' })
  @ApiResponse({ status: 401, description: 'Não autenticado.' })
  @ApiResponse({ status: 403, description: 'Sem permissão (requer admin).' })
  generate(@Body() dto: GenerateInviteDto, @CurrentUser('id') id: string) {
    return this.inviteService.generate(dto, id);
  }

  @Get()
  @ApiOperation({ summary: 'Listar todos os códigos', description: 'Retorna todos os convites com status calculado: active | used | revoked | expired.' })
  @ApiOkResponse({ type: [ConviteRespostaDto], description: 'Lista de convites.' })
  findAll() {
    return this.inviteService.findAll();
  }

  @Get('stats')
  @ApiOperation({ summary: 'Estatísticas dos convites', description: 'Total, ativos, usados, revogados e expirados.' })
  @ApiOkResponse({ type: EstatisticasDeConvitesRespostaDto, description: 'Estatísticas.' })
  stats() {
    return this.inviteService.getStats();
  }

  @Get(':code')
  @ApiParam({ name: 'code', example: 'ABCD-1234', description: 'Código no formato LLLL-NNNN' })
  @ApiOperation({ summary: 'Buscar código específico' })
  @ApiOkResponse({ type: ConviteRespostaDto, description: 'Detalhes do convite.' })
  @ApiResponse({ status: 404, description: 'Código não encontrado.' })
  findOne(@Param('code') code: string) {
    return this.inviteService.findOne(code.toUpperCase());
  }

  @Delete('revoke')
  @HttpCode(HttpStatus.OK)
  @UsePipes(new ZodValidationPipe(RevokeInviteSchema))
  @ApiOperation({ summary: 'Revogar um código específico' })
  @ApiOkResponse({ type: MensagemRespostaDto, description: 'Código revogado.' })
  @ApiResponse({ status: 400, description: 'Código já usado ou já revogado.' })
  @ApiResponse({ status: 404, description: 'Código não encontrado.' })
  revoke(@Body() dto: RevokeInviteDto, @CurrentUser('id') id: string) {
    return this.inviteService.revoke(dto, id);
  }

  @Delete('revoke-all')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Revogar todos os códigos ativos',
    description: 'Revoga em lote todos os convites que ainda não foram usados nem expirados.',
  })
  @ApiOkResponse({ type: MensagemRespostaDto, description: 'Todos os ativos revogados.' })
  revokeAll(@CurrentUser('id') id: string) {
    return this.inviteService.revokeAll(id);
  }

  @Delete('cleanup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Limpar códigos expirados',
    description: 'Remove permanentemente os códigos expirados que nunca foram usados.',
  })
  @ApiOkResponse({ type: MensagemRespostaDto, description: 'Limpeza concluída.' })
  cleanup() {
    return this.inviteService.cleanupExpired();
  }
}