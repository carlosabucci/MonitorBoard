import { readFileSync } from 'node:fs';
import { join } from 'node:path';

let emCache: string | null = null;

/**
 * Versão que a API anuncia no `/health` e na raiz.
 *
 * `process.env.npm_package_version` só existe quando o processo sobe por `npm run`;
 * em produção o start é `node dist/main`, então a variável não existe e o `/health`
 * anunciava `1.0.0` para sempre, mesmo com outro número no `package.json`. Aqui a
 * ordem é: variável de ambiente (se alguém injetar), a do npm, e por fim o
 * `package.json` lido do diretório de trabalho — que é a raiz do serviço no Render.
 */
export function versaoDaApi(): string {
  if (emCache) return emCache;

  const doAmbiente = process.env.npm_package_version ?? process.env.APP_VERSION;
  if (doAmbiente) {
    emCache = doAmbiente;

    return emCache;
  }

  try {
    const pacote = JSON.parse(readFileSync(join(process.cwd(), 'package.json'), 'utf8')) as {
      version?: string;
    };
    emCache = pacote.version ?? 'desconhecida';
  } catch {
    // Sem package.json legível o health continua respondendo: melhor dizer que não
    // sabe a versão do que derrubar o endpoint que o monitoramento usa.
    emCache = 'desconhecida';
  }

  return emCache;
}
