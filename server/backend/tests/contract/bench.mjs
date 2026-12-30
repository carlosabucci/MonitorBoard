#!/usr/bin/env node
/**
 * Latência das duas APIs no mesmo banco, para o critério de p95 da #152.
 *
 * Roda depois do teste de contrato, com as duas APIs no ar e o mesmo seed. Dispara
 * `GET /tasks`, `GET /users` e `GET /auth/me` em cada uma, em sequência, e imprime
 * p50, p95 e p99. `/auth/me` é o caminho de sessão: extractor, banco e serialização,
 * sem agregado nenhum no meio (#502).
 * É informativo: não falha o job, porque o número depende do runner do CI. O que
 * vale é a comparação entre as duas no mesmo minuto e na mesma máquina.
 *
 * Uso:
 *   NEST_URL=http://127.0.0.1:3000/api/v1 \
 *   RUST_URL=http://127.0.0.1:8080/api/v1 \
 *   JWT_SECRET=<o mesmo do Nest> node tests/contract/bench.mjs
 */
import { createHmac } from 'node:crypto';

const NEST = process.env.NEST_URL ?? 'http://127.0.0.1:3000/api/v1';
const RUST = process.env.RUST_URL ?? 'http://127.0.0.1:8080/api/v1';
const SECRET = process.env.JWT_SECRET ?? '';
const ISSUER = process.env.APP_NAME ?? 'Inserth';
const AUDIENCE = 'inserth-client';
const DONO = '11111111-1111-4111-8111-111111111111';
const PAPEIS = { [DONO]: 'owner' };

/** Quantas requisições por rota e por API. */
const REPETICOES = Number(process.env.BENCH_REPETICOES ?? 200);

/** Requisições descartadas antes de medir, para o pool de conexões aquecer. */
const AQUECIMENTO = 20;

const parte = (valor) => Buffer.from(JSON.stringify(valor)).toString('base64url');

function token(sub) {
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = parte({ alg: 'HS256', typ: 'JWT' });
  const corpo = parte({ sub, iss: ISSUER, aud: AUDIENCE, iat: agora, exp: agora + 900 });
  const assinatura = createHmac('sha256', SECRET).update(`${cabecalho}.${corpo}`).digest('base64url');

  return `${cabecalho}.${corpo}.${assinatura}`;
}

/** Um percentil de uma lista já ordenada. */
function percentil(ordenadas, fracao) {
  if (ordenadas.length === 0) return Number.NaN;
  const posicao = Math.min(
    ordenadas.length - 1,
    Math.max(0, Math.ceil(fracao * ordenadas.length) - 1),
  );

  return ordenadas[posicao];
}

async function medir(base, caminho) {
  const autorizacao = token(DONO);
  const amostras = [];

  for (let i = 0; i < AQUECIMENTO; i += 1) {
    await fetch(`${base}${caminho}`, {
      headers: {
        authorization: `Bearer ${autorizacao}`,
        'x-user-id': DONO,
        'x-role': PAPEIS[DONO],
      },
    });
  }

  for (let i = 0; i < REPETICOES; i += 1) {
    const inicio = performance.now();
    const resposta = await fetch(`${base}${caminho}`, {
      headers: {
        authorization: `Bearer ${autorizacao}`,
        'x-user-id': DONO,
        'x-role': PAPEIS[DONO],
      },
    });
    const corpo = await resposta.text();
    const duracao = performance.now() - inicio;

    if (!resposta.ok) {
      throw new Error(`${base}${caminho} respondeu ${resposta.status}: ${corpo.slice(0, 200)}`);
    }

    amostras.push(duracao);
  }

  amostras.sort((esquerda, direita) => esquerda - direita);

  return {
    p50: percentil(amostras, 0.5),
    p95: percentil(amostras, 0.95),
    p99: percentil(amostras, 0.99),
    min: amostras[0],
    max: amostras[amostras.length - 1],
  };
}

const numero = (valor) => `${valor.toFixed(1)} ms`;

async function main() {
  if (SECRET.length < 32) {
    throw new Error('JWT_SECRET ausente ou curto: as duas APIs não autenticam');
  }

  console.log(`\nlatência: ${REPETICOES} requisições por rota, ${AQUECIMENTO} de aquecimento`);
  console.log('rota              API     p50        p95        p99        min        max');

  for (const caminho of ['/tasks?limit=20', '/users?limit=20', '/auth/me']) {
    for (const [nome, base] of [
      ['NestJS', NEST],
      ['Rust', RUST],
    ]) {
      const medida = await medir(base, caminho);

      console.log(
        `${caminho.padEnd(17)} ${nome.padEnd(7)} ${numero(medida.p50).padEnd(10)} ` +
          `${numero(medida.p95).padEnd(10)} ${numero(medida.p99).padEnd(10)} ` +
          `${numero(medida.min).padEnd(10)} ${numero(medida.max)}`,
      );
    }
  }

  console.log(
    '\nO número depende do runner do CI: o que vale é a diferença entre as duas APIs ' +
      'no mesmo minuto e na mesma máquina.',
  );
}

await main();
