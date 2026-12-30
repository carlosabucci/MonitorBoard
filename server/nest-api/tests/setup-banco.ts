import { criarBancoDoArquivo, derrubarBanco, urlDoBanco } from './banco';

/**
 * Dá a cada arquivo de teste o próprio banco (#842, terceira parte).
 *
 * Roda antes do `beforeAll` de cada arquivo do `test:db`, então o `AppModule`
 * que o arquivo monta já nasce apontado para um clone do banco semeado. O
 * `afterAll` daqui derruba o banco do arquivo.
 *
 * Duas garantias que valem a pena:
 * - o clone é feito **antes** do app subir, e o `process.env.DATABASE_URL` é
 *   trocado antes de o `PrismaClient` ser construído (ele lê a variável no
 *   construtor);
 * - a derrubada usa `DROP DATABASE ... WITH (FORCE)`, então funciona mesmo que
 *   o Prisma do arquivo ainda tenha conexão aberta — a ordem entre este
 *   `afterAll` e o `afterAll` que fecha o app deixa de importar.
 */

let bancoDesteArquivo: string | null = null;

beforeAll(async () => {
  if (!process.env.DATABASE_URL) return; // o arquivo explica o que falta

  const caminho = expect.getState().testPath ?? `sem-caminho-${process.pid}`;
  bancoDesteArquivo = await criarBancoDoArquivo(caminho);
  process.env.DATABASE_URL = urlDoBanco(bancoDesteArquivo);
}, 120_000);

afterAll(async () => {
  if (!bancoDesteArquivo) return;
  const nome = bancoDesteArquivo;
  bancoDesteArquivo = null;
  try {
    await derrubarBanco(nome);
  } catch (erro) {
    // Um banco que sobrou não pode reprovar um arquivo que passou: o
    // `global-teardown.ts` tenta de novo no fim do run.
    console.warn(`[test:db] não deu para derrubar o banco ${nome}: ${(erro as Error).message}`);
  }
});
