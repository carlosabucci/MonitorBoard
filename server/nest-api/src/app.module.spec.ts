import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import * as request from 'supertest';

/**
 * O limite de requisições existe de verdade (#876, segurança).
 *
 * `ThrottlerModule.forRoot` e os `@Throttle` dos controllers sempre estiveram
 * lá, mas o `ThrottlerGuard` não era registrado em lugar nenhum — sem o guard,
 * a configuração inteira é decoração e não há limite nenhum, login incluído.
 *
 * O `AppModule` não é importado no topo de propósito: ele roda o
 * `ConfigModule.forRoot({ validate })` já no carregamento e a suíte quebraria
 * sem as variáveis de ambiente. Aqui o ambiente mínimo entra antes do import.
 */
const AMBIENTE = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
  JWT_SECRET: 'x'.repeat(40),
  JWT_REFRESH_SECRET: 'y'.repeat(40),
  TOTP_ENC_KEY: 'z'.repeat(40),
  COMPANY_INVITE_CODE: 'CODIGO-DE-TESTE-123',
  UPDATER_SECRET: 'w'.repeat(20),
};

describe('limite de requisições', () => {
  beforeAll(() => {
    Object.assign(process.env, AMBIENTE);
  });

  it('o AppModule registra o ThrottlerGuard como guard global', () => {
    // `require` depois de montar o ambiente: import estático roda antes.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { AppModule } = require('./app.module') as { AppModule: object };

    const provedores = (Reflect.getMetadata('providers', AppModule) ?? []) as Array<Record<string, unknown>>;
    const guard = provedores.find((p) => p && p.provide === APP_GUARD);

    expect(guard).toBeDefined();
    expect(guard?.useClass).toBe(ThrottlerGuard);
  });

  it('com o guard, a terceira requisição acima do limite recebe 429', async () => {
    const modulo = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 2 }])],
      controllers: [ControleDeTeste],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile();

    const app: INestApplication = modulo.createNestApplication();
    await app.init();

    try {
      await request(app.getHttpServer()).get('/teste').expect(200);
      await request(app.getHttpServer()).get('/teste').expect(200);
      await request(app.getHttpServer()).get('/teste').expect(429);
    } finally {
      await app.close();
    }
  });
});

import { Controller, Get } from '@nestjs/common';

@Controller('teste')
class ControleDeTeste {
  @Get()
  responder() {
    return { ok: true };
  }
}
