import { Injectable } from '@nestjs/common';
import { versaoDaApi } from './shared/versao';

@Injectable()
export class AppService {
  getHealth() {
    return {
      status: 'ok',
      app: 'Inserth API',
      version: versaoDaApi(),
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || 'development',
    };
  }
}
