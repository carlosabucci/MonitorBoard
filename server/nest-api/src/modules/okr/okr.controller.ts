import { Controller, Get, Post, Patch, Delete, Body, Param, HttpCode, HttpStatus, Version } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiOkResponse } from '@nestjs/swagger';
import { OkrRespostaDto } from './dto/okr-response.dto';
import { MensagemRespostaDto } from '../auth/dto/auth-response.dto';
import { OkrService } from './okr.service';
import { Auth, Permissions } from '../../shared/decorators';

@ApiTags('OKR')
@Controller('okr')
@Auth()
export class OkrController {
  constructor(private readonly okrService: OkrService) {}

  @Get()
  @ApiOperation({ summary: 'Listar OKRs', description: 'Do maior progresso para o menor.' })
  @ApiOkResponse({ type: [OkrRespostaDto] })
  findAll() { return this.okrService.findAll(); }

  @Get(':id')
  @ApiOperation({ summary: 'OKR por ID' })
  @ApiOkResponse({ type: OkrRespostaDto })
  findOne(@Param('id') id: string) { return this.okrService.findOne(id); }

  @Post()
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Criar OKR' })
  @ApiOkResponse({ type: OkrRespostaDto })
  create(@Body() body: any) { return this.okrService.create(body); }

  @Patch(':id')
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Atualizar OKR' })
  @ApiOkResponse({ type: OkrRespostaDto })
  update(@Param('id') id: string, @Body() body: any) { return this.okrService.update(id, body); }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Remover OKR' })
  @ApiOkResponse({ type: MensagemRespostaDto })
  remove(@Param('id') id: string) { return this.okrService.remove(id); }
}
