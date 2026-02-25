import { Controller, Get, Post, Patch, Delete, Body, Param, HttpCode, HttpStatus, Version } from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { OkrService } from './okr.service';
import { Auth, Permissions } from '../../shared/decorators';

@ApiTags('OKR')
@Controller('okr')
@Auth()
export class OkrController {
  constructor(private readonly okrService: OkrService) {}

  @Get()    @ApiOperation({ summary: 'Listar OKRs' })
  findAll() { return this.okrService.findAll(); }

  @Get(':id') @ApiOperation({ summary: 'OKR por ID' })
  findOne(@Param('id') id: string) { return this.okrService.findOne(id); }

  @Post()
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Criar OKR' })
  create(@Body() body: any) { return this.okrService.create(body); }

  @Patch(':id')
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Atualizar OKR' })
  update(@Param('id') id: string, @Body() body: any) { return this.okrService.update(id, body); }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @Permissions('manage:projects')
  @ApiOperation({ summary: 'Remover OKR' })
  remove(@Param('id') id: string) { return this.okrService.remove(id); }
}
