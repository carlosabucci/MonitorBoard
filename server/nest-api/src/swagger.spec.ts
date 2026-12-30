import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule, OpenAPIObject } from '@nestjs/swagger';

/**
 * O documento do Swagger não pode voltar a esvaziar (#837).
 *
 * Antes desta issue, `@ApiProperty` não existia em lugar nenhum: o documento
 * abria, listava as rotas e não dizia nada sobre o corpo da resposta. Um teste
 * que só olha "o documento existe" não pega isso — este olha cada operação.
 *
 * A cobertura cresce por módulo: os que já têm DTO estão em `MODULOS_COBERTOS` e
 * reprovam se perderem o schema; os outros ainda não entram, para o teste não
 * nascer vermelho. Cada PR que documenta um módulo acrescenta o nome aqui.
 */
const MODULOS_COBERTOS = ['Tasks', 'Team', 'Notifications', 'Projects', 'Stats', 'Activity', 'Announcements', 'OKR', 'HR', 'Finance', 'Reports', 'Auth', 'Users', 'Messages', 'Invite Codes', 'Roles', 'Audit', 'Health', 'Updates', 'Events', 'Observability', 'Feedback', 'Calendar Events', 'Imports'];

/**
 * O `Auth` entrou junto com as últimas rotas que só tinham `@ApiResponse` com
 * descrição: register, refresh, change-password, forgot, reset, enable/disable
 * de 2FA e as duas revogações de sessão agora dizem o corpo que devolvem.
 */

const METODOS = ['get', 'post', 'put', 'patch', 'delete'] as const;

type Operacao = {
  tags?: string[];
  summary?: string;
  responses?: Record<string, { content?: Record<string, unknown> }>;
};

function operacoes(documento: OpenAPIObject): Array<{ rota: string; metodo: string; op: Operacao }> {
  const saida: Array<{ rota: string; metodo: string; op: Operacao }> = [];
  for (const [rota, item] of Object.entries(documento.paths ?? {})) {
    for (const metodo of METODOS) {
      const op = (item as Record<string, Operacao | undefined>)[metodo];
      if (op) saida.push({ rota, metodo: metodo.toUpperCase(), op });
    }
  }
  return saida;
}

function temSucessoComSchema(op: Operacao): boolean {
  return Object.entries(op.responses ?? {}).some(([codigo, resposta]) => {
    if (!/^2\d\d$/.test(codigo)) return false;
    return Boolean(resposta?.content && Object.keys(resposta.content).length > 0);
  });
}

describe('Swagger (#837)', () => {
  let app: INestApplication;
  let documento: OpenAPIObject;

  beforeAll(async () => {
    // A validação de ambiente roda ao importar o `AppModule`, então as variáveis
    // precisam existir antes do import — e o Prisma é trocado por um dublê para
    // o teste não depender de banco.
    process.env.DATABASE_URL ??= 'postgresql://teste:teste@localhost:5432/teste?schema=public';
    process.env.JWT_SECRET ??= 'x'.repeat(40);
    process.env.JWT_REFRESH_SECRET ??= 'y'.repeat(40);
    process.env.TOTP_ENC_KEY ??= 'z'.repeat(40);
    process.env.COMPANY_INVITE_CODE ??= 'codigo-de-teste-123';
    process.env.UPDATER_SECRET ??= 'segredo-de-teste-123';

    const { AppModule } = await import('./app.module');
    const { PrismaService } = await import('./config/prisma.module');

    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue({ $connect: async () => {}, $disconnect: async () => {} })
      .compile();

    app = modulo.createNestApplication({ logger: false });
    await app.init();

    documento = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().setTitle('MonitorBoard API').setVersion('1.0').build(),
    );
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  it('o documento tem rotas', () => {
    expect(operacoes(documento).length).toBeGreaterThan(20);
  });

  it('toda operação tem resumo e etiqueta', () => {
    const semResumo = operacoes(documento)
      .filter(({ op }) => !op.summary || !op.tags?.length)
      .map(({ metodo, rota }) => `${metodo} ${rota}`);

    expect(semResumo).toEqual([]);
  });

  it('todo módulo coberto declara o formato da resposta', () => {
    const semSchema = operacoes(documento)
      .filter(({ op }) => (op.tags ?? []).some((tag) => MODULOS_COBERTOS.includes(tag)))
      .filter(({ op }) => !temSucessoComSchema(op))
      .map(({ metodo, rota }) => `${metodo} ${rota}`);

    expect(semSchema).toEqual([]);
  });
});
