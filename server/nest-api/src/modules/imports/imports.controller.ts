import { Body, Controller, Post, UsePipes } from '@nestjs/common';
import { ApiOperation, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Auth, CurrentUser, Permissions } from '../../shared/decorators';
import { ZodValidationPipe } from '../../shared/pipes/zod-validation.pipe';
import { ImportsService } from './imports.service';
import {
  ImportarEquipeSchema,
  ImportarTarefasSchema,
  type ImportarEquipeDto,
  type ImportarTarefasDto,
  ResultadoDaImportacaoDto,
} from './dto/import.dto';

/**
 * Importação em lote (#871).
 *
 * A tela lê o CSV, mostra a pré-visualização e manda as linhas para cá. A rota
 * é de lote porque o critério é transação: ou o que validou entra inteiro, ou
 * nada entra. Importar linha a linha pela rota normal deixaria metade do
 * arquivo dentro do banco quando a décima linha falhasse.
 */
@ApiTags('Imports')
@Controller({ path: 'imports', version: '1' })
@Auth()
export class ImportsController {
  constructor(private readonly importsService: ImportsService) {}

  @Post('team')
  @Permissions('manage:users')
  @UsePipes(new ZodValidationPipe(ImportarEquipeSchema))
  @ApiOperation({
    summary: 'Importar pessoas em lote',
    description:
      'Chave da duplicata é o e-mail. `modo: "pular"` (padrão) ignora quem já existe; `"atualizar"` atualiza nome e área, nunca o cargo. ' +
      '`convidar: true` cria um convite por pessoa criada e devolve os códigos — desligado por padrão.',
  })
  @ApiOkResponse({ type: ResultadoDaImportacaoDto })
  importarEquipe(@Body() dto: ImportarEquipeDto, @CurrentUser('id') autorId: string) {
    return this.importsService.importarEquipe(dto, autorId);
  }

  @Post('tasks')
  @UsePipes(new ZodValidationPipe(ImportarTarefasSchema))
  @ApiOperation({
    summary: 'Importar tarefas em lote',
    description:
      'Chave da duplicata é título + projeto. Projeto e responsável são resolvidos por nome e e-mail; o que não existir volta no relatório, com a linha.',
  })
  @ApiOkResponse({ type: ResultadoDaImportacaoDto })
  importarTarefas(@Body() dto: ImportarTarefasDto, @CurrentUser('id') autorId: string) {
    return this.importsService.importarTarefas(dto, autorId);
  }
}
