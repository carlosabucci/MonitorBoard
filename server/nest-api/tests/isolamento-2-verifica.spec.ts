import { PrismaClient } from '@prisma/client';
import { conectar, MARCA } from './isolamento';

/**
 * Segundo lado da prova do banco por arquivo (#842, terceira parte).
 *
 * O `isolamento-1-cria.spec.ts` grava um comunicado com a marca fixa. Se os dois
 * arquivos dividissem o banco — como era antes desta mudança —, a marca estaria
 * aqui, e as contagens viriam com a linha que o outro arquivo escreveu. Nenhum
 * dos dois deve acontecer: cada arquivo recebe o próprio clone do modelo.
 *
 * Quando este arquivo roda antes do outro (banco paralelo, `--maxWorkers`), o
 * teste da marca passa sem provar nada, e é o outro arquivo que fecha a conta.
 * Em `--runInBand`, que é como o CI roda, a ordem é a da prova completa.
 */

jest.setTimeout(60_000);

describe('banco por arquivo: quem confere (#842)', () => {
  let doArquivo: PrismaClient;
  let doModelo: PrismaClient;

  beforeAll(() => {
    if (!process.env.DATABASE_URL) {
      throw new Error('este teste precisa de DATABASE_URL (veja o job "API contra banco" no CI)');
    }
    ({ doArquivo, doModelo } = conectar());
  });

  afterAll(async () => {
    await doArquivo?.$disconnect();
    await doModelo?.$disconnect();
  });

  it('não vê o comunicado que o outro arquivo escreveu', async () => {
    const marca = await doArquivo.announcement.findUnique({ where: { id: MARCA } });

    expect(marca).toBeNull();
  });

  it('as contagens continuam iguais às do modelo', async () => {
    expect(await doArquivo.announcement.count()).toBe(await doModelo.announcement.count());
    expect(await doArquivo.user.count()).toBe(await doModelo.user.count());
  });
});
