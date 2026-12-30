import { createHash } from 'crypto';
import { readFileSync, writeFileSync } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Client } from 'pg';

/**
 * Um banco por arquivo de teste (#842, terceira parte).
 *
 * Antes disto, todos os arquivos do job "API contra banco" dividiam o mesmo
 * banco semeado. Funcionava enquanto os testes só liam: o `auth.spec.ts` grava
 * sessão e `lastLoginAt`, o `rbac.spec.ts` cria comunicado, e o resultado de um
 * arquivo passava a depender da ordem em que o outro rodou — o tipo de defeito
 * que só aparece quando alguém roda um arquivo sozinho, ou quando a ordem muda.
 *
 * A forma escolhida foi **(b): banco por arquivo, clonado de um modelo semeado**.
 * O job continua aplicando `migrate deploy` + seed **uma vez**, no banco de
 * `DATABASE_URL`; o `global-setup.ts` clona esse banco para `mb_modelo`, e cada
 * arquivo ganha o seu `mb_t_<arquivo>_<hash>` a partir do modelo. No Postgres,
 * `CREATE DATABASE ... TEMPLATE` copia os arquivos no disco: custa milissegundos,
 * não um seed por arquivo. O arquivo termina com o banco dele derrubado.
 *
 * Regras que o arquivo respeita:
 * - o banco de `DATABASE_URL` nunca é escrito pelos testes, só clonado;
 * - nome de banco é sempre `[a-z0-9_]` (o identificador entra em SQL);
 * - `DROP DATABASE ... WITH (FORCE)` (PG 13+) derruba mesmo se o Prisma do
 *   arquivo ainda estiver com conexão aberta.
 */

/** Banco modelo: clone do banco semeado, feito uma vez por run. */
export const NOME_DO_MODELO = 'mb_modelo';

/** Prefixo dos bancos por arquivo. */
const PREFIXO_DO_ARQUIVO = 'mb_t_';

function exigirUrl(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('este teste precisa de DATABASE_URL (veja o job "API contra banco" no CI)');
  return url;
}

/**
 * Variável onde o nome do banco semeado fica guardado.
 *
 * `process.env.DATABASE_URL` deixa de apontar para o banco semeado assim que o
 * `setup-banco.ts` troca a variável pelo clone do arquivo. Quem precisa do nome
 * do molde depois disso — o teste que confere "não estou no banco semeado", por
 * exemplo — lê daqui, e não da URL.
 */
const VARIAVEL_DO_BASE = 'MB_BANCO_BASE';

