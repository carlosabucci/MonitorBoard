import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';

export interface UpdatePlatformEntry {
  signature: string;
  url: string;
}

export interface UpdateManifest {
  version: string;
  notes: string;
  pub_date: string;
  platforms: Record<string, UpdatePlatformEntry>;
}

@Injectable()
export class UpdatesService {
  private readonly logger = new Logger(UpdatesService.name);

  private resolvePath(...segments: string[]): string {
    // Candidatos em ordem de prioridade:
    // 1. Relativo ao __dirname (dist compilado — funciona se nest-cli assets copiou o arquivo)
    // 2. Relativo ao process.cwd()/src (source disponível no Render em /opt/render/project/src/src/)
    // 3. Relativo ao process.cwd() direto
    const candidates = [
      join(__dirname, ...segments),
      join(process.cwd(), 'src', 'modules', 'updates', ...segments),
      join(process.cwd(), ...segments),
    ];

    for (const candidate of candidates) {
      if (existsSync(candidate)) {
        this.logger.debug(`Arquivo encontrado em: ${candidate}`);
        return candidate;
      }
    }

    // Retorna o primeiro candidato para mensagem de erro informativa
    this.logger.warn(
      `Arquivo não encontrado em nenhum candidato:\n${candidates.join('\n')}`,
    );
    return candidates[0];
  }

  getLatestManifest(): UpdateManifest | null {
    try {
      const filePath = this.resolvePath('update-manifest.json');
      const raw = readFileSync(filePath, 'utf-8');
      const manifest: UpdateManifest = JSON.parse(raw);

      if (!manifest.version || manifest.version === '') {
        return null;
      }

      return manifest;
    } catch (err) {
      this.logger.error('Falha ao ler update-manifest.json', err);
      return null;
    }
  }

  getReleasePath(platform: string): string {
    const manifest = this.getLatestManifest();
    if (!manifest) throw new NotFoundException('Nenhuma versão configurada');

    const ext = platform === 'windows' ? 'nsis.zip' : 'tar.gz';
    const fileName = `MonitorBoard_${manifest.version}.${ext}`;
    const filePath = this.resolvePath('releases', fileName);

    if (!existsSync(filePath)) {
      this.logger.error(`Arquivo não encontrado: ${filePath}`);
      throw new NotFoundException('Arquivo de atualização não encontrado');
    }

    return filePath;
  }
}
