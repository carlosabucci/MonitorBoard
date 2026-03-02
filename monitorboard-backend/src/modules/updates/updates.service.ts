import { Injectable, Logger } from '@nestjs/common';
import { readFileSync } from 'fs';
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

      // Se a versão ainda não foi preenchida, não há update disponível
      if (!manifest.version || manifest.version === '') {
        return null;
      }

      return manifest;
    } catch (err) {
      this.logger.error('Falha ao ler update-manifest.json', err);
      return null;
    }
  }
}
