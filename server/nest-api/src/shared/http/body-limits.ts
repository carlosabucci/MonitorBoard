import { INestApplication } from '@nestjs/common';
import { NextFunction, Request, Response, json, urlencoded } from 'express';

/**
 * Teto de tamanho do corpo da requisição (#838).
 *
 * O `express.json()` usa 100 kB por padrão, e nenhuma rota desta API declarava
 * limite: o teto existia por acidente da biblioteca, não por decisão. Aqui ele
 * vira explícito, configurável e com resposta no formato de erro da API — um
 * 413 em HTML, que é o que o body-parser devolve sozinho, quebra o app, que
 * espera `{ message }`.
 */
export const LIMITE_CORPO_PADRAO = '1mb';

/**
 * Converte `1mb`, `512kb`, `2.5mb` ou `1048576` em bytes. `null` quando não dá
 * para entender: valor inválido em configuração não pode virar limite zero (o
 * que derrubaria toda requisição) nem `NaN` (o que desliga o limite).
 */
export function limiteEmBytes(valor: string | undefined, padrao = LIMITE_CORPO_PADRAO): number | null {
  const bruto = (valor ?? '').trim().toLowerCase();
  if (bruto === '') return limiteEmBytes(padrao);

  const partes = bruto.match(/^(\d+(?:\.\d+)?)\s*(b|kb|mb|gb)?$/);
  if (!partes) return null;

  const numero = Number(partes[1]);
  const multiplicadores: Record<string, number> = { b: 1, kb: 1024, mb: 1024 ** 2, gb: 1024 ** 3 };
  const multiplicador = multiplicadores[partes[2] ?? 'b'] ?? 1;

  return Number.isFinite(numero) ? Math.round(numero * multiplicador) : null;
}

/** Texto legível do limite, para a mensagem de erro e para o log de subida. */
export function limiteLegivel(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1).replace('.', ',')} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} kB`;
  return `${bytes} B`;
}

/** O erro que o `body-parser` levanta quando o corpo passa do teto. */
export function ehCorpoGrandeDemais(erro: unknown): boolean {
  const e = erro as { type?: string; status?: number } | null;
  return e?.type === 'entity.too.large' || e?.status === 413;
}

/**
 * Middleware de erro do Express para o 413.
 *
 * Precisa ser registrado **depois** dos parsers e **antes** das rotas: o erro
 * nasce dentro do `json()`, então quem o vê é o próximo handler de erro da
 * cadeia, não o filtro do Nest (que só enxerga o que passa pelo roteador).
 */
export function responderCorpoGrandeDemais(limiteBytes: number) {
  return (erro: unknown, req: Request, res: Response, proximo: NextFunction): void => {
    if (!ehCorpoGrandeDemais(erro)) {
      proximo(erro);
      return;
    }

    res.status(413).json({
      statusCode: 413,
      error: 'Payload Too Large',
      message: `Corpo da requisição maior que o limite de ${limiteLegivel(limiteBytes)}.`,
      path: req.url,
      requestId: (req as Request & { requestId?: string }).requestId,
      timestamp: new Date().toISOString(),
    });
  };
}

/**
 * Liga o limite de corpo na aplicação: parsers com o teto do ambiente, mais o
 * middleware que traduz o 413 para o envelope de erro da API.
 *
 * Mora aqui, e não em `main.ts`, porque o teste de integração (#899) precisa
 * montar a **mesma** cadeia que a produção monta. Duplicar a ordem dos
 * middlewares no teste provaria uma cadeia que só existe no teste.
 *
 * Devolve o teto efetivo e se o valor do ambiente foi recusado, para o log de
 * subida poder avisar em vez de esconder.
 */
export function aplicarLimiteDeCorpo(
  app: INestApplication,
  valorDoAmbiente: string | undefined,
): { limite: number; invalido: boolean } {
  const informado = limiteEmBytes(valorDoAmbiente);
  const limite = informado ?? limiteEmBytes(LIMITE_CORPO_PADRAO)!;

  app.use(json({ limit: limite }));
  app.use(urlencoded({ extended: true, limit: limite }));
  app.use(responderCorpoGrandeDemais(limite));

  return { limite, invalido: informado === null };
}
