import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PrismaService } from '../../config/prisma.module';
import { requestIdMiddleware } from '../middleware/request-id.middleware';
import { aplicarLimiteDeCorpo, limiteLegivel } from './body-limits';

/**
 * #899 — o 413 do limite de corpo, provado com a API de pé.
 *
 * O teste unitário do `body-limits.spec.ts` prova o parser e o middleware
 * isolados: ele chama a função e confere o que ela escreveu. O que ele não
 * prova é o que o #838 existia para garantir — que a cadeia de verdade
 * (parser → middleware de erro → resposta) devolve 413 **no envelope da API**,
 * e não a página HTML que o `body-parser` escreve sozinho.
 *
 * Aqui sobe o `AppModule` inteiro, com o Prisma trocado por um dublê: nenhuma
 * rota chega a consultar o banco, porque o corpo é recusado dentro do parser,
 * antes do roteador. A cadeia HTTP montada é a mesma da produção — sai de
 * `aplicarLimiteDeCorpo`, a mesma função que o `main.ts` chama.
 *
 * O envelope do 413 **não** vem do filtro do Nest: ele nasce no middleware do
 * Express, que é o único ponto da cadeia que enxerga o erro do parser. Por isso
 * o teste não registra filtro nem interceptor: se alguém mover a tradução do
 * 413 para o filtro do Nest, este teste falha — que é exatamente o alarme que
 * se quer.
 */

const AMBIENTE = {
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/monitorboard',
  JWT_SECRET: 'j'.repeat(32),
  JWT_REFRESH_SECRET: 'r'.repeat(32),
  TOTP_ENC_KEY: 't'.repeat(32),
  COMPANY_INVITE_CODE: 'CODIGO-DE-TESTE-899',
  UPDATER_SECRET: 'u'.repeat(16),
};

const TAMANHO_PADRAO = 1024 * 1024;
const ACIMA_DO_PADRAO = Math.round(TAMANHO_PADRAO * 1.2);

/** Dublê do Prisma: o teste não toca em banco, e `$connect` não pode ser chamado. */
const prismaFalso = {
  $connect: jest.fn().mockResolvedValue(undefined),
  $disconnect: jest.fn().mockResolvedValue(undefined),
  onModuleInit: jest.fn().mockResolvedValue(undefined),
  onModuleDestroy: jest.fn().mockResolvedValue(undefined),
};

/** Corpo JSON de um tamanho aproximado, com o campo que interessa bem no fim. */
function corpoDe(tamanhoEmBytes: number): Record<string, string> {
  return {
    email: 'quem@exemplo.com',
    senha: 'x',
    recheio: 'a'.repeat(tamanhoEmBytes),
  };
}

async function subirApi(limiteDoAmbiente: string | undefined): Promise<{
  app: INestApplication;
  limite: number;
}> {
  Object.assign(process.env, AMBIENTE);

  // O `AppModule` valida o ambiente quando é **importado**: o
  // `ConfigModule.forRoot({ validate })` roda na decoração do módulo, não no
  // boot. Import no topo do arquivo roda antes de qualquer `beforeAll`, então o
  // ambiente tem de estar no lugar antes deste import dinâmico.
  const { AppModule } = (await import('../../app.module')) as typeof import('../../app.module');

  const modulo = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(prismaFalso)
    .compile();

  const app = modulo.createNestApplication({ bodyParser: false, logger: false });

  // A mesma ordem do `main.ts`: id da requisição primeiro, depois o limite.
  app.use(requestIdMiddleware);
  const { limite } = aplicarLimiteDeCorpo(app, limiteDoAmbiente);
  app.setGlobalPrefix('api');

  await app.init();
  return { app, limite };
}

describe('limite de corpo com a API de pé (#899)', () => {
  const ambienteOriginal = { ...process.env };
  let app: INestApplication;
  let limite: number;

  beforeAll(async () => {
    Object.assign(process.env, AMBIENTE);
    delete process.env.BODY_LIMIT;

    ({ app, limite } = await subirApi(process.env.BODY_LIMIT));
  });

  afterAll(async () => {
    await app?.close();
    process.env = { ...ambienteOriginal };
  });

  it('recusa com 413 o corpo acima do teto, no envelope de erro da API', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send(corpoDe(ACIMA_DO_PADRAO));

    expect(resposta.status).toBe(413);

    // A resposta é JSON, não a página HTML do body-parser: é o motivo de a
    // configuração existir.
    expect(resposta.headers['content-type']).toContain('application/json');
    expect(resposta.text.trimStart().startsWith('<')).toBe(false);

    expect(resposta.body).toMatchObject({
      statusCode: 413,
      error: 'Payload Too Large',
      path: '/api/v1/auth/login',
    });
    expect(resposta.body.message).toContain(limiteLegivel(limite));
    expect(typeof resposta.body.requestId).toBe('string');
    expect(resposta.body.requestId.length).toBeGreaterThan(0);
    expect(typeof resposta.body.timestamp).toBe('string');
  });

  it('usa o X-Request-ID de quem chamou também na resposta de erro', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .set('X-Request-ID', 'pedido-de-teste-899')
      .send(corpoDe(ACIMA_DO_PADRAO));

    expect(resposta.status).toBe(413);
    expect(resposta.body.requestId).toBe('pedido-de-teste-899');
  });

  it('não recusa corpo pequeno: o teto não virou bloqueio geral', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send({ email: 'quem@exemplo.com', senha: 'curta' });

    expect(resposta.status).not.toBe(413);
    expect(resposta.headers['content-type']).toContain('application/json');
  });
});

describe('limite de corpo vem do ambiente (#899)', () => {
  const ambienteOriginal = { ...process.env };
  let app: INestApplication;
  let limite: number;

  beforeAll(async () => {
    Object.assign(process.env, AMBIENTE);
    ({ app, limite } = await subirApi('2kb'));
  });

  afterAll(async () => {
    await app?.close();
    process.env = { ...ambienteOriginal };
  });

  it('BODY_LIMIT menor que o padrão muda o teto de verdade', async () => {
    expect(limite).toBe(2 * 1024);

    const resposta = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send(corpoDe(8 * 1024));

    expect(resposta.status).toBe(413);
    expect(resposta.body.message).toContain(limiteLegivel(2 * 1024));
  });

  it('corpo abaixo do teto do ambiente passa pelo parser', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send({ email: 'quem@exemplo.com', senha: 'curta' });

    expect(resposta.status).not.toBe(413);
  });
});
