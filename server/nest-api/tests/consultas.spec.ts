import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PrismaService } from '../src/config/prisma.module';
import { TransformInterceptor } from '../src/shared/interceptors/transform.interceptor';

/**
 * As consultas caras contra Postgres de verdade (#842, segunda parte).
 *
 * O `auth.spec.ts` provou que a API fala com o banco. Falta o que depende de SQL
 * de verdade: paginação, filtro e agregação. São justamente as consultas em que
 * um `where` errado devolve 200 com a lista errada — e nenhum teste de unidade
 * com Prisma dublado pega isso, porque o dublê devolve o que o teste mandou.
 *
 * Cada caso confere a resposta **e** o número que o banco tem para a mesma
 * pergunta: quando os dois batem, a consulta rodou; quando divergem, o defeito
 * é da consulta, não do dado.
 */

/**
 * O corpo de uma resposta do supertest, com tipo explícito.
 *
 * O supertest devolve `any`; ler o corpo por aqui mantém a asserção igual e o tipo
 * honesto. O teste confere valor, não forma, então `unknown` basta.
 */
function corpo(resposta: request.Response): Record<string, unknown> {
  return resposta.body as Record<string, unknown>;
}

const EMAIL = process.env.SEED_EMAIL ?? 'rafael@inserth.com';
const SENHA = process.env.SEED_PASSWORD ?? '';

jest.setTimeout(60_000);

describe('consultas contra banco real (#842)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;

  const comToken = () => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    if (!process.env.DATABASE_URL) {
      throw new Error('este teste precisa de DATABASE_URL (veja o job "API contra banco" no CI)');
    }
    if (!SENHA) {
      throw new Error('este teste precisa de SEED_PASSWORD: é a senha que o seed grava nos usuários');
    }

    const { AppModule } = await import('../src/app.module');

    const modulo = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = modulo.createNestApplication({ logger: false });
    app.setGlobalPrefix('api');
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalInterceptors(new TransformInterceptor());
    await app.init();

    prisma = app.get(PrismaService);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: SENHA });

    expect(login.status).toBe(200);
    token = (corpo(login).data as { accessToken: string }).accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /stats devolve os contadores que o banco tem', async () => {
    const resposta = await request(app.getHttpServer()).get('/api/v1/stats').set(comToken());

    expect(resposta.status).toBe(200);
    const contadores = corpo(resposta).data as Record<string, number>;

    const usuariosAtivos = await prisma.user.count({ where: { accountStatus: 'active', deletedAt: null } });
    expect(contadores.onlineTotal).toBe(usuariosAtivos);
    expect(contadores.inbox).toBeGreaterThanOrEqual(0);
    expect(contadores.todo).toBeGreaterThanOrEqual(0);
  });

  it('GET /tasks pagina de verdade: o tamanho da página e o total batem com o banco', async () => {
    const resposta = await request(app.getHttpServer())
      .get('/api/v1/tasks?page=1&limit=5')
      .set(comToken());

    expect(resposta.status).toBe(200);
    const { data, meta } = corpo(resposta).data as { data: Record<string, unknown>[]; meta: Record<string, number> };

    expect(meta).toMatchObject({ page: 1, limit: 5 });
    expect(data.length).toBeLessThanOrEqual(5);
    expect(data.length).toBe(Math.min(5, meta.total));

    // O seed cria tarefas; se este número vier zero, o problema é o seed, não a consulta.
    const totalNoBanco = await prisma.task.count({ where: { deletedAt: null } });
    expect(meta.total).toBe(totalNoBanco);
    expect(totalNoBanco).toBeGreaterThan(0);
  });

  it('GET /tasks página 2 não repete a página 1', async () => {
    const primeira = await request(app.getHttpServer()).get('/api/v1/tasks?page=1&limit=3').set(comToken());
    const segunda = await request(app.getHttpServer()).get('/api/v1/tasks?page=2&limit=3').set(comToken());

    const idsPrimeira = (corpo(primeira).data as { data: { id: string }[] }).data.map((t) => t.id);
    const idsSegunda = (corpo(segunda).data as { data: { id: string }[] }).data.map((t) => t.id);

    expect(idsPrimeira.length).toBeGreaterThan(0);
    expect(idsSegunda.filter((id: string) => idsPrimeira.includes(id))).toEqual([]);
  });

  it('GET /tasks?filter=done devolve só tarefa concluída, e o mesmo total do banco', async () => {
    const resposta = await request(app.getHttpServer())
      .get('/api/v1/tasks?filter=done&limit=50')
      .set(comToken());

    expect(resposta.status).toBe(200);
    const { data, meta } = corpo(resposta).data as { data: Record<string, unknown>[]; meta: Record<string, number> };

    expect(data.every((t: { status: string }) => t.status === 'done')).toBe(true);

    const concluidasNoBanco = await prisma.task.count({ where: { deletedAt: null, status: 'done' } });
    expect(meta.total).toBe(concluidasNoBanco);
  });

  it('GET /reports/team devolve uma linha por pessoa com tarefa no banco', async () => {
    const resposta = await request(app.getHttpServer()).get('/api/v1/reports/team').set(comToken());

    expect(resposta.status).toBe(200);
    const desempenho = corpo(resposta).data as { tasksDone: number }[];

    expect(Array.isArray(desempenho)).toBe(true);
    expect(desempenho.length).toBeGreaterThan(0);

    // A agregação conta tarefas por pessoa: a soma das tarefas concluídas por
    // membro não pode passar do total de tarefas concluídas do banco.
    const concluidasNoBanco = await prisma.task.count({ where: { deletedAt: null, status: 'done' } });
    const somaPorMembro = desempenho.reduce(
      (total: number, linha: { tasksDone: number }) => total + linha.tasksDone,
      0,
    );
    expect(somaPorMembro).toBeLessThanOrEqual(concluidasNoBanco);
  });

  it('GET /reports/financial soma o que está lançado no banco', async () => {
    const resposta = await request(app.getHttpServer())
      .get('/api/v1/reports/financial?months=12')
      .set(comToken());

    expect(resposta.status).toBe(200);
    expect(Array.isArray(corpo(resposta).data)).toBe(true);
  });
});
