import { guardarBancoBase, limparBancosDoTeste, prepararModelo } from './banco';

/**
 * Prepara o banco modelo uma vez por run do `test:db` (#842, terceira parte).
 *
 * O job do CI já aplicou `migrate deploy` e rodou o seed no banco de
 * `DATABASE_URL`. Este passo clona esse banco para `mb_modelo`, e cada arquivo
 * de teste ganha o seu clone do modelo (veja `setup-banco.ts`). Assim o seed
 * roda uma vez, e não uma vez por arquivo.
 *
 * Sem `DATABASE_URL` não há banco para isolar: o `npm test` (unitário, sem
 * banco) usa outro config e nem chega aqui; se alguém rodar `test:db` sem banco,
 * os próprios arquivos reclamam com a mensagem que explica o que falta.
 */
export default async function globalSetup(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    console.warn('[test:db] DATABASE_URL não definida: os testes contra banco vão falhar ao conectar.');
    return;
  }

  // O nome do banco semeado é guardado antes de qualquer arquivo trocar
  // `DATABASE_URL` pelo clone dele: depois da troca, a URL não diz mais qual era
  // o molde.
  guardarBancoBase();
  await limparBancosDoTeste();
  await prepararModelo();
}
