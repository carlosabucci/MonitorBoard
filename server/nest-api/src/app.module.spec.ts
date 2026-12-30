import { APP_GUARD } from '@nestjs/core';
import { Throttle, ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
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

  it('o AppModule registra o ThrottlerGuard como guard global', async () => {
    // Import dinâmico depois de montar o ambiente: import estático roda antes
    // de o `beforeAll` rodar, e o módulo valida o ambiente ao ser importado.
    const { AppModule } = (await import('./app.module')) as { AppModule: object };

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
  /**
   * O limite por rota tem que valer mais que o global.
   *
   * O `forRoot` nomeava o throttler de `global`, enquanto os controllers usam
   * `@Throttle({ default: ... })`: a chave não casava com nada e o login caía no
   * limite global de 100/min em vez dos 5/15min dele. O mesmo teste, com o
   * throttler nomeado, não vê 429 nenhum — é assim que se sabe que ele pega o
   * defeito.
   */
  async function tentarLimite(nomeDoThrottler?: string) {
    const modulo = await Test.createTestingModule({
      imports: [
        ThrottlerModule.forRoot([
          nomeDoThrottler
            ? { name: nomeDoThrottler, ttl: 60_000, limit: 100 }
            : { ttl: 60_000, limit: 100 },
        ]),
      ],
      controllers: [ControleComLimite],
      providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
    }).compile();

    const app: INestApplication = modulo.createNestApplication();
    await app.init();

    try {
      const codigos: number[] = [];
      for (let i = 0; i < 3; i += 1) {
        const r = await request(app.getHttpServer()).get('/limitado');
        codigos.push(r.status);
      }
      return codigos;
    } finally {
      await app.close();
    }
  }

  it('o limite do @Throttle da rota vale mais que o global', async () => {
    expect(await tentarLimite()).toEqual([200, 200, 429]);
  });

  it('com o throttler nomeado o limite da rota seria ignorado (o defeito)', async () => {
    // Prova que a asserção acima detecta o defeito: aqui o 429 não aparece.
    expect(await tentarLimite('global')).toEqual([200, 200, 200]);
  });
});

import { Controller, Get } from '@nestjs/common';


@Controller('limitado')
class ControleComLimite {
  @Get()
  @Throttle({ default: { ttl: 60_000, limit: 2 } })
  responder() {
    return { ok: true };
  }
}

@Controller('teste')
class ControleDeTeste {
  @Get()
  responder() {
    return { ok: true };
  }
}
