import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Test } from '@nestjs/testing';
import { Controller, Get, INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './app.module';

/**
 * O limite de requisições existe de verdade.
 *
 * O `ThrottlerModule.forRoot` estava no `AppModule` e os `@Throttle` estavam nos
 * controllers, mas ninguém registrava o `ThrottlerGuard`: sem ele, a
 * configuração não faz nada e não havia limite nenhum — nem no login. Este teste
 * prende as duas metades: o provider no `AppModule` e o 429 acontecendo.
 */

@Controller('limite')
class ControladorDeTeste {
  @Get()
  responder() {
    return { ok: true };
  }
}

describe('limite de requisições', () => {
  it('o AppModule registra o ThrottlerGuard como guard global', () => {
    const providers = Reflect.getMetadata('providers', AppModule) as Array<{
      provide?: unknown;
      useClass?: unknown;
    }>;

    const guarda = providers.find((p) => p.provide === APP_GUARD);

    expect(guarda?.useClass).toBe(ThrottlerGuard);
  });

  it('passar do limite responde 429', async () => {
    const modulo = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 2 }])],
      controllers: [ControladorDeTeste],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile();

    const app: INestApplication = modulo.createNestApplication();
    await app.init();

    try {
      await request(app.getHttpServer()).get('/limite').expect(200);
      await request(app.getHttpServer()).get('/limite').expect(200);
      await request(app.getHttpServer()).get('/limite').expect(429);
    } finally {
      await app.close();
    }
  });
});
