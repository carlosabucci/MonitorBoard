import { Controller, Get } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import * as request from 'supertest';
import { TtlThrottlerStorage } from './ttl-throttler.storage';

@Controller()
class ControleDeTeste {
  @Get('ping')
  @Throttle({ default: { ttl: 60_000, limit: 2 } })
  ping() {
    return { ok: true };
  }
}

/**
 * Rate limit em memória sem um timer por request (auditoria S5).
 *
 * O storage do `@nestjs/throttler` agenda um `setTimeout` a cada incremento e
 * mantém a chave para sempre. Estes casos prendem as duas coisas que doem: o
 * incremento não pode agendar nada, e chave vencida não pode ficar na memória.
 */
describe('TtlThrottlerStorage', () => {
  it('conta as batidas na mesma janela e informa quanto falta para vencer', async () => {
    const storage = new TtlThrottlerStorage();

    const primeira = await storage.increment('ip:1.2.3.4', 60_000);
    const segunda = await storage.increment('ip:1.2.3.4', 60_000);

    expect(primeira.totalHits).toBe(1);
    expect(segunda.totalHits).toBe(2);
    expect(segunda.timeToExpire).toBeGreaterThan(0);
    expect(segunda.timeToExpire).toBeLessThanOrEqual(60);
    storage.onApplicationShutdown();
  });

  it('não agenda timer por incremento', async () => {
    const storage = new TtlThrottlerStorage();
    const agendar = jest.spyOn(global, 'setTimeout');

    for (let i = 0; i < 100; i++) await storage.increment(`ip:10.0.0.${i % 5}`, 60_000);

    expect(agendar).not.toHaveBeenCalled();
    agendar.mockRestore();
    storage.onApplicationShutdown();
  });

  it('chave com janela vencida recomeça a contagem', async () => {
    const storage = new TtlThrottlerStorage();

    await storage.increment('ip:9.9.9.9', 10);
    await new Promise((resolve) => setTimeout(resolve, 25));
    const depois = await storage.increment('ip:9.9.9.9', 10);

    expect(depois.totalHits).toBe(1);
    storage.onApplicationShutdown();
  });

  it('a varredura joga fora só as janelas vencidas', async () => {
    const storage = new TtlThrottlerStorage();

    await storage.increment('curta', 10);
    await storage.increment('longa', 60_000);
    await new Promise((resolve) => setTimeout(resolve, 25));

    storage.limpar();

    expect(storage.tamanho).toBe(1);
    storage.onApplicationShutdown();
  });

  it('serve de storage para o guard: o limite da rota continua valendo', async () => {
    const storage = new TtlThrottlerStorage();
    const modulo = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot({
          storage,
          throttlers: [{ ttl: 60_000, limit: 2 }],
        }),
      ],
      controllers: [ControleDeTeste],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile();

    const app = modulo.createNestApplication();
    await app.init();

    expect((await request(app.getHttpServer()).get('/ping')).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/ping')).status).toBe(200);
    expect((await request(app.getHttpServer()).get('/ping')).status).toBe(429);

    await app.close();
    storage.onApplicationShutdown();
  });
});
