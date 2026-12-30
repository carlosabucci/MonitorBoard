import { PrismaClient } from '@prisma/client';
import { NOME_DO_MODELO, nomeDoBancoBase, urlDoBanco } from './banco';

/**
 * A prova de que cada arquivo tem o próprio banco (#842, terceira parte).
 *
 * Dois arquivos, os dois com o mesmo roteiro: este cria um comunicado com uma
 * marca fixa, o `isolamento-2-verifica.spec.ts` confere que a marca **não**
 * existe no banco dele e que as contagens continuam iguais às do modelo.
 *
 * Sem isolamento (banco único para o run), o segundo arquivo veria o comunicado
 * do primeiro e as contagens fora do modelo — que é exatamente o defeito que
 * esta mudança fecha. Os dois arquivos também recusam rodar contra o banco base
 * ou contra o modelo: se `setup-banco.ts` parar de trocar o `DATABASE_URL`, é
 * aqui que aparece, e não num teste que passou por acaso.
 */

export const MARCA = 'teste-isolamento-842';

/** Conexão do arquivo (o clone) e conexão do modelo, para comparar. */
export function conectar(): { doArquivo: PrismaClient; doModelo: PrismaClient } {
  return {
    doArquivo: new PrismaClient({ datasources: { db: { url: process.env.DATABASE_URL } } }),
    doModelo: new PrismaClient({ datasources: { db: { url: urlDoBanco(NOME_DO_MODELO) } } }),
  };
}

export function nomeDoBancoEmUso(): string {
  return new URL(process.env.DATABASE_URL as string).pathname.replace(/^\//, '');
}

export { nomeDoBancoBase };