/** Nome do banco semeado, lido da URL do ambiente (sem consultar o guardado). */
function nomeDoBancoDaUrl(): string {
  const nome = new URL(exigirUrl()).pathname.replace(/^\//, '');
  if (!nome) throw new Error('DATABASE_URL não tem nome de banco no caminho');
  return nome;
}

/**
 * Arquivo onde o nome do banco semeado também é guardado.
 *
 * A variável de ambiente basta quando tudo roda no mesmo processo (`--runInBand`,
 * como o CI roda). O arquivo cobre o caso de o teste rodar em processo de
 * worker, que pode não herdar a variável gravada no `global-setup`.
 */
function arquivoDoBase(): string {
  return path.join(os.tmpdir(), 'monitorboard-banco-base.txt');
}

/**
 * Guarda o nome do banco semeado antes de qualquer troca de `DATABASE_URL`.
 * Chamado pelo `global-setup.ts`, que roda antes dos arquivos de teste.
 */
export function guardarBancoBase(): string {
  const nome = nomeDoBancoDaUrl();
  process.env[VARIAVEL_DO_BASE] = nome;
  try {
    writeFileSync(arquivoDoBase(), nome, 'utf8');
  } catch {
    // Sem o arquivo, a variável de ambiente ainda serve para o run sequencial.
  }
  return nome;
}

/** Nome do banco que veio no ambiente (o semeado, que serve de molde). */
export function nomeDoBancoBase(): string {
  const guardado = process.env[VARIAVEL_DO_BASE];
  if (guardado) return guardado;
  try {
    const doArquivo = readFileSync(arquivoDoBase(), 'utf8').trim();
    if (doArquivo) return doArquivo;
  } catch {
    // Sem arquivo: cai na URL, que só está certa antes da primeira troca.
  }
  return nomeDoBancoDaUrl();
}

/** A mesma conexão, apontada para outro banco. */
export function urlDoBanco(nome: string): string {
  const url = new URL(exigirUrl());
  url.pathname = `/${nome}`;
  return url.toString();
}

/**
 * Conexão de administração. `CREATE DATABASE` e `DROP DATABASE` não rodam
 * dentro de transação nem no banco que estão criando/derrubando, então a
 * conexão vai para o `postgres`, que existe em qualquer instalação.
 */
function urlDeAdministracao(): string {
  const url = new URL(exigirUrl());
  url.pathname = '/postgres';
  return url.toString();
}

async function comAdministracao<T>(fn: (cliente: Client) => Promise<T>): Promise<T> {
  const cliente = new Client({ connectionString: urlDeAdministracao() });
  await cliente.connect();
  try {
    return await fn(cliente);
  } finally {
    await cliente.end();
  }
}

function citado(nome: string): string {
  if (!/^[a-z0-9_]+$/.test(nome)) {
    throw new Error(`nome de banco fora do padrão [a-z0-9_]: ${nome}`);
  }
  return `"${nome}"`;
}

/**
 * Nome estável por arquivo: o nome curto do arquivo (para o log do CI dizer de
 * quem é o banco) mais um hash do caminho completo (para dois arquivos de mesmo
 * nome em pastas diferentes não colidirem). 63 caracteres é o teto do Postgres.
 */
export function nomeDoBancoDoArquivo(caminhoDoArquivo: string): string {
  const curto = path
    .basename(caminhoDoArquivo)
    .replace(/\.spec\.ts$/, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .toLowerCase();
  const hash = createHash('sha1').update(caminhoDoArquivo).digest('hex').slice(0, 6);
  return `${PREFIXO_DO_ARQUIVO}${curto.slice(0, 40)}_${hash}`.slice(0, 63);
}

/** Clona um banco a partir de outro. Exige que a origem não tenha conexão aberta. */
async function clonar(origem: string, destino: string): Promise<void> {
  await comAdministracao(async (cliente) => {
    await cliente.query(`DROP DATABASE IF EXISTS ${citado(destino)} WITH (FORCE)`);
    try {
      await cliente.query(`CREATE DATABASE ${citado(destino)} TEMPLATE ${citado(origem)}`);
    } catch (erro) {
      const motivo = erro instanceof Error ? erro.message : String(erro);
      throw new Error(
        `não deu para clonar o banco "${origem}" em "${destino}": ${motivo}\n` +
          'Se a mensagem falar de conexões ativas, feche quem estiver usando o banco de DATABASE_URL ' +
          '(a API rodando, por exemplo) ou use um banco só para o teste. Se falar de permissão, ' +
          'o papel do banco precisa de CREATEDB.',
      );
    }
  });
}

/** Derruba um banco. `FORCE` fecha as conexões que sobrarem. */
export async function derrubarBanco(nome: string): Promise<void> {
  await comAdministracao(async (cliente) => {
    await cliente.query(`DROP DATABASE IF EXISTS ${citado(nome)} WITH (FORCE)`);
  });
}

/** Cria o modelo: clone do banco semeado do ambiente. Idempotente. */
export async function prepararModelo(): Promise<void> {
  const base = nomeDoBancoBase();
  if (base === NOME_DO_MODELO) {
    throw new Error('DATABASE_URL aponta para o próprio banco modelo; use o banco semeado');
  }
  await clonar(base, NOME_DO_MODELO);
}

/** Derruba o modelo e qualquer banco por arquivo que tenha sobrado de um run quebrado. */
export async function limparBancosDoTeste(): Promise<void> {
  await comAdministracao(async (cliente) => {
    const { rows } = await cliente.query<{ datname: string }>(
      `SELECT datname FROM pg_database WHERE datname = $1 OR datname LIKE $2`,
      [NOME_DO_MODELO, `${PREFIXO_DO_ARQUIVO}%`],
    );
    for (const { datname } of rows) {
      await cliente.query(`DROP DATABASE IF EXISTS ${citado(datname)} WITH (FORCE)`);
    }
  });
}

/** Cria o banco deste arquivo a partir do modelo e devolve o nome. */
export async function criarBancoDoArquivo(caminhoDoArquivo: string): Promise<string> {
  const nome = nomeDoBancoDoArquivo(caminhoDoArquivo);
  await clonar(NOME_DO_MODELO, nome);
  return nome;
}
