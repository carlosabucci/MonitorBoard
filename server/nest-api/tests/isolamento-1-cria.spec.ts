import { PrismaClient } from '@prisma/client';
import { NOME_DO_MODELO } from './banco';
import { conectar, MARCA, nomeDoBancoBase, nomeDoBancoEmUso } from './isolamento';

/**
 * Primeiro lado da prova do banco por arquivo (#842, terceira parte).
 *
 * Este arquivo escreve; o `isolamento-2-verifica.spec.ts` confere que não viu
 * nada. Roda em ordem alfabética depois do outro por acaso? Não: os nomes têm
 * `1` e `2` justamente para o arquivo que escreve vir antes do que confere
 * quando o run é sequencial (`--runInBand`, como no CI).
 */

jest.setTimeout(60_000);

describe('banco por arquivo: quem escreve (#842)', () => {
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

  it('roda no próprio banco, e não no banco semeado nem no modelo', () => {
    const banco = nomeDoBancoEmUso();

    expect(banco).toMatch(/^mb_t_/);
    expect(banco).not.toBe(nomeDoBancoBase());
    expect(banco).not.toBe(NOME_DO_MODELO);
  });

  it('começa igual ao modelo: o clone traz o seed inteiro', async () => {
    expect(await doArquivo.user.count()).toBe(await doModelo.user.count());
    expect(await doArquivo.project.count()).toBe(await doModelo.project.count());
    expect(await doArquivo.task.count()).toBe(await doModelo.task.count());
    expect(await doArquivo.announcement.count()).toBe(await doModelo.announcement.count());
  });

  it('escrever aqui não muda o modelo nem o banco semeado', async () => {
    const antesNoModelo = await doModelo.announcement.count();

    await doArquivo.announcement.create({
      data: { id: MARCA, title: 'Marca do teste de isolamento', body: 'criado por isolamento-1' },
    });

    expect(await doArquivo.announcement.count()).toBe(antesNoModelo + 1);
    expect(await doModelo.announcement.count()).toBe(antesNoModelo);
  });
});
