import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PrismaService } from '../src/config/prisma.module';

/**
 * Auth contra Postgres de verdade (#842).
 *
 * Antes deste arquivo, os dois "testes de integração" da API eram casca: o
 * `beforeAll` que monta o `AppModule` estava comentado, então nada aqui tocava
 * em banco e nenhuma consulta SQL do projeto rodava em teste. Migration
 * quebrada, `where` errado e constraint violada só apareciam em produção.
 *
 * Roda com `npm run test:db`, que sobe o banco pelo serviço do CI, aplica as
 * migrations e roda o seed. `npm test` continua rápido e sem banco.
 *
 * O usuário vem do seed (`prisma/seed.ts`), com a senha de `SEED_PASSWORD` —
 * nunca escrita no código.
 */

const EMAIL = process.env.SEED_EMAIL ?? 'rafael@inserth.com';
const SENHA = process.env.SEED_PASSWORD ?? '';

jest.setTimeout(60_000);

describe('Auth contra banco real (#842)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let accessToken: string;

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error('test:db precisa de DATABASE_URL (veja o job "API contra banco" no CI)');
    }
    if (!SENHA) {
      throw new Error('test:db precisa de SEED_PASSWORD: é a senha que o seed grava nos usuários');
    }

    const { AppModule } = await import('../src/app.module');

    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();

    app = modulo.createNestApplication({ logger: false });
    // O mesmo prefixo e a mesma versão do `main.ts`: sem isso a rota do teste
    // não é a rota da produção.
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('o banco de verdade tem o usuário do seed (prova de que a consulta roda)', async () => {
    const usuario = await prisma.user.findUnique({ where: { email: EMAIL } });

    expect(usuario).not.toBeNull();
    expect(usuario?.email).toBe(EMAIL);
    expect(usuario?.passwordHash).toMatch(/^\$2[aby]\$/); // hash bcrypt, não senha em claro
    expect(usuario?.deletedAt).toBeNull();
  });

  it('faz login com a senha do seed e devolve os dois tokens', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: SENHA });

    expect(resposta.status).toBe(200);
    expect(resposta.body.accessToken).toEqual(expect.any(String));
    expect(resposta.body.refreshToken).toEqual(expect.any(String));

    accessToken = resposta.body.accessToken;
  });

  it('grava a sessão no banco: o login passa pelo Postgres, não por um mock', async () => {
    const usuario = await prisma.user.findUnique({ where: { email: EMAIL } });

    const sessoes = await prisma.session.count({ where: { userId: usuario!.id } });
    expect(sessoes).toBeGreaterThan(0);

    const atualizado = await prisma.user.findUnique({ where: { email: EMAIL } });
    expect(atualizado?.lastLoginAt).not.toBeNull();
  });

  it('recusa senha errada com 401', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: 'senha-que-nao-e-a-do-seed' });

    expect(resposta.status).toBe(401);
  });

  it('/auth/me sem token é 401', async () => {
    const resposta = await request(app.getHttpServer()).get('/api/v1/auth/me');
    expect(resposta.status).toBe(401);
  });

  it('/auth/me com o token do login devolve a pessoa do banco', async () => {
    const resposta = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(resposta.status).toBe(200);
    expect(resposta.body.email).toBe(EMAIL);
    expect(resposta.body).not.toHaveProperty('passwordHash');
  });
});
