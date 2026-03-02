import { Controller, Get, Headers, HttpStatus, Res, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../shared/decorators';
import { UpdatesService } from './updates.service';

@ApiTags('Updates')
@Controller('updates')
export class UpdatesController {
  constructor(
    private readonly updatesService: UpdatesService,
    private readonly config: ConfigService,
  ) {}

  /**
   * Endpoint consumido pelo Tauri updater.
   * Requer o header X-Update-Token com o segredo configurado em UPDATER_SECRET.
   * Retorna o manifesto da versão mais recente em formato Tauri v2.
   * Retorna 204 se não houver atualização configurada.
   */
  @Public()
  @Get('latest')
  @ApiOperation({ summary: 'Manifesto de atualização para o Tauri updater' })
  getLatest(
    @Headers('x-update-token') token: string | undefined,
    @Res() res: Response,
  ) {
    const secret = this.config.getOrThrow<string>('UPDATER_SECRET');

    if (!token || token !== secret) {
      throw new UnauthorizedException();
    }

    const manifest = this.updatesService.getLatestManifest();

    if (!manifest) {
      return res.status(HttpStatus.NO_CONTENT).send();
    }

    return res.status(HttpStatus.OK).json(manifest);
  }
}
