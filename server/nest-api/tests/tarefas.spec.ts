import { INestApplication, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { PrismaService } from '../src/config/prisma.module';
import { TransformInterceptor } from '../src/shared/interceptors/transform.interceptor';

/**
 * Concluir uma tarefa não pode apagar prioridade nem tag (auditoria A1).
 *
 * O defeito vivia na borda do schema: `UpdateTaskSchema` era
 * `CreateTaskSchema.partial()`, e no Zod 4 o `.partial()` mantém os `.default()`
 * ligados. O app manda só `{ done: true }` no toggle, o schema devolvia
 * `tag: "Geral"`, `tagClass: "tag-default"` e `priority: "medium"`, e o serviço
 * gravava isso no banco.
 *
 * O teste vai pelo HTTP (é o caminho do app) e confere no banco o que ficou
 * gravado: se o schema voltar a inventar campo, a leitura direta mostra.
 */
const EMAIL = process.env.SEED_EMAIL ?? 'rafael@inserth.com';
const SENHA = process.env.SEED_PASSWORD ?? '';

jest.setTimeout(60_000);

describe('PATCH de tarefa contra banco real (auditoria A1)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;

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
    token = (login.body.data as { accessToken: string }).accessToken;
  });

  afterAll(async () => {
    await app?.close();
  });

  const comToken = () => ({ Authorization: `Bearer ${token}` });

  it('concluir pelo toggle mantém tag, tagClass e priority', async () => {
    const criada = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set(comToken())
      .send({ title: 'Conferir o fechamento do mês', tag: 'Financeiro', tagClass: 'tag-fin', priority: 'high' });

    expect(criada.status).toBe(201);
    const id = (criada.body.data as { id: string }).id;

    const concluida = await request(app.getHttpServer())
      .patch(`/api/v1/tasks/${id}`)
      .set(comToken())
      .send({ done: true });

    expect(concluida.status).toBe(200);

    const noBanco = await prisma.task.findUnique({
      where: { id },
      select: { status: true, tag: true, tagClass: true, priority: true },
    });

    expect(noBanco).toMatchObject({
      status: 'done',
      tag: 'Financeiro',
      tagClass: 'tag-fin',
      priority: 'high',
    });
  });

  it('PATCH de outro campo não mexe no que não foi mandado', async () => {
    const criada = await request(app.getHttpServer())
      .post('/api/v1/tasks')
      .set(comToken())
      .send({ title: 'Revisar orçamento', tag: 'Diretoria', priority: 'urgent' });

    const id = (criada.body.data as { id: string }).id;

    await request(app.getHttpServer())
      .patch(`/api/v1/tasks/${id}`)
      .set(comToken())
      .send({ title: 'Revisar o orçamento do trimestre' })
      .expect(200);

    const noBanco = await prisma.task.findUnique({
      where: { id },
      select: { title: true, tag: true, tagClass: true, priority: true },
    });

    expect(noBanco).toMatchObject({
      title: 'Revisar o orçamento do trimestre',
      tag: 'Diretoria',
      tagClass: 'tag-default',
      priority: 'urgent',
    });
  });
});
