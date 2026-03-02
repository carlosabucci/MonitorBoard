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

  getLatestManifest(): UpdateManifest | null {
    try {
      const filePath = join(__dirname, 'update-manifest.json');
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
    const filePath = join(__dirname, 'releases', fileName);

    if (!existsSync(filePath)) {
      this.logger.error(`Arquivo não encontrado: ${filePath}`);
      throw new NotFoundException('Arquivo de atualização não encontrado');
    }

    return filePath;
  }
}
