import { limparBancosDoTeste } from './banco';

/**
 * Derruba o modelo e qualquer banco por arquivo que tenha sobrado (#842).
 *
 * O `setup-banco.ts` derruba o banco de cada arquivo no `afterAll`, mas um
 * arquivo que estoura antes disso deixaria o banco para trás. Como o modelo
 * também é um banco criado pelo run, ele sai aqui.
 */
export default async function globalTeardown(): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  await limparBancosDoTeste();
}
