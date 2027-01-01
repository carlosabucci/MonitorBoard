#!/usr/bin/env node
/**
 * Teste de contrato: NestJS × Rust, no mesmo Postgres, campo a campo.
 *
 * As duas APIs sobem fora deste script (é o job `Contrato` do CI que sobe as duas) e
 * este arquivo só compara. O banco é o mesmo, então as duas leem as mesmas linhas: o
 * que divergir é resposta, não dado.
 *
 * Uso:
 *   NEST_URL=http://127.0.0.1:3000/api/v1 \
 *   RUST_URL=http://127.0.0.1:8080/api/v1 \
 *   JWT_SECRET=<o mesmo do Nest> node tests/contract/run.mjs
 */
import { createHash, createHmac } from 'node:crypto';

const NEST = process.env.NEST_URL ?? 'http://127.0.0.1:3000/api/v1';
const RUST = process.env.RUST_URL ?? 'http://127.0.0.1:8080/api/v1';
const SECRET = process.env.JWT_SECRET ?? '';
const ISSUER = process.env.APP_NAME ?? 'Inserth';
const AUDIENCE = 'inserth-client';

const failures = [];
let checks = 0;

/** Cargo de cada usuário do seed: o Rust recebe o cargo por cabeçalho, o Nest lê do banco. */
const PAPEIS = {
  '11111111-1111-4111-8111-111111111111': 'owner',
  '22222222-2222-4222-8222-222222222222': 'admin',
  '33333333-3333-4333-8333-333333333333': 'manager',
  '44444444-4444-4444-8444-444444444444': 'employee',
  '55555555-5555-4555-8555-555555555555': 'pending',
};
const DONO = '11111111-1111-4111-8111-111111111111';
const ADMIN = '22222222-2222-4222-8222-222222222222';
const MANAGER = '33333333-3333-4333-8333-333333333333';
const FUNCIONARIA = '44444444-4444-4444-8444-444444444444';
const PENDENTE = '55555555-5555-4555-8555-555555555555';
const PROJETO = '66666666-6666-4666-8666-666666666666';

/** Token que o `JwtStrategy` do Nest aceita: HS256, emissor e audiência do app. */
function token(sub) {
  const agora = Math.floor(Date.now() / 1000);
  const cabecalho = parte({ alg: 'HS256', typ: 'JWT' });
  const corpo = parte({
    sub,
    iss: ISSUER,
    aud: AUDIENCE,
    iat: agora,
    exp: agora + 900,
  });
  const assinatura = createHmac('sha256', SECRET)
    .update(`${cabecalho}.${corpo}`)
    .digest('base64url');

  return `${cabecalho}.${corpo}.${assinatura}`;
}

const parte = (valor) => Buffer.from(JSON.stringify(valor)).toString('base64url');

/** Chama uma das duas APIs. */
async function chamar(base, metodo, caminho, { sub = DONO, corpo, requestId = 'contrato-do-teste' } = {}) {
  const resposta = await fetch(`${base}${caminho}`, {
    method: metodo,
    headers: {
      // O Nest usa o JWT; o Rust usa os cabeçalhos da feature `contract-test`.
      authorization: `Bearer ${token(sub)}`,
      'x-user-id': sub,
      'x-role': PAPEIS[sub] ?? 'employee',
      // Id de requisição fixo: as duas APIs ecoam o mesmo valor no cabeçalho e no corpo
      // de erro, então o corpo comparado não difere só pelo id que cada uma cunhou.
      'x-request-id': requestId,
      ...(corpo === undefined ? {} : { 'content-type': 'application/json' }),
    },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const texto = await resposta.text();

  let json;
  try {
    json = JSON.parse(texto);
  } catch {
    json = texto;
  }

  return { status: resposta.status, json, headers: resposta.headers };
}

/** Envelope sem o `timestamp`, que é o instante de cada processo. */
function semTimestamp(corpo) {
  if (corpo === null || typeof corpo !== 'object') return corpo;

  const { timestamp, ...resto } = corpo;

  return resto;
}

/** Campos que mudam entre duas linhas diferentes, para comparar a forma. */
function semInstaveis(corpo) {
  if (corpo === null || typeof corpo !== 'object') return corpo;
  if (Array.isArray(corpo)) return corpo.map(semInstaveis);

  const copia = {};
  for (const [chave, valor] of Object.entries(corpo)) {
    // `completedAt` é o instante de cada chamada: cada API carimba o seu.
    if (['id', 'createdAt', 'updatedAt', 'completedAt', 'timestamp'].includes(chave)) continue;
    copia[chave] = semInstaveis(valor);
  }

  return copia;
}

/** Objeto com as chaves em ordem: a ordem do jsonb e a do serde nao sao contrato. */
function canonico(valor) {
  if (valor === null || typeof valor !== 'object') return valor;
  if (Array.isArray(valor)) return valor.map(canonico);

  return Object.fromEntries(
    Object.keys(valor)
      .sort()
      .map((chave) => [chave, canonico(valor[chave])]),
  );
}

function iguais(esquerda, direita) {
  return JSON.stringify(esquerda) === JSON.stringify(direita);
}

/** Compara duas respostas e anota a diferença. */
function comparar(nome, esperado, obtido) {
  checks += 1;
  if (iguais(esperado, obtido)) {
    console.log(`  ok   ${nome}`);
    return;
  }

  failures.push({ nome, esperado, obtido });
  console.error(`  FALHA ${nome}`);
  console.error(`    NestJS: ${JSON.stringify(esperado)}`);
  console.error(`    Rust:   ${JSON.stringify(obtido)}`);
}

/** Compara status e corpo, ignorando o `timestamp` do envelope. */
function compararResposta(nome, nest, rust) {
  comparar(`${nome} (status)`, nest.status, rust.status);
  comparar(`${nome} (corpo)`, semTimestamp(nest.json), semTimestamp(rust.json));
}

/** Espera a API responder, para o job não depender de `sleep` cego. */
async function esperar(base, nome, caminho = '/health') {
  const limite = Date.now() + 60_000;

  while (Date.now() < limite) {
    try {
      const resposta = await fetch(`${base}${caminho}`);
      if (resposta.status < 500) {
        console.log(`${nome} respondeu ${resposta.status}`);

        return;
      }
    } catch {
      // ainda subindo
    }
    await new Promise((resolver) => setTimeout(resolver, 500));
  }

  throw new Error(`${nome} não respondeu em 60s`);
}

async function main() {
  if (SECRET.length < 32) {
    throw new Error('JWT_SECRET ausente ou curto: o Nest não sobe sem ele');
  }

  // O Nest responde o health na raiz do prefixo versionado; o Rust, em `/health`.
  await esperar(NEST, 'NestJS', '');
  await esperar(RUST, 'Rust');

  console.log('\nSaúde');

  // O envelope do `TransformInterceptor` embrulha até a raiz e a saúde, então o corpo
  // comparado é o `data`. O `timestamp` de dentro é o instante de cada processo, e o
  // `version` da raiz fica de fora porque o Nest anuncia a do `package.json` e o Rust a
  // do crate (item 24).
  const raizNest = await chamar(NEST, 'GET', '');
  const raizRust = await chamar(RUST, 'GET', '');
  comparar('GET / (status)', raizNest.status, raizRust.status);
  comparar(
    'GET / (corpo, sem a versão)',
    (({ status, app, environment }) => ({ status, app, environment }))(raizNest.json?.data ?? {}),
    (({ status, app, environment }) => ({ status, app, environment }))(raizRust.json?.data ?? {}),
  );

  const vivoNest = await chamar(NEST, 'GET', '/health/live');
  const vivoRust = await chamar(RUST, 'GET', '/health/live');
  comparar('GET /health/live (status)', vivoNest.status, vivoRust.status);
  comparar('GET /health/live (corpo)', vivoNest.json?.data?.status, vivoRust.json?.data?.status);

  // `latencyMs` é o cronômetro de cada processo: compara o estado, não o tempo.
  const prontoNest = await chamar(NEST, 'GET', '/health/ready');
  const prontoRust = await chamar(RUST, 'GET', '/health/ready');
  comparar('GET /health/ready (status)', prontoNest.status, prontoRust.status);
  comparar(
    'GET /health/ready (estado do banco)',
    [prontoNest.json?.data?.status, prontoNest.json?.data?.checks?.database?.status],
    [prontoRust.json?.data?.status, prontoRust.json?.data?.checks?.database?.status],
  );

  console.log('\nAtualizador');

  // O manifesto sai fora do envelope nas duas APIs (`@Res()` no Nest). O teste de contrato
  // aponta `UPDATES_DIR` do Rust para a pasta do Nest, então os dois leem o mesmo arquivo.
  // `canonico`: o manifesto é o arquivo lido, e a ordem das chaves é a do arquivo no Nest e a
  // do `serde_json` no Rust. Ordem de chave não é contrato.
  const manifestoNest = await chamar(NEST, 'GET', '/updates/latest');
  const manifestoRust = await chamar(RUST, 'GET', '/updates/latest');
  comparar('GET /updates/latest (status)', manifestoNest.status, manifestoRust.status);
  comparar(
    'GET /updates/latest (corpo)',
    canonico(semTimestamp(manifestoNest.json)),
    canonico(semTimestamp(manifestoRust.json)),
  );

  const downloadNest = await chamar(NEST, 'GET', '/updates/download/windows');
  const downloadRust = await chamar(RUST, 'GET', '/updates/download/windows');
  comparar('GET /updates/download/windows sem token (status)', downloadNest.status, downloadRust.status);
  comparar(
    'GET /updates/download/windows sem token (corpo)',
    semTimestamp(downloadNest.json),
    semTimestamp(downloadRust.json),
  );

  const arquivoNest = await fetch(`${NEST}/updates/download/windows`, {
    headers: { 'x-update-token': process.env.UPDATER_SECRET ?? '' },
  });
  const arquivoRust = await fetch(`${RUST}/updates/download/windows`, {
    headers: { 'x-update-token': process.env.UPDATER_SECRET ?? '' },
  });
  const bytesNest = Buffer.from(await arquivoNest.arrayBuffer());
  const bytesRust = Buffer.from(await arquivoRust.arrayBuffer());
  comparar('GET /updates/download/windows com token (status)', arquivoNest.status, arquivoRust.status);
  comparar(
    'GET /updates/download/windows com token (cabeçalhos)',
    [arquivoNest.headers.get('content-type'), arquivoNest.headers.get('content-disposition')],
    [arquivoRust.headers.get('content-type'), arquivoRust.headers.get('content-disposition')],
  );
  comparar(
    'GET /updates/download/windows com token (bytes)',
    [bytesNest.length, createHash('sha256').update(bytesNest).digest('hex')],
    [bytesRust.length, createHash('sha256').update(bytesRust).digest('hex')],
  );

  const semBundleNest = await chamar(NEST, 'GET', '/updates/download/darwin');
  const semBundleRust = await chamar(RUST, 'GET', '/updates/download/darwin');
  comparar('GET /updates/download/darwin sem bundle (status)', semBundleNest.status, semBundleRust.status);
  comparar(
    'GET /updates/download/darwin sem bundle (mensagem)',
    semBundleNest.json?.message,
    semBundleRust.json?.message,
  );

  console.log('\nLeitura');
  compararResposta(
    'GET /tasks como owner',
    await chamar(NEST, 'GET', '/tasks?limit=100'),
    await chamar(RUST, 'GET', '/tasks?limit=100'),
  );
  compararResposta(
    'GET /tasks página 2 com filtro',
    await chamar(NEST, 'GET', '/tasks?page=2&limit=5&filter=pending'),
    await chamar(RUST, 'GET', '/tasks?page=2&limit=5&filter=pending'),
  );
  compararResposta(
    'GET /tasks como employee',
    await chamar(NEST, 'GET', '/tasks?limit=100', { sub: FUNCIONARIA }),
    await chamar(RUST, 'GET', '/tasks?limit=100', { sub: FUNCIONARIA }),
  );
  compararResposta(
    'GET /tasks como pending',
    await chamar(NEST, 'GET', '/tasks?limit=100', { sub: PENDENTE }),
    await chamar(RUST, 'GET', '/tasks?limit=100', { sub: PENDENTE }),
  );
  compararResposta(
    'GET /tasks/stats como owner',
    await chamar(NEST, 'GET', '/tasks/stats'),
    await chamar(RUST, 'GET', '/tasks/stats'),
  );
  compararResposta(
    'GET /tasks/stats como employee',
    await chamar(NEST, 'GET', '/tasks/stats', { sub: FUNCIONARIA }),
    await chamar(RUST, 'GET', '/tasks/stats', { sub: FUNCIONARIA }),
  );

  console.log('\nGráfico de tarefas');
  // A série vem do `CURRENT_DATE` do banco, e as duas APIs leem o mesmo banco: o que
  // comparar é a janela, o recorte por cargo e os rótulos do eixo.
  const graficoNoNest = await chamar(NEST, 'GET', '/tasks/chart');
  const graficoNoRust = await chamar(RUST, 'GET', '/tasks/chart');
  comparar('GET /tasks/chart (status)', graficoNoNest.status, graficoNoRust.status);
  comparar(
    'GET /tasks/chart (série de 7 dias)',
    semTimestamp(graficoNoNest.json),
    semTimestamp(graficoNoRust.json),
  );

  const grafico14NoNest = await chamar(NEST, 'GET', '/tasks/chart?days=14');
  const grafico14NoRust = await chamar(RUST, 'GET', '/tasks/chart?days=14');
  comparar(
    'GET /tasks/chart?days=14',
    semTimestamp(grafico14NoNest.json),
    semTimestamp(grafico14NoRust.json),
  );

  const graficoCortadoNoNest = await chamar(NEST, 'GET', '/tasks/chart?days=99');
  const graficoCortadoNoRust = await chamar(RUST, 'GET', '/tasks/chart?days=99');
  comparar(
    'GET /tasks/chart?days=99 (teto de 30)',
    semTimestamp(graficoCortadoNoNest.json),
    semTimestamp(graficoCortadoNoRust.json),
  );

  const graficoDaFuncionariaNoNest = await chamar(NEST, 'GET', '/tasks/chart', {
    sub: FUNCIONARIA,
  });
  const graficoDaFuncionariaNoRust = await chamar(RUST, 'GET', '/tasks/chart', {
    sub: FUNCIONARIA,
  });
  comparar(
    'GET /tasks/chart como employee (recorte)',
    semTimestamp(graficoDaFuncionariaNoNest.json),
    semTimestamp(graficoDaFuncionariaNoRust.json),
  );

  const graficoInvalidoNoNest = await chamar(NEST, 'GET', '/tasks/chart?days=abc');
  const graficoInvalidoNoRust = await chamar(RUST, 'GET', '/tasks/chart?days=abc');
  comparar(
    'GET /tasks/chart?days=abc (status)',
    graficoInvalidoNoNest.status,
    graficoInvalidoNoRust.status,
  );

  const graficoZeroNoNest = await chamar(NEST, 'GET', '/tasks/chart?days=0');
  const graficoZeroNoRust = await chamar(RUST, 'GET', '/tasks/chart?days=0');
  comparar(
    'GET /tasks/chart?days=0 (status)',
    graficoZeroNoNest.status,
    graficoZeroNoRust.status,
  );

  console.log('\nEscrita');
  const corpo = {
    title: 'Tarefa do contrato <com html>',
    description: 'Descrição & detalhe',
    tag: 'Contrato',
    tagClass: 'tag-blue',
    priority: 'high',
    assigneeId: FUNCIONARIA,
    projectId: PROJETO,
    dueDate: '2026-02-03T12:00:00.000Z',
  };
  const criadaNoNest = await chamar(NEST, 'POST', '/tasks', { corpo });
  const criadaNoRust = await chamar(RUST, 'POST', '/tasks', { corpo });

  comparar('POST /tasks (status)', criadaNoNest.status, criadaNoRust.status);
  comparar(
    'POST /tasks (forma da resposta)',
    semInstaveis(semTimestamp(criadaNoNest.json)),
    semInstaveis(semTimestamp(criadaNoRust.json)),
  );

  // Cada API lê a linha que a outra criou: é aqui que o mapper aparece.
  const idDoNest = criadaNoNest.json?.data?.id;
  const idDoRust = criadaNoRust.json?.data?.id;
  if (!idDoNest || !idDoRust) {
    throw new Error(
      `POST não devolveu id: nest=${criadaNoNest.status} rust=${criadaNoRust.status} ` +
        `nest=${JSON.stringify(criadaNoNest.json)} rust=${JSON.stringify(criadaNoRust.json)}`,
    );
  }
  for (const [nome, id] of [
    ['linha criada pelo NestJS', idDoNest],
    ['linha criada pelo Rust', idDoRust],
  ]) {
    const noNest = await chamar(NEST, 'GET', '/tasks?limit=100');
    const noRust = await chamar(RUST, 'GET', '/tasks?limit=100');
    const doNest = (noNest.json?.data?.data ?? []).find((tarefa) => tarefa.id === id);
    const doRust = (noRust.json?.data?.data ?? []).find((tarefa) => tarefa.id === id);

    comparar(`${nome}: as duas APIs leem igual`, doNest, doRust);
  }

  console.log('\nAtualização');
  const edicao = { title: 'Tarefa editada', done: true };
  const editadaNoNest = await chamar(NEST, 'PATCH', `/tasks/${idDoNest}`, { corpo: edicao });
  const editadaNoRust = await chamar(RUST, 'PATCH', `/tasks/${idDoNest}`, { corpo: edicao });

  comparar('PATCH /tasks/:id (status)', editadaNoNest.status, editadaNoRust.status);
  comparar(
    'PATCH /tasks/:id (forma da resposta)',
    semInstaveis(semTimestamp(editadaNoNest.json)),
    semInstaveis(semTimestamp(editadaNoRust.json)),
  );

  const depois = await chamar(NEST, 'GET', '/tasks?limit=100');
  const depoisRust = await chamar(RUST, 'GET', '/tasks?limit=100');
  const linhaNest = (depois.json?.data?.data ?? []).find((tarefa) => tarefa.id === idDoNest);
  const linhaRust = (depoisRust.json?.data?.data ?? []).find((tarefa) => tarefa.id === idDoNest);
  comparar('linha editada: as duas APIs leem igual', linhaNest, linhaRust);

  console.log('\nTítulo com espaço nas pontas (#1151)');
  // O Nest valida com `z.string().trim().min(1)`: espaço nas pontas sai antes do limite
  // de tamanho. Sem o `trim` no Rust, "   " virava tarefa de título em branco e
  // "  Tarefa  " era gravado com os espaços.
  const soEspacoNoNest = await chamar(NEST, 'POST', '/tasks', { corpo: { title: '   ' } });
  const soEspacoNoRust = await chamar(RUST, 'POST', '/tasks', { corpo: { title: '   ' } });
  comparar(
    'POST /tasks com título só de espaço (status)',
    soEspacoNoNest.status,
    soEspacoNoRust.status,
  );

  const comEspacoNoNest = await chamar(NEST, 'POST', '/tasks', {
    corpo: { title: '  Tarefa com espaço  ' },
  });
  const comEspacoNoRust = await chamar(RUST, 'POST', '/tasks', {
    corpo: { title: '  Tarefa com espaço  ' },
  });
  comparar(
    'POST /tasks com espaço nas pontas (status)',
    comEspacoNoNest.status,
    comEspacoNoRust.status,
  );
  comparar(
    'POST /tasks com espaço nas pontas (título gravado)',
    comEspacoNoNest.json?.data?.title,
    comEspacoNoRust.json?.data?.title,
  );

  const edicaoSoEspacoNoNest = await chamar(NEST, 'PATCH', `/tasks/${idDoNest}`, {
    corpo: { title: '   ' },
  });
  const edicaoSoEspacoNoRust = await chamar(RUST, 'PATCH', `/tasks/${idDoNest}`, {
    corpo: { title: '   ' },
  });
  comparar(
    'PATCH /tasks/:id com título só de espaço (status)',
    edicaoSoEspacoNoNest.status,
    edicaoSoEspacoNoRust.status,
  );

  console.log('\nAutorização');
  const alheiaNoNest = await chamar(NEST, 'PATCH', '/tasks/00000000-0000-4000-8000-000000000001', {
    sub: FUNCIONARIA,
    corpo: { title: 'nao pode' },
  });
  const alheiaNoRust = await chamar(RUST, 'PATCH', '/tasks/00000000-0000-4000-8000-000000000001', {
    sub: FUNCIONARIA,
    corpo: { title: 'nao pode' },
  });
  comparar('PATCH de tarefa alheia (status)', alheiaNoNest.status, alheiaNoRust.status);
  comparar(
    'PATCH de tarefa alheia (corpo do erro)',
    alheiaNoNest.json,
    alheiaNoRust.json,
  );
  const ausenteNoNest = await chamar(NEST, 'PATCH', '/tasks/00000000-0000-4000-8000-000000009999', {
    corpo: { title: 'x' },
  });
  const ausenteNoRust = await chamar(RUST, 'PATCH', '/tasks/00000000-0000-4000-8000-000000009999', {
    corpo: { title: 'x' },
  });
  comparar('PATCH de id que não existe (status)', ausenteNoNest.status, ausenteNoRust.status);
  comparar(
    'PATCH de id que não existe (corpo do erro)',
    ausenteNoNest.json,
    ausenteNoRust.json,
  );

  console.log('\nRemoção');
  const removidaNoNest = await chamar(NEST, 'DELETE', `/tasks/${idDoNest}`);
  const removidaNoRust = await chamar(RUST, 'DELETE', `/tasks/${idDoNest}`);

  comparar('DELETE /tasks/:id (status)', removidaNoNest.status, removidaNoRust.status);
  comparar(
    'DELETE /tasks/:id (corpo)',
    semTimestamp(removidaNoNest.json),
    semTimestamp(removidaNoRust.json),
  );
  compararResposta(
    'GET /tasks depois da remoção',
    await chamar(NEST, 'GET', '/tasks?limit=100'),
    await chamar(RUST, 'GET', '/tasks?limit=100'),
  );



  console.log('\nPessoas');
  compararResposta(
    'GET /users como owner',
    await chamar(NEST, 'GET', '/users?page=1&limit=100', { sub: DONO }),
    await chamar(RUST, 'GET', '/users?page=1&limit=100', { sub: DONO }),
  );
  compararResposta(
    'GET /users com busca',
    await chamar(NEST, 'GET', '/users?search=funcionaria', { sub: DONO }),
    await chamar(RUST, 'GET', '/users?search=funcionaria', { sub: DONO }),
  );
  compararResposta(
    'GET /users/:id',
    await chamar(NEST, 'GET', `/users/${FUNCIONARIA}`, { sub: DONO }),
    await chamar(RUST, 'GET', `/users/${FUNCIONARIA}`, { sub: DONO }),
  );
  compararResposta(
    'GET /users/:id que nao existe',
    await chamar(NEST, 'GET', '/users/00000000-0000-4000-8000-0000000000ff', { sub: DONO }),
    await chamar(RUST, 'GET', '/users/00000000-0000-4000-8000-0000000000ff', { sub: DONO }),
  );

  const filaNest = await chamar(NEST, 'GET', '/users/pending', { sub: FUNCIONARIA });
  const filaRust = await chamar(RUST, 'GET', '/users/pending', { sub: FUNCIONARIA });
  comparar('GET /users/pending sem permissao (status)', filaNest.status, filaRust.status);
  comparar('GET /users/pending sem permissao (corpo)', filaNest.json, filaRust.json);

  compararResposta(
    'PATCH de cargo do proprio ator',
    await chamar(NEST, 'PATCH', `/users/${ADMIN}/role`, {
      sub: ADMIN,
      corpo: { roleName: 'manager' },
    }),
    await chamar(RUST, 'PATCH', `/users/${ADMIN}/role`, {
      sub: ADMIN,
      corpo: { roleName: 'manager' },
    }),
  );

  // Preferencias: cada API grava na propria linha do mesmo banco, entao o valor e o
  // mesmo objeto nas duas depois da escrita.
  const preferencias = { theme: 'dark', density: 'compact' };
  const prefNest = await chamar(NEST, 'PATCH', '/users/me/preferences', {
    sub: FUNCIONARIA,
    corpo: preferencias,
  });
  const prefRust = await chamar(RUST, 'PATCH', '/users/me/preferences', {
    sub: FUNCIONARIA,
    corpo: preferencias,
  });
  comparar('PATCH /users/me/preferences (status)', prefNest.status, prefRust.status);
  comparar(
    'PATCH /users/me/preferences (corpo)',
    canonico(prefNest.json?.data?.preferences),
    canonico(prefRust.json?.data?.preferences),
  );

  const lidoNest = await chamar(NEST, 'GET', '/users/me/preferences', { sub: FUNCIONARIA });
  const lidoRust = await chamar(RUST, 'GET', '/users/me/preferences', { sub: FUNCIONARIA });
  comparar('GET /users/me/preferences depois da escrita (status)', lidoNest.status, lidoRust.status);
  comparar(
    'GET /users/me/preferences depois da escrita (corpo)',
    canonico(lidoNest.json?.data?.preferences),
    canonico(lidoRust.json?.data?.preferences),
  );

  // PATCH parcial: as duas APIs fazem merge raso, então a chave que não veio no corpo
  // continua gravada. O valor anterior é { theme: dark, density: compact }.
  const parcialNest = await chamar(NEST, 'PATCH', '/users/me/preferences', {
    sub: FUNCIONARIA,
    corpo: { theme: 'light' },
  });
  const parcialRust = await chamar(RUST, 'PATCH', '/users/me/preferences', {
    sub: FUNCIONARIA,
    corpo: { theme: 'light' },
  });
  comparar(
    'PATCH parcial /users/me/preferences (status)',
    parcialNest.status,
    parcialRust.status,
  );
  comparar(
    'PATCH parcial /users/me/preferences (corpo)',
    canonico(parcialNest.json?.data?.preferences),
    canonico(parcialRust.json?.data?.preferences),
  );
  comparar(
    'PATCH parcial preserva a chave ausente (Nest)',
    canonico(parcialNest.json?.data?.preferences),
    canonico({ theme: 'light', density: 'compact' }),
  );
  comparar(
    'PATCH parcial preserva a chave ausente (Rust)',
    canonico(parcialRust.json?.data?.preferences),
    canonico({ theme: 'light', density: 'compact' }),
  );

  // Teto de 16 KB: as duas APIs medem o mesmo valor, no banco, com `octet_length` do jsonb
  // depois do merge. O caso logo abaixo e o logo acima do teto é o que prova que as duas
  // recusam exatamente o mesmo corpo.
  const TETO_PREFERENCIAS = 16 * 1024;
  const textoJsonb = (valor) => {
    if (valor === null || typeof valor !== 'object') return JSON.stringify(valor) ?? 'null';
    if (Array.isArray(valor)) return `[${valor.map(textoJsonb).join(', ')}]`;

    const chaves = Object.keys(valor).sort();

    return `{${chaves.map((chave) => `${JSON.stringify(chave)}: ${textoJsonb(valor[chave])}`).join(', ')}}`;
  };

  const antesDoTeto = await chamar(NEST, 'GET', '/users/me/preferences', { sub: ADMIN });
  const baseDoTeto = textoJsonb(antesDoTeto.json?.data?.preferences ?? {});
  // `"blob": "…"` ocupa 10 bytes além do valor; se já houver chave, o merge põe `, ` antes.
  const extraDoBlob = (baseDoTeto === '{}' ? 0 : 2) + 10;
  const cabendoNoTeto = {
    blob: 'a'.repeat(TETO_PREFERENCIAS - 1 - baseDoTeto.length - extraDoBlob),
  };

  const cabeNest = await chamar(NEST, 'PATCH', '/users/me/preferences', {
    sub: ADMIN,
    corpo: cabendoNoTeto,
  });
  const cabeRust = await chamar(RUST, 'PATCH', '/users/me/preferences', {
    sub: ADMIN,
    corpo: cabendoNoTeto,
  });
  comparar('PATCH de preferências no teto (status)', cabeNest.status, cabeRust.status);
  comparar('PATCH de preferências no teto aceita (200)', cabeNest.status, 200);

  const passandoDoTeto = { blob: `${cabendoNoTeto.blob}aa` };
  const passaNest = await chamar(NEST, 'PATCH', '/users/me/preferences', {
    sub: ADMIN,
    corpo: passandoDoTeto,
  });
  const passaRust = await chamar(RUST, 'PATCH', '/users/me/preferences', {
    sub: ADMIN,
    corpo: passandoDoTeto,
  });
  comparar('PATCH de preferências acima do teto (status)', passaNest.status, passaRust.status);
  comparar('PATCH de preferências acima do teto recusa (400)', passaNest.status, 400);
  comparar(
    'PATCH de preferências acima do teto (mensagem)',
    passaNest.json?.message,
    passaRust.json?.message,
  );


  // `status` não é campo do create: o zod do Nest é estrito e o Rust recusa chave fora
  // do schema (`CREATE_KEYS`). Quem cria já em `review` usa o PATCH.
  const comStatusNest = await chamar(NEST, 'POST', '/tasks', {
    sub: DONO,
    corpo: { title: 'Tarefa com status no create', status: 'review' },
  });
  const comStatusRust = await chamar(RUST, 'POST', '/tasks', {
    sub: DONO,
    corpo: { title: 'Tarefa com status no create', status: 'review' },
  });
  comparar(
    'POST /tasks com status no create (400 nas duas)',
    [comStatusNest.status, comStatusRust.status],
    [400, 400],
  );

  console.log('\nProjetos');
  const projetosNest = await chamar(NEST, 'GET', '/projects', { sub: DONO });
  const projetosRust = await chamar(RUST, 'GET', '/projects', { sub: DONO });
  compararResposta('GET /projects', projetosNest, projetosRust);

  // A situação do cartão é derivada (estado, prazo, progresso e tarefas), não coluna.
  // Sem checar o valor, dois `undefined` passariam como "iguais".
  const SITUACOES = ['todo', 'in_progress', 'in_review', 'late', 'paused', 'done', 'cancelled'];
  const situacoes = (resposta) => (resposta.json?.data ?? []).map((projeto) => projeto.situation);
  comparar(
    'GET /projects (a situação é um valor da lista, nas duas)',
    [...situacoes(projetosNest), ...situacoes(projetosRust)].every((situacao) => SITUACOES.includes(situacao)),
    true,
  );
  comparar('GET /projects (mesma situação nas duas)', situacoes(projetosNest), situacoes(projetosRust));
  comparar(
    'GET /projects (tarefas por estado batem com o taskCount)',
    [...(projetosNest.json?.data ?? []), ...(projetosRust.json?.data ?? [])].every(
      (projeto) =>
        projeto.tasks?.total === projeto.taskCount &&
        Number.isInteger(projeto.tasks?.done) &&
        Number.isInteger(projeto.tasks?.review),
    ),
    true,
  );
  compararResposta(
    'GET /projects/:id',
    await chamar(NEST, 'GET', `/projects/${PROJETO}`, { sub: DONO }),
    await chamar(RUST, 'GET', `/projects/${PROJETO}`, { sub: DONO }),
  );
  compararResposta(
    'GET /projects/:id que nao existe',
    await chamar(NEST, 'GET', '/projects/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
    await chamar(RUST, 'GET', '/projects/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
  );

  const projetoNest = await chamar(NEST, 'POST', '/projects', {
    sub: DONO,
    corpo: { name: 'Projeto do contrato', color: 'var(--purple)', memberIds: [FUNCIONARIA] },
  });
  const projetoRust = await chamar(RUST, 'POST', '/projects', {
    sub: DONO,
    corpo: { name: 'Projeto do contrato', color: 'var(--purple)', memberIds: [FUNCIONARIA] },
  });
  comparar('POST /projects (status)', projetoNest.status, projetoRust.status);
  comparar(
    'POST /projects (campos)',
    Object.keys(projetoNest.json?.data ?? {}).sort(),
    Object.keys(projetoRust.json?.data ?? {}).sort(),
  );
  comparar(
    'POST /projects (membros: criador como owner)',
    projetoNest.json?.data?.members?.map((m) => m.role),
    projetoRust.json?.data?.members?.map((m) => m.role),
  );

  // Um projeto com tarefa em revisão tem que sair como `in_review` nas duas APIs:
  // é a situação que a tela pinta e o resumo conta.
  const revisaoNest = await chamar(NEST, 'POST', '/projects', {
    sub: DONO,
    corpo: { name: 'Projeto em revisão (Nest)' },
  });
  const revisaoRust = await chamar(RUST, 'POST', '/projects', {
    sub: DONO,
    corpo: { name: 'Projeto em revisão (Rust)' },
  });
  const idRevisaoNest = revisaoNest.json?.data?.id;
  const idRevisaoRust = revisaoRust.json?.data?.id;
  // A tarefa nasce `todo` e vai para `review` no PATCH: o `POST /tasks` do Nest é
  // estrito e não aceita `status` (o do Rust aceita — divergência registrada à parte).
  for (const [api, id] of [
    [NEST, idRevisaoNest],
    [RUST, idRevisaoRust],
  ]) {
    const criada = await chamar(api, 'POST', '/tasks', {
      sub: DONO,
      corpo: { title: 'Tarefa em revisão', projectId: id },
    });
    await chamar(api, 'PATCH', `/tasks/${criada.json?.data?.id}`, {
      sub: DONO,
      corpo: { status: 'review' },
    });
  }
  const comRevisaoNest = await chamar(NEST, 'GET', '/projects', { sub: DONO });
  const comRevisaoRust = await chamar(RUST, 'GET', '/projects', { sub: DONO });
  const doProjeto = (resposta, id) =>
    (resposta.json?.data ?? []).find((projeto) => projeto.id === id);
  comparar(
    'GET /projects (projeto com tarefa em revisão é in_review)',
    [doProjeto(comRevisaoNest, idRevisaoNest)?.situation, doProjeto(comRevisaoRust, idRevisaoRust)?.situation],
    ['in_review', 'in_review'],
  );
  comparar(
    'GET /projects (contagem de tarefas em revisão)',
    [doProjeto(comRevisaoNest, idRevisaoNest)?.tasks?.review, doProjeto(comRevisaoRust, idRevisaoRust)?.tasks?.review],
    [1, 1],
  );

  const idProjetoNest = projetoNest.json?.data?.id;
  const idProjetoRust = projetoRust.json?.data?.id;

  const edicaoNest = await chamar(NEST, 'PATCH', `/projects/${idProjetoNest}`, {
    sub: DONO,
    corpo: { progress: 70, status: 'completed', statusLabel: 'Concluído' },
  });
  const edicaoRust = await chamar(RUST, 'PATCH', `/projects/${idProjetoRust}`, {
    sub: DONO,
    corpo: { progress: 70, status: 'completed', statusLabel: 'Concluído' },
  });
  comparar('PATCH /projects/:id (status)', edicaoNest.status, edicaoRust.status);
  comparar(
    'PATCH /projects/:id (campos que mudaram)',
    { progress: edicaoNest.json?.data?.progress, status: edicaoNest.json?.data?.status },
    { progress: edicaoRust.json?.data?.progress, status: edicaoRust.json?.data?.status },
  );

  // #460: remover o projeto desvincula a tarefa e não apaga nenhuma. Cada API remove o
  // próprio projeto, porque o removido não volta em GET /projects.
  const paraRemoverNest = await chamar(NEST, 'POST', '/projects', {
    sub: DONO,
    corpo: { name: 'Projeto removido com tarefa (Nest)' },
  });
  const paraRemoverRust = await chamar(RUST, 'POST', '/projects', {
    sub: DONO,
    corpo: { name: 'Projeto removido com tarefa (Rust)' },
  });
  const idRemoverNest = paraRemoverNest.json?.data?.id;
  const idRemoverRust = paraRemoverRust.json?.data?.id;

  const tarefaDoProjetoNest = await chamar(NEST, 'POST', '/tasks', {
    sub: DONO,
    corpo: { title: 'Tarefa do projeto removido (Nest)', projectId: idRemoverNest },
  });
  const tarefaDoProjetoRust = await chamar(RUST, 'POST', '/tasks', {
    sub: DONO,
    corpo: { title: 'Tarefa do projeto removido (Rust)', projectId: idRemoverRust },
  });
  comparar(
    'POST /tasks com projectId (status)',
    tarefaDoProjetoNest.status,
    tarefaDoProjetoRust.status,
  );
  const idTarefaNest = tarefaDoProjetoNest.json?.data?.id;
  const idTarefaRust = tarefaDoProjetoRust.json?.data?.id;

  // A tarefa do outro projeto existe na hora da remoção: é ela que pega um WHERE errado
  // no desvínculo (sem `projectId = $1`, ou com `!=`).
  const queFicaNest = await chamar(NEST, 'POST', '/projects', {
    sub: DONO,
    corpo: { name: 'Projeto que fica (Nest)' },
  });
  const queFicaRust = await chamar(RUST, 'POST', '/projects', {
    sub: DONO,
    corpo: { name: 'Projeto que fica (Rust)' },
  });
  const idFicaNest = queFicaNest.json?.data?.id;
  const idFicaRust = queFicaRust.json?.data?.id;

  const tarefaQueFicaNest = await chamar(NEST, 'POST', '/tasks', {
    sub: DONO,
    corpo: { title: 'Tarefa do projeto que fica (Nest)', projectId: idFicaNest },
  });
  const tarefaQueFicaRust = await chamar(RUST, 'POST', '/tasks', {
    sub: DONO,
    corpo: { title: 'Tarefa do projeto que fica (Rust)', projectId: idFicaRust },
  });
  const idTarefaQueFicaNest = tarefaQueFicaNest.json?.data?.id;
  const idTarefaQueFicaRust = tarefaQueFicaRust.json?.data?.id;

  compararResposta(
    'DELETE /projects/:id com tarefa dentro',
    await chamar(NEST, 'DELETE', `/projects/${idRemoverNest}`, { sub: DONO }),
    await chamar(RUST, 'DELETE', `/projects/${idRemoverRust}`, { sub: DONO }),
  );

  const tarefaDepoisNest = await chamar(NEST, 'PATCH', `/tasks/${idTarefaNest}`, {
    sub: DONO,
    corpo: { title: 'Tarefa do projeto removido (Nest), depois' },
  });
  const tarefaDepoisRust = await chamar(RUST, 'PATCH', `/tasks/${idTarefaRust}`, {
    sub: DONO,
    corpo: { title: 'Tarefa do projeto removido (Rust), depois' },
  });
  comparar(
    'tarefa do projeto removido continua existindo (status)',
    tarefaDepoisNest.status,
    tarefaDepoisRust.status,
  );
  comparar(
    'tarefa do projeto removido fica sem projeto (Nest)',
    tarefaDepoisNest.json?.data?.projectId ?? null,
    null,
  );
  comparar(
    'tarefa do projeto removido fica sem projeto (Rust)',
    tarefaDepoisRust.json?.data?.projectId ?? null,
    null,
  );

  const tarefaIntactaNest = await chamar(NEST, 'PATCH', `/tasks/${idTarefaQueFicaNest}`, {
    sub: DONO,
    corpo: { title: 'Tarefa do projeto que fica (Nest), depois' },
  });
  const tarefaIntactaRust = await chamar(RUST, 'PATCH', `/tasks/${idTarefaQueFicaRust}`, {
    sub: DONO,
    corpo: { title: 'Tarefa do projeto que fica (Rust), depois' },
  });
  comparar(
    'tarefa de outro projeto continua vinculada (Nest)',
    tarefaIntactaNest.json?.data?.projectId ?? null,
    idFicaNest ?? null,
  );
  comparar(
    'tarefa de outro projeto continua vinculada (Rust)',
    tarefaIntactaRust.json?.data?.projectId ?? null,
    idFicaRust ?? null,
  );

  const semPermissaoProjetoNest = await chamar(NEST, 'POST', '/projects', {
    sub: FUNCIONARIA,
    corpo: { name: 'nao pode' },
  });
  const semPermissaoProjetoRust = await chamar(RUST, 'POST', '/projects', {
    sub: FUNCIONARIA,
    corpo: { name: 'nao pode' },
  });
  comparar(
    'POST /projects sem permissao (status)',
    semPermissaoProjetoNest.status,
    semPermissaoProjetoRust.status,
  );
  comparar(
    'POST /projects sem permissao (corpo)',
    semPermissaoProjetoNest.json,
    semPermissaoProjetoRust.json,
  );

  // Remocao: cada API remove o projeto que criou.
  const removidoNest = await chamar(NEST, 'DELETE', `/projects/${idProjetoNest}`, { sub: DONO });
  const removidoRust = await chamar(RUST, 'DELETE', `/projects/${idProjetoRust}`, { sub: DONO });
  comparar('DELETE /projects/:id (status)', removidoNest.status, removidoRust.status);
  comparar(
    'DELETE /projects/:id (corpo)',
    semTimestamp(removidoNest.json),
    semTimestamp(removidoRust.json),
  );


  console.log('\nRelatórios');
  // A equipe do relatório completo também é comparada por id: a ordem do `findMany`
  // do Prisma não é contrato, e o `team` vem embutido nesta resposta.
  const comEquipeOrdenada = (resposta) => {
    const dados = resposta.json?.data;

    if (!dados || !Array.isArray(dados.team)) return semTimestamp(resposta.json);

    return semTimestamp({
      ...resposta.json,
      data: {
        ...dados,
        team: [...dados.team].sort((a, b) => a.id.localeCompare(b.id)),
      },
    });
  };

  const relatorioNest = await chamar(NEST, 'GET', '/reports', { sub: DONO });
  const relatorioRust = await chamar(RUST, 'GET', '/reports', { sub: DONO });
  comparar('GET /reports (status)', relatorioNest.status, relatorioRust.status);
  comparar(
    'GET /reports (corpo)',
    comEquipeOrdenada(relatorioNest),
    comEquipeOrdenada(relatorioRust),
  );
  compararResposta(
    'GET /reports/overview',
    await chamar(NEST, 'GET', '/reports/overview?period=fev', { sub: DONO }),
    await chamar(RUST, 'GET', '/reports/overview?period=fev', { sub: DONO }),
  );
  compararResposta(
    'GET /reports/financial',
    await chamar(NEST, 'GET', '/reports/financial', { sub: DONO }),
    await chamar(RUST, 'GET', '/reports/financial', { sub: DONO }),
  );
  compararResposta(
    'GET /reports/expenses',
    await chamar(NEST, 'GET', '/reports/expenses', { sub: DONO }),
    await chamar(RUST, 'GET', '/reports/expenses', { sub: DONO }),
  );
  compararResposta(
    'GET /reports/activity',
    await chamar(NEST, 'GET', '/reports/activity', { sub: DONO }),
    await chamar(RUST, 'GET', '/reports/activity', { sub: DONO }),
  );
  compararResposta(
    'GET /reports/nps',
    await chamar(NEST, 'GET', '/reports/nps', { sub: DONO }),
    await chamar(RUST, 'GET', '/reports/nps', { sub: DONO }),
  );
  compararResposta(
    'GET /reports/operations',
    await chamar(NEST, 'GET', '/reports/operations', { sub: DONO }),
    await chamar(RUST, 'GET', '/reports/operations', { sub: DONO }),
  );

  // A equipe é comparada por id: a ordem do `findMany` do Prisma não é contrato.
  const equipeNest = await chamar(NEST, 'GET', '/reports/team', { sub: DONO });
  const equipeRust = await chamar(RUST, 'GET', '/reports/team', { sub: DONO });
  comparar('GET /reports/team (status)', equipeNest.status, equipeRust.status);
  comparar(
    'GET /reports/team (linhas por id)',
    [...(equipeNest.json?.data ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
    [...(equipeRust.json?.data ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
  );

  const relatorioProibidoNest = await chamar(NEST, 'GET', '/reports', { sub: FUNCIONARIA });
  const relatorioProibidoRust = await chamar(RUST, 'GET', '/reports', { sub: FUNCIONARIA });
  comparar(
    'GET /reports como employee (status)',
    relatorioProibidoNest.status,
    relatorioProibidoRust.status,
  );
  comparar(
    'GET /reports como employee (corpo)',
    relatorioProibidoNest.json,
    relatorioProibidoRust.json,
  );

  console.log('\nOKR');
  compararResposta(
    'GET /okr',
    await chamar(NEST, 'GET', '/okr', { sub: DONO }),
    await chamar(RUST, 'GET', '/okr', { sub: DONO }),
  );
  compararResposta(
    'GET /okr/:id',
    await chamar(NEST, 'GET', '/okr/77777777-7777-4777-8777-777777777701', { sub: DONO }),
    await chamar(RUST, 'GET', '/okr/77777777-7777-4777-8777-777777777701', { sub: DONO }),
  );
  // O Nest devolve `data: null` quando não acha, e não 404.
  compararResposta(
    'GET /okr/:id que nao existe',
    await chamar(NEST, 'GET', '/okr/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
    await chamar(RUST, 'GET', '/okr/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
  );

  // Divergência 15 do `docs/contract-divergences.md`: id que não existe é 404 nos dois.
  compararResposta(
    'DELETE /okr/:id que nao existe',
    await chamar(NEST, 'DELETE', '/okr/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
    await chamar(RUST, 'DELETE', '/okr/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
  );

  const okrNest = await chamar(NEST, 'POST', '/okr', {
    sub: DONO,
    corpo: { title: 'OKR do contrato', quarter: 'Q4', year: 2026, progress: 20 },
  });
  const okrRust = await chamar(RUST, 'POST', '/okr', {
    sub: DONO,
    corpo: { title: 'OKR do contrato', quarter: 'Q4', year: 2026, progress: 20 },
  });
  comparar('POST /okr (status)', okrNest.status, okrRust.status);
  comparar(
    'POST /okr (campos)',
    Object.keys(okrNest.json?.data ?? {}).sort(),
    Object.keys(okrRust.json?.data ?? {}).sort(),
  );
  comparar(
    'POST /okr (progresso e trimestre)',
    { progress: okrNest.json?.data?.progress, quarter: okrNest.json?.data?.quarter },
    { progress: okrRust.json?.data?.progress, quarter: okrRust.json?.data?.quarter },
  );

  const idOkrNest = okrNest.json?.data?.id;
  const idOkrRust = okrRust.json?.data?.id;

  const edicaoOkrNest = await chamar(NEST, 'PATCH', `/okr/${idOkrNest}`, {
    sub: DONO,
    corpo: { progress: 80, colorClass: 'okr-green' },
  });
  const edicaoOkrRust = await chamar(RUST, 'PATCH', `/okr/${idOkrRust}`, {
    sub: DONO,
    corpo: { progress: 80, colorClass: 'okr-green' },
  });
  comparar('PATCH /okr/:id (status)', edicaoOkrNest.status, edicaoOkrRust.status);
  comparar(
    'PATCH /okr/:id (campos que mudaram)',
    {
      progress: edicaoOkrNest.json?.data?.progress,
      colorClass: edicaoOkrNest.json?.data?.colorClass,
    },
    {
      progress: edicaoOkrRust.json?.data?.progress,
      colorClass: edicaoOkrRust.json?.data?.colorClass,
    },
  );

  const semPermissaoOkrNest = await chamar(NEST, 'POST', '/okr', {
    sub: FUNCIONARIA,
    corpo: { title: 'nao pode' },
  });
  const semPermissaoOkrRust = await chamar(RUST, 'POST', '/okr', {
    sub: FUNCIONARIA,
    corpo: { title: 'nao pode' },
  });
  comparar(
    'POST /okr sem permissao (status)',
    semPermissaoOkrNest.status,
    semPermissaoOkrRust.status,
  );
  comparar(
    'POST /okr sem permissao (corpo)',
    semPermissaoOkrNest.json,
    semPermissaoOkrRust.json,
  );

  compararResposta(
    'PATCH /okr/:id que nao existe',
    await chamar(NEST, 'PATCH', '/okr/00000000-0000-4000-8000-0000000000aa', {
      sub: DONO,
      corpo: { progress: 10 },
    }),
    await chamar(RUST, 'PATCH', '/okr/00000000-0000-4000-8000-0000000000aa', {
      sub: DONO,
      corpo: { progress: 10 },
    }),
  );

  // Cada API remove o OKR que ela mesma criou.
  const removeOkrNest = await chamar(NEST, 'DELETE', `/okr/${idOkrNest}`, { sub: DONO });
  const removeOkrRust = await chamar(RUST, 'DELETE', `/okr/${idOkrRust}`, { sub: DONO });
  comparar('DELETE /okr/:id (status)', removeOkrNest.status, removeOkrRust.status);
  comparar(
    'DELETE /okr/:id (corpo)',
    semTimestamp(removeOkrNest.json),
    semTimestamp(removeOkrRust.json),
  );

  console.log('\nComunicados');
  const comunicadoNest = await chamar(NEST, 'POST', '/announcements', {
    sub: DONO,
    corpo: { title: 'Comunicado do contrato', body: 'Corpo do comunicado.', pinned: true },
  });
  const comunicadoRust = await chamar(RUST, 'POST', '/announcements', {
    sub: DONO,
    corpo: { title: 'Comunicado do contrato', body: 'Corpo do comunicado.', pinned: true },
  });
  comparar('POST /announcements (status)', comunicadoNest.status, comunicadoRust.status);
  comparar(
    'POST /announcements (campos)',
    Object.keys(comunicadoNest.json?.data ?? {}).sort(),
    Object.keys(comunicadoRust.json?.data ?? {}).sort(),
  );
  comparar(
    'POST /announcements (etiqueta e fixacao)',
    { tag: comunicadoNest.json?.data?.tag, pinned: comunicadoNest.json?.data?.pinned },
    { tag: comunicadoRust.json?.data?.tag, pinned: comunicadoRust.json?.data?.pinned },
  );

  const idComunicadoNest = comunicadoNest.json?.data?.id;
  const idComunicadoRust = comunicadoRust.json?.data?.id;

  // Cada API le a linha que ela mesma criou: os ids e as datas sao dela.
  comparar(
    'GET /announcements/:id (campos)',
    semInstaveis(
      await chamar(NEST, 'GET', `/announcements/${idComunicadoNest}`, { sub: FUNCIONARIA }),
    ),
    semInstaveis(
      await chamar(RUST, 'GET', `/announcements/${idComunicadoRust}`, { sub: FUNCIONARIA }),
    ),
  );
  compararResposta(
    'GET /announcements/:id que nao existe',
    await chamar(NEST, 'GET', '/announcements/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
    await chamar(RUST, 'GET', '/announcements/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
  );

  const listaComunicadosNest = await chamar(NEST, 'GET', '/announcements', { sub: DONO });
  const listaComunicadosRust = await chamar(RUST, 'GET', '/announcements', { sub: DONO });
  comparar('GET /announcements (status)', listaComunicadosNest.status, listaComunicadosRust.status);
  comparar(
    'GET /announcements (titulos, na ordem)',
    (listaComunicadosNest.json?.data ?? []).map((linha) => linha.title),
    (listaComunicadosRust.json?.data ?? []).map((linha) => linha.title),
  );

  const semPermissaoComunicadoNest = await chamar(NEST, 'POST', '/announcements', {
    sub: FUNCIONARIA,
    corpo: { title: 'nao pode', body: 'x' },
  });
  const semPermissaoComunicadoRust = await chamar(RUST, 'POST', '/announcements', {
    sub: FUNCIONARIA,
    corpo: { title: 'nao pode', body: 'x' },
  });
  comparar(
    'POST /announcements sem permissao (status)',
    semPermissaoComunicadoNest.status,
    semPermissaoComunicadoRust.status,
  );
  comparar(
    'POST /announcements sem permissao (corpo)',
    semPermissaoComunicadoNest.json,
    semPermissaoComunicadoRust.json,
  );

  const edicaoComunicadoNest = await chamar(NEST, 'PATCH', `/announcements/${idComunicadoNest}`, {
    sub: DONO,
    corpo: { pinned: false, tag: 'Feriado' },
  });
  const edicaoComunicadoRust = await chamar(RUST, 'PATCH', `/announcements/${idComunicadoRust}`, {
    sub: DONO,
    corpo: { pinned: false, tag: 'Feriado' },
  });
  comparar(
    'PATCH /announcements/:id (status)',
    edicaoComunicadoNest.status,
    edicaoComunicadoRust.status,
  );
  comparar(
    'PATCH /announcements/:id (campos que mudaram)',
    { tag: edicaoComunicadoNest.json?.data?.tag, pinned: edicaoComunicadoNest.json?.data?.pinned },
    { tag: edicaoComunicadoRust.json?.data?.tag, pinned: edicaoComunicadoRust.json?.data?.pinned },
  );

  compararResposta(
    'PATCH /announcements/:id que nao existe',
    await chamar(NEST, 'PATCH', '/announcements/00000000-0000-4000-8000-0000000000aa', {
      sub: DONO,
      corpo: { pinned: true },
    }),
    await chamar(RUST, 'PATCH', '/announcements/00000000-0000-4000-8000-0000000000aa', {
      sub: DONO,
      corpo: { pinned: true },
    }),
  );

  // Divergencia 20 do `docs/contract-divergences.md`: id que nao existe e 404 nos dois.
  compararResposta(
    'DELETE /announcements/:id que nao existe',
    await chamar(NEST, 'DELETE', '/announcements/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
    await chamar(RUST, 'DELETE', '/announcements/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
  );

  const removeComunicadoNest = await chamar(NEST, 'DELETE', `/announcements/${idComunicadoNest}`, {
    sub: DONO,
  });
  const removeComunicadoRust = await chamar(RUST, 'DELETE', `/announcements/${idComunicadoRust}`, {
    sub: DONO,
  });
  comparar(
    'DELETE /announcements/:id (status)',
    removeComunicadoNest.status,
    removeComunicadoRust.status,
  );
  comparar(
    'DELETE /announcements/:id (corpo)',
    semTimestamp(removeComunicadoNest.json),
    semTimestamp(removeComunicadoRust.json),
  );

  console.log('\nCargos');
  // A lista é `@Public()` no Nest e pública no Rust: o mesmo corpo, sem id nem data.
  compararResposta(
    'GET /roles',
    await chamar(NEST, 'GET', '/roles', { sub: DONO }),
    await chamar(RUST, 'GET', '/roles', { sub: DONO }),
  );
  compararResposta(
    'GET /roles/:roleName/permissions',
    await chamar(NEST, 'GET', '/roles/senior_dev/permissions', { sub: DONO }),
    await chamar(RUST, 'GET', '/roles/senior_dev/permissions', { sub: DONO }),
  );
  compararResposta(
    'GET /roles/:roleName/permissions de um cargo que nao existe',
    await chamar(NEST, 'GET', '/roles/nao-existe/permissions', { sub: DONO }),
    await chamar(RUST, 'GET', '/roles/nao-existe/permissions', { sub: DONO }),
  );
  compararResposta(
    'GET /roles/:roleName/check/:permission que passa',
    await chamar(NEST, 'GET', '/roles/admin/check/manage:roles', { sub: DONO }),
    await chamar(RUST, 'GET', '/roles/admin/check/manage:roles', { sub: DONO }),
  );
  compararResposta(
    'GET /roles/:roleName/check/:permission que nao passa',
    await chamar(NEST, 'GET', '/roles/employee/check/manage:users', { sub: DONO }),
    await chamar(RUST, 'GET', '/roles/employee/check/manage:users', { sub: DONO }),
  );

  console.log('\nAtividade');
  // As duas APIs leem o mesmo banco, e o bloco dos comunicados ja escreveu atividade:
  // o que se compara e a ordem e a forma, porque `time` depende do relogio de cada uma.
  const atividadeNest = await chamar(NEST, 'GET', '/activity', { sub: DONO });
  const atividadeRust = await chamar(RUST, 'GET', '/activity', { sub: DONO });
  comparar('GET /activity (status)', atividadeNest.status, atividadeRust.status);
  comparar(
    'GET /activity (textos, na ordem)',
    (atividadeNest.json?.data ?? []).map((linha) => linha.text),
    (atividadeRust.json?.data ?? []).map((linha) => linha.text),
  );
  comparar(
    'GET /activity (forma da primeira linha)',
    semInstaveis((atividadeNest.json?.data ?? [])[0] ?? null),
    semInstaveis((atividadeRust.json?.data ?? [])[0] ?? null),
  );

  const duasNest = await chamar(NEST, 'GET', '/activity?limit=2', { sub: DONO });
  const duasRust = await chamar(RUST, 'GET', '/activity?limit=2', { sub: DONO });
  comparar('GET /activity?limit=2 (status)', duasNest.status, duasRust.status);
  comparar(
    'GET /activity?limit=2 (quantas linhas)',
    (duasNest.json?.data ?? []).length,
    (duasRust.json?.data ?? []).length,
  );

  // Divergencia 22: os dois respondem 400 com a mesma mensagem.
  compararResposta(
    'GET /activity?limit=abc',
    await chamar(NEST, 'GET', '/activity?limit=abc', { sub: DONO }),
    await chamar(RUST, 'GET', '/activity?limit=abc', { sub: DONO }),
  );

  console.log('\nMensagens');
  // Cada API envia uma mensagem para a mesma pessoa: as duas linhas caem no mesmo banco,
  // entao a caixa de entrada das duas tem as duas. Compara-se a forma e a ordem dos
  // assuntos, nao os ids nem os instantes.
  const diretaNest = await chamar(NEST, 'POST', '/messages', {
    sub: DONO,
    corpo: { recipientId: FUNCIONARIA, subject: 'Contrato', body: 'Mensagem do contrato.' },
  });
  const diretaRust = await chamar(RUST, 'POST', '/messages', {
    sub: DONO,
    corpo: { recipientId: FUNCIONARIA, subject: 'Contrato', body: 'Mensagem do contrato.' },
  });
  comparar('POST /messages (status)', diretaNest.status, diretaRust.status);
  comparar(
    'POST /messages (campos)',
    Object.keys(diretaNest.json?.data ?? {}).sort(),
    Object.keys(diretaRust.json?.data ?? {}).sort(),
  );
  comparar(
    'POST /messages (assunto e remetente)',
    { subject: diretaNest.json?.data?.subject, senderId: diretaNest.json?.data?.senderId },
    { subject: diretaRust.json?.data?.subject, senderId: diretaRust.json?.data?.senderId },
  );

  const idDiretaNest = diretaNest.json?.data?.id;
  const idDiretaRust = diretaRust.json?.data?.id;

  const caixaNest = await chamar(NEST, 'GET', '/messages/inbox', { sub: FUNCIONARIA });
  const caixaRust = await chamar(RUST, 'GET', '/messages/inbox', { sub: FUNCIONARIA });
  comparar('GET /messages/inbox (status)', caixaNest.status, caixaRust.status);
  comparar(
    'GET /messages/inbox (assuntos, na ordem)',
    (caixaNest.json?.data ?? []).map((linha) => linha.subject).sort(),
    (caixaRust.json?.data ?? []).map((linha) => linha.subject).sort(),
  );
  comparar(
    'GET /messages/inbox (campos da linha)',
    Object.keys((caixaNest.json?.data ?? [])[0] ?? {}).sort(),
    Object.keys((caixaRust.json?.data ?? [])[0] ?? {}).sort(),
  );

  const naoLidasNest = await chamar(NEST, 'GET', '/messages/unread-count', { sub: FUNCIONARIA });
  const naoLidasRust = await chamar(RUST, 'GET', '/messages/unread-count', { sub: FUNCIONARIA });
  compararResposta('GET /messages/unread-count', naoLidasNest, naoLidasRust);

  // Cada API le a propria linha: o id e o instante sao dela.
  comparar(
    'GET /messages/:id (campos)',
    semInstaveis(await chamar(NEST, 'GET', `/messages/${idDiretaNest}`, { sub: FUNCIONARIA })),
    semInstaveis(await chamar(RUST, 'GET', `/messages/${idDiretaRust}`, { sub: FUNCIONARIA })),
  );
  compararResposta(
    'GET /messages/:id que nao existe',
    await chamar(NEST, 'GET', '/messages/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
    await chamar(RUST, 'GET', '/messages/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
  );
  compararResposta(
    'GET /messages/:id de quem nao participa',
    await chamar(NEST, 'GET', `/messages/${idDiretaNest}`, { sub: MANAGER }),
    await chamar(RUST, 'GET', `/messages/${idDiretaRust}`, { sub: MANAGER }),
  );

  const semCorpoNest = await chamar(NEST, 'POST', '/messages', {
    sub: DONO,
    corpo: { recipientId: FUNCIONARIA },
  });
  const semCorpoRust = await chamar(RUST, 'POST', '/messages', {
    sub: DONO,
    corpo: { recipientId: FUNCIONARIA },
  });
  comparar('POST /messages sem corpo (status)', semCorpoNest.status, semCorpoRust.status);

  const semDestinoNest = await chamar(NEST, 'POST', '/messages', {
    sub: DONO,
    corpo: { recipientId: '00000000-0000-4000-8000-0000000000aa', body: 'x' },
  });
  const semDestinoRust = await chamar(RUST, 'POST', '/messages', {
    sub: DONO,
    corpo: { recipientId: '00000000-0000-4000-8000-0000000000aa', body: 'x' },
  });
  compararResposta('POST /messages com destinatario inexistente', semDestinoNest, semDestinoRust);

  const avisoNest = await chamar(NEST, 'POST', '/messages/broadcast', {
    sub: DONO,
    corpo: { subject: 'Contrato', body: 'Aviso do contrato.' },
  });
  const avisoRust = await chamar(RUST, 'POST', '/messages/broadcast', {
    sub: DONO,
    corpo: { subject: 'Contrato', body: 'Aviso do contrato.' },
  });
  comparar('POST /messages/broadcast (status)', avisoNest.status, avisoRust.status);
  comparar(
    'POST /messages/broadcast (marca e destinatario)',
    { isBroadcast: avisoNest.json?.data?.isBroadcast, recipientId: avisoNest.json?.data?.recipientId },
    { isBroadcast: avisoRust.json?.data?.isBroadcast, recipientId: avisoRust.json?.data?.recipientId },
  );

  const semPermissaoAvisoNest = await chamar(NEST, 'POST', '/messages/broadcast', {
    sub: FUNCIONARIA,
    corpo: { subject: 'nao pode', body: 'x' },
  });
  const semPermissaoAvisoRust = await chamar(RUST, 'POST', '/messages/broadcast', {
    sub: FUNCIONARIA,
    corpo: { subject: 'nao pode', body: 'x' },
  });
  comparar(
    'POST /messages/broadcast sem permissao (status)',
    semPermissaoAvisoNest.status,
    semPermissaoAvisoRust.status,
  );

  const lidaNest = await chamar(NEST, 'PATCH', `/messages/${idDiretaNest}/read`, {
    sub: FUNCIONARIA,
    corpo: {},
  });
  const lidaRust = await chamar(RUST, 'PATCH', `/messages/${idDiretaRust}/read`, {
    sub: FUNCIONARIA,
    corpo: {},
  });
  comparar('PATCH /messages/:id/read (status)', lidaNest.status, lidaRust.status);
  comparar(
    'PATCH /messages/:id/read (marca a leitura nos dois)',
    typeof lidaNest.json?.data?.readAt === 'string',
    typeof lidaRust.json?.data?.readAt === 'string',
  );

  const estrelaNest = await chamar(NEST, 'PATCH', `/messages/${idDiretaNest}/star`, {
    sub: FUNCIONARIA,
    corpo: {},
  });
  const estrelaRust = await chamar(RUST, 'PATCH', `/messages/${idDiretaRust}/star`, {
    sub: FUNCIONARIA,
    corpo: {},
  });
  comparar('PATCH /messages/:id/star (status)', estrelaNest.status, estrelaRust.status);
  comparar(
    'PATCH /messages/:id/star (liga a estrela nos dois)',
    typeof estrelaNest.json?.data?.starredAt === 'string',
    typeof estrelaRust.json?.data?.starredAt === 'string',
  );

  const removidaNest = await chamar(NEST, 'DELETE', `/messages/${idDiretaNest}`, { sub: FUNCIONARIA });
  const removidaRust = await chamar(RUST, 'DELETE', `/messages/${idDiretaRust}`, { sub: FUNCIONARIA });
  comparar('DELETE /messages/:id (status)', removidaNest.status, removidaRust.status);
  comparar(
    'DELETE /messages/:id (corpo)',
    semTimestamp(removidaNest.json),
    semTimestamp(removidaRust.json),
  );

  console.log('\nFinanças');
  compararResposta(
    'GET /finances/overview',
    await chamar(NEST, 'GET', '/finances/overview', { sub: DONO }),
    await chamar(RUST, 'GET', '/finances/overview', { sub: DONO }),
  );
  compararResposta(
    'GET /finances/health',
    await chamar(NEST, 'GET', '/finances/health', { sub: DONO }),
    await chamar(RUST, 'GET', '/finances/health', { sub: DONO }),
  );
  compararResposta(
    'GET /finances/trend',
    await chamar(NEST, 'GET', '/finances/trend', { sub: DONO }),
    await chamar(RUST, 'GET', '/finances/trend', { sub: DONO }),
  );
  compararResposta(
    'GET /finances/trend?months=2',
    await chamar(NEST, 'GET', '/finances/trend?months=2', { sub: DONO }),
    await chamar(RUST, 'GET', '/finances/trend?months=2', { sub: DONO }),
  );
  compararResposta(
    'GET /finances/breakdown',
    await chamar(NEST, 'GET', '/finances/breakdown', { sub: DONO }),
    await chamar(RUST, 'GET', '/finances/breakdown', { sub: DONO }),
  );
  compararResposta(
    'GET /finances/categories',
    await chamar(NEST, 'GET', '/finances/categories', { sub: DONO }),
    await chamar(RUST, 'GET', '/finances/categories', { sub: DONO }),
  );
  compararResposta(
    'GET /finances/transactions',
    await chamar(NEST, 'GET', '/finances/transactions?limit=100', { sub: DONO }),
    await chamar(RUST, 'GET', '/finances/transactions?limit=100', { sub: DONO }),
  );
  compararResposta(
    'GET /finances/transactions com filtro',
    await chamar(NEST, 'GET', '/finances/transactions?type=expense&limit=5', { sub: DONO }),
    await chamar(RUST, 'GET', '/finances/transactions?type=expense&limit=5', { sub: DONO }),
  );

  // A folha é comparada por id: a ordem do `findMany` do Prisma não é contrato.
  const folhaNest = await chamar(NEST, 'GET', '/finances/payroll', { sub: DONO });
  const folhaRust = await chamar(RUST, 'GET', '/finances/payroll', { sub: DONO });
  comparar('GET /finances/payroll (status)', folhaNest.status, folhaRust.status);
  comparar(
    'GET /finances/payroll (membros por id)',
    [...(folhaNest.json?.data?.members ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
    [...(folhaRust.json?.data?.members ?? [])].sort((a, b) => a.id.localeCompare(b.id)),
  );
  comparar(
    'GET /finances/payroll (resumo)',
    folhaNest.json?.data?.summary,
    folhaRust.json?.data?.summary,
  );

  const folhaProibidaNest = await chamar(NEST, 'GET', '/finances/payroll', { sub: FUNCIONARIA });
  const folhaProibidaRust = await chamar(RUST, 'GET', '/finances/payroll', { sub: FUNCIONARIA });
  comparar(
    'GET /finances/payroll como employee (status)',
    folhaProibidaNest.status,
    folhaProibidaRust.status,
  );
  comparar(
    'GET /finances/payroll como employee (corpo)',
    folhaProibidaNest.json,
    folhaProibidaRust.json,
  );

  const semRelatorioNest = await chamar(NEST, 'GET', '/finances/overview', { sub: FUNCIONARIA });
  const semRelatorioRust = await chamar(RUST, 'GET', '/finances/overview', { sub: FUNCIONARIA });
  comparar(
    'GET /finances/overview como employee (status)',
    semRelatorioNest.status,
    semRelatorioRust.status,
  );
  comparar(
    'GET /finances/overview como employee (corpo)',
    semRelatorioNest.json,
    semRelatorioRust.json,
  );

  const novaLancamentoNest = await chamar(NEST, 'POST', '/finances/transactions', {
    sub: DONO,
    corpo: { description: 'Lançamento do contrato', amount: 1500.5, type: 'revenue' },
  });
  const novaLancamentoRust = await chamar(RUST, 'POST', '/finances/transactions', {
    sub: DONO,
    corpo: { description: 'Lançamento do contrato', amount: 1500.5, type: 'revenue' },
  });
  comparar(
    'POST /finances/transactions (status)',
    novaLancamentoNest.status,
    novaLancamentoRust.status,
  );
  comparar(
    'POST /finances/transactions (campos)',
    Object.keys(novaLancamentoNest.json?.data ?? {}).sort(),
    Object.keys(novaLancamentoRust.json?.data ?? {}).sort(),
  );
  comparar(
    'POST /finances/transactions (valor e rótulo)',
    { amount: novaLancamentoNest.json?.data?.amount, val: novaLancamentoNest.json?.data?.val },
    { amount: novaLancamentoRust.json?.data?.amount, val: novaLancamentoRust.json?.data?.val },
  );

  const idLancamentoNest = novaLancamentoNest.json?.data?.id;
  const idLancamentoRust = novaLancamentoRust.json?.data?.id;

  const edicaoLancamentoNest = await chamar(
    NEST,
    'PATCH',
    `/finances/transactions/${idLancamentoNest}`,
    { sub: DONO, corpo: { amount: 2000, category: 'Serviços' } },
  );
  const edicaoLancamentoRust = await chamar(
    RUST,
    'PATCH',
    `/finances/transactions/${idLancamentoRust}`,
    { sub: DONO, corpo: { amount: 2000, category: 'Serviços' } },
  );
  comparar(
    'PATCH /finances/transactions/:id (status)',
    edicaoLancamentoNest.status,
    edicaoLancamentoRust.status,
  );
  comparar(
    'PATCH /finances/transactions/:id (campos que mudaram)',
    {
      amount: edicaoLancamentoNest.json?.data?.amount,
      category: edicaoLancamentoNest.json?.data?.category,
      val: edicaoLancamentoNest.json?.data?.val,
    },
    {
      amount: edicaoLancamentoRust.json?.data?.amount,
      category: edicaoLancamentoRust.json?.data?.category,
      val: edicaoLancamentoRust.json?.data?.val,
    },
  );

  compararResposta(
    'DELETE /finances/transactions/:id que nao existe',
    await chamar(NEST, 'DELETE', '/finances/transactions/00000000-0000-4000-8000-0000000000aa', {
      sub: DONO,
    }),
    await chamar(RUST, 'DELETE', '/finances/transactions/00000000-0000-4000-8000-0000000000aa', {
      sub: DONO,
    }),
  );

  // Cada API remove o lançamento que ela mesma criou.
  const removeLancamentoNest = await chamar(
    NEST,
    'DELETE',
    `/finances/transactions/${idLancamentoNest}`,
    { sub: DONO },
  );
  const removeLancamentoRust = await chamar(
    RUST,
    'DELETE',
    `/finances/transactions/${idLancamentoRust}`,
    { sub: DONO },
  );
  comparar(
    'DELETE /finances/transactions/:id (status)',
    removeLancamentoNest.status,
    removeLancamentoRust.status,
  );
  comparar(
    'DELETE /finances/transactions/:id (corpo)',
    semTimestamp(removeLancamentoNest.json),
    semTimestamp(removeLancamentoRust.json),
  );

  console.log('\nCalendário');
  const EVENTO_CALENDARIO = '77777777-7777-4777-8777-777777777777';

  // A lista compara o corpo inteiro: as duas APIs leem as mesmas linhas do seed.
  compararResposta(
    'GET /calendar/events como criador',
    await chamar(NEST, 'GET', '/calendar/events', { sub: DONO }),
    await chamar(RUST, 'GET', '/calendar/events', { sub: DONO }),
  );
  compararResposta(
    'GET /calendar/events como participante',
    await chamar(NEST, 'GET', '/calendar/events', { sub: FUNCIONARIA }),
    await chamar(RUST, 'GET', '/calendar/events', { sub: FUNCIONARIA }),
  );

  const eventoNest = await chamar(NEST, 'POST', '/calendar/events', {
    sub: DONO,
    corpo: {
      title: 'Evento do contrato',
      date: '2026-12-30',
      time: '09:00',
      endTime: '10:00',
      attendeeIds: [FUNCIONARIA],
    },
  });
  const eventoRust = await chamar(RUST, 'POST', '/calendar/events', {
    sub: DONO,
    corpo: {
      title: 'Evento do contrato',
      date: '2026-12-30',
      time: '09:00',
      endTime: '10:00',
      attendeeIds: [FUNCIONARIA],
    },
  });
  comparar('POST /calendar/events (status)', eventoNest.status, eventoRust.status);
  comparar(
    'POST /calendar/events (campos)',
    Object.keys(eventoNest.json?.data ?? {}).sort(),
    Object.keys(eventoRust.json?.data ?? {}).sort(),
  );
  comparar(
    'POST /calendar/events (cor e tipo padrao)',
    { color: eventoNest.json?.data?.color, type: eventoNest.json?.data?.type },
    { color: eventoRust.json?.data?.color, type: eventoRust.json?.data?.type },
  );
  comparar(
    'POST /calendar/events (participantes: criador mais convidado)',
    [...(eventoNest.json?.data?.attendees ?? [])].map((a) => a.id).sort(),
    [...(eventoRust.json?.data?.attendees ?? [])].map((a) => a.id).sort(),
  );
  comparar(
    'POST /calendar/events (campos do participante)',
    Object.keys(eventoNest.json?.data?.attendees?.[0] ?? {}).sort(),
    Object.keys(eventoRust.json?.data?.attendees?.[0] ?? {}).sort(),
  );

  const idEventoNest = eventoNest.json?.data?.id;
  const idEventoRust = eventoRust.json?.data?.id;

  const edicaoEventoNest = await chamar(NEST, 'PATCH', `/calendar/events/${idEventoNest}`, {
    sub: DONO,
    corpo: { title: 'Evento editado', time: '11:00' },
  });
  const edicaoEventoRust = await chamar(RUST, 'PATCH', `/calendar/events/${idEventoRust}`, {
    sub: DONO,
    corpo: { title: 'Evento editado', time: '11:00' },
  });
  comparar('PATCH /calendar/events/:id (status)', edicaoEventoNest.status, edicaoEventoRust.status);
  comparar(
    'PATCH /calendar/events/:id (campos que mudaram)',
    { title: edicaoEventoNest.json?.data?.title, time: edicaoEventoNest.json?.data?.time },
    { title: edicaoEventoRust.json?.data?.title, time: edicaoEventoRust.json?.data?.time },
  );

  // Participante não edita nem remove o evento de outra pessoa.
  const participanteEditaNest = await chamar(NEST, 'PATCH', `/calendar/events/${EVENTO_CALENDARIO}`, {
    sub: FUNCIONARIA,
    corpo: { title: 'nao pode' },
  });
  const participanteEditaRust = await chamar(RUST, 'PATCH', `/calendar/events/${EVENTO_CALENDARIO}`, {
    sub: FUNCIONARIA,
    corpo: { title: 'nao pode' },
  });
  comparar(
    'PATCH /calendar/events/:id como participante (status)',
    participanteEditaNest.status,
    participanteEditaRust.status,
  );
  comparar(
    'PATCH /calendar/events/:id como participante (corpo)',
    participanteEditaNest.json,
    participanteEditaRust.json,
  );

  const participanteRemoveNest = await chamar(NEST, 'DELETE', `/calendar/events/${EVENTO_CALENDARIO}`, {
    sub: FUNCIONARIA,
  });
  const participanteRemoveRust = await chamar(RUST, 'DELETE', `/calendar/events/${EVENTO_CALENDARIO}`, {
    sub: FUNCIONARIA,
  });
  comparar(
    'DELETE /calendar/events/:id como participante (status)',
    participanteRemoveNest.status,
    participanteRemoveRust.status,
  );
  comparar(
    'DELETE /calendar/events/:id como participante (corpo)',
    participanteRemoveNest.json,
    participanteRemoveRust.json,
  );

  // #466: o aviso de cancelamento nascia e era apagado na linha seguinte, então ninguém
  // ficava sabendo. Agora ele sobrevive à remoção, nas duas APIs.
  const canceladoNest = await chamar(NEST, 'POST', '/calendar/events', {
    sub: DONO,
    corpo: {
      title: 'Evento cancelado (Nest)',
      date: '2026-12-31',
      time: '08:00',
      endTime: '09:00',
      attendeeIds: [FUNCIONARIA],
    },
  });
  const canceladoRust = await chamar(RUST, 'POST', '/calendar/events', {
    sub: DONO,
    corpo: {
      title: 'Evento cancelado (Rust)',
      date: '2026-12-31',
      time: '08:00',
      endTime: '09:00',
      attendeeIds: [FUNCIONARIA],
    },
  });
  comparar(
    'POST /calendar/events para cancelar (status)',
    canceladoNest.status,
    canceladoRust.status,
  );

  await chamar(NEST, 'DELETE', `/calendar/events/${canceladoNest.json?.data?.id}`, { sub: DONO });
  await chamar(RUST, 'DELETE', `/calendar/events/${canceladoRust.json?.data?.id}`, { sub: DONO });

  const avisos = await chamar(NEST, 'GET', '/notifications', { sub: FUNCIONARIA });
  const titulos = (avisos.json?.data ?? []).map((aviso) => aviso.title ?? '');
  comparar(
    'aviso de cancelamento do evento removido pelo Nest existe',
    titulos.includes('🚫 Evento cancelado: Evento cancelado (Nest)'),
    true,
  );
  comparar(
    'aviso de cancelamento do evento removido pelo Rust existe',
    titulos.includes('🚫 Evento cancelado: Evento cancelado (Rust)'),
    true,
  );

  compararResposta(
    'PATCH /calendar/events/:id que nao existe',
    await chamar(NEST, 'PATCH', '/calendar/events/00000000-0000-4000-8000-0000000000aa', {
      sub: DONO,
      corpo: { title: 'x' },
    }),
    await chamar(RUST, 'PATCH', '/calendar/events/00000000-0000-4000-8000-0000000000aa', {
      sub: DONO,
      corpo: { title: 'x' },
    }),
  );

  // Cada API remove o evento que ela mesma criou.
  const removeEventoNest = await chamar(NEST, 'DELETE', `/calendar/events/${idEventoNest}`, { sub: DONO });
  const removeEventoRust = await chamar(RUST, 'DELETE', `/calendar/events/${idEventoRust}`, { sub: DONO });
  comparar('DELETE /calendar/events/:id (status)', removeEventoNest.status, removeEventoRust.status);
  comparar(
    'DELETE /calendar/events/:id (corpo)',
    semTimestamp(removeEventoNest.json),
    semTimestamp(removeEventoRust.json),
  );

  console.log('\nConvites');
  const conviteNest = await chamar(NEST, 'POST', '/invites', {
    sub: ADMIN,
    corpo: { expiresInHours: 24, note: 'contrato' },
  });
  const conviteRust = await chamar(RUST, 'POST', '/invites', {
    sub: ADMIN,
    corpo: { expiresInHours: 24, note: 'contrato' },
  });
  comparar('POST /invites (status)', conviteNest.status, conviteRust.status);
  comparar(
    'POST /invites (campos)',
    Object.keys(conviteNest.json?.data ?? {}).sort(),
    Object.keys(conviteRust.json?.data ?? {}).sort(),
  );
  comparar('POST /invites (nota)', conviteNest.json?.data?.note, conviteRust.json?.data?.note);
  comparar(
    'POST /invites (formato do código)',
    /^[A-Z]{4}-\d{4}$/.test(conviteRust.json?.data?.code ?? ''),
    true,
  );

  const listaNest = await chamar(NEST, 'GET', '/invites', { sub: ADMIN });
  const listaRust = await chamar(RUST, 'GET', '/invites', { sub: ADMIN });
  comparar('GET /invites (status)', listaNest.status, listaRust.status);
  comparar(
    'GET /invites (campos de uma linha)',
    Object.keys(listaNest.json?.data?.[0] ?? {}).sort(),
    Object.keys(listaRust.json?.data?.[0] ?? {}).sort(),
  );
  comparar(
    'GET /invites (estado da primeira linha)',
    listaNest.json?.data?.[0]?.status,
    listaRust.json?.data?.[0]?.status,
  );

  compararResposta(
    'GET /invites/stats',
    await chamar(NEST, 'GET', '/invites/stats', { sub: ADMIN }),
    await chamar(RUST, 'GET', '/invites/stats', { sub: ADMIN }),
  );

  const ausenteConviteNest = await chamar(NEST, 'GET', '/invites/ZZZZ-9999', { sub: ADMIN });
  const ausenteConviteRust = await chamar(RUST, 'GET', '/invites/ZZZZ-9999', { sub: ADMIN });
  comparar('GET /invites/:code ausente (status)', ausenteConviteNest.status, ausenteConviteRust.status);
  comparar(
    'GET /invites/:code ausente (corpo)',
    ausenteConviteNest.json,
    ausenteConviteRust.json,
  );

  // Cada API revoga o código que ela mesma gerou: mesma resposta, código diferente.
  const codigoDoNest = conviteNest.json?.data?.code;
  const codigoDoRust = conviteRust.json?.data?.code;
  const revogadoNoNest = await chamar(NEST, 'DELETE', '/invites/revoke', {
    sub: ADMIN,
    corpo: { code: codigoDoNest },
  });
  const revogadoNoRust = await chamar(RUST, 'DELETE', '/invites/revoke', {
    sub: ADMIN,
    corpo: { code: codigoDoRust },
  });
  comparar('DELETE /invites/revoke (status)', revogadoNoNest.status, revogadoNoRust.status);
  comparar(
    'DELETE /invites/revoke (mensagem)',
    (revogadoNoNest.json?.data?.message ?? '').replace(codigoDoNest, 'CODIGO'),
    (revogadoNoRust.json?.data?.message ?? '').replace(codigoDoRust, 'CODIGO'),
  );

  // Revogar de novo: o estado já mudou nas duas, e as duas recusam igual.
  const jaRevogadoNest = await chamar(NEST, 'DELETE', '/invites/revoke', {
    sub: ADMIN,
    corpo: { code: codigoDoNest },
  });
  const jaRevogadoRust = await chamar(RUST, 'DELETE', '/invites/revoke', {
    sub: ADMIN,
    corpo: { code: codigoDoRust },
  });
  comparar(
    'DELETE /invites/revoke de código já revogado (status)',
    jaRevogadoNest.status,
    jaRevogadoRust.status,
  );
  comparar(
    'DELETE /invites/revoke de código já revogado (corpo)',
    jaRevogadoNest.json,
    jaRevogadoRust.json,
  );

  const limpezaNest = await chamar(NEST, 'DELETE', '/invites/cleanup', { sub: ADMIN });
  const limpezaRust = await chamar(RUST, 'DELETE', '/invites/cleanup', { sub: ADMIN });
  comparar('DELETE /invites/cleanup (status)', limpezaNest.status, limpezaRust.status);
  comparar(
    'DELETE /invites/cleanup (formato da mensagem)',
    /^\d+ código\(s\) expirado\(s\) removido\(s\)$/.test(limpezaRust.json?.data?.message ?? ''),
    true,
  );

  const revogaTudoNest = await chamar(NEST, 'DELETE', '/invites/revoke-all', { sub: ADMIN });
  const revogaTudoRust = await chamar(RUST, 'DELETE', '/invites/revoke-all', { sub: ADMIN });
  comparar('DELETE /invites/revoke-all (status)', revogaTudoNest.status, revogaTudoRust.status);
  comparar(
    'DELETE /invites/revoke-all (formato da mensagem)',
    /^\d+ código\(s\) ativo\(s\) revogado\(s\)$/.test(revogaTudoRust.json?.data?.message ?? ''),
    true,
  );

  const semPermissaoNest = await chamar(NEST, 'GET', '/invites', { sub: FUNCIONARIA });
  const semPermissaoRust = await chamar(RUST, 'GET', '/invites', { sub: FUNCIONARIA });
  comparar('GET /invites como employee (status)', semPermissaoNest.status, semPermissaoRust.status);
  comparar(
    'GET /invites como employee (corpo)',
    semPermissaoNest.json,
    semPermissaoRust.json,
  );

  console.log('\nRH');
  compararResposta(
    'GET /hr/notes',
    await chamar(NEST, 'GET', '/hr/notes', { sub: DONO }),
    await chamar(RUST, 'GET', '/hr/notes', { sub: DONO }),
  );
  compararResposta(
    'GET /hr/notes?subjectId',
    await chamar(NEST, 'GET', `/hr/notes?subjectId=${FUNCIONARIA}`, { sub: DONO }),
    await chamar(RUST, 'GET', `/hr/notes?subjectId=${FUNCIONARIA}`, { sub: DONO }),
  );
  compararResposta(
    'GET /hr/hiring',
    await chamar(NEST, 'GET', '/hr/hiring', { sub: DONO }),
    await chamar(RUST, 'GET', '/hr/hiring', { sub: DONO }),
  );

  // Divergência 16 do `docs/contract-divergences.md`: vaga que não existe é 404 nos dois.
  compararResposta(
    'PATCH /hr/hiring/:id que nao existe',
    await chamar(NEST, 'PATCH', '/hr/hiring/00000000-0000-4000-8000-0000000000cc', {
      sub: DONO,
      corpo: { title: 'Vaga fantasma' },
    }),
    await chamar(RUST, 'PATCH', '/hr/hiring/00000000-0000-4000-8000-0000000000cc', {
      sub: DONO,
      corpo: { title: 'Vaga fantasma' },
    }),
  );
  // A etapa da vaga é o que o quadro de Contratação grava ao arrastar o cartão (#472).
  // A rota genérica `PATCH /hr/hiring/:id` já aceita `{ stage }` e devolve a vaga
  // atualizada nas duas APIs; aqui o contrato trava isso, incluindo a recusa de etapa
  // fora da lista fechada.
  const VAGA = 'bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb';
  const etapaNest = await chamar(NEST, 'PATCH', `/hr/hiring/${VAGA}`, {
    sub: DONO,
    corpo: { stage: 'interview' },
  });
  const etapaRust = await chamar(RUST, 'PATCH', `/hr/hiring/${VAGA}`, {
    sub: DONO,
    corpo: { stage: 'interview' },
  });
  comparar('PATCH /hr/hiring/:id muda a etapa (status)', etapaNest.status, etapaRust.status);
  // Sem isto, dois 404 passariam como "iguais": a vaga é a do seed e tem que existir.
  comparar('PATCH /hr/hiring/:id muda a etapa (200 nas duas)', [etapaNest.status, etapaRust.status], [200, 200]);
  comparar(
    'PATCH /hr/hiring/:id muda a etapa (etapa devolvida)',
    etapaNest.json?.data?.stage,
    etapaRust.json?.data?.stage,
  );
  comparar(
    'PATCH /hr/hiring/:id muda a etapa (gravou a nova)',
    etapaNest.json?.data?.stage,
    'interview',
  );

  const etapaInvalidaNest = await chamar(NEST, 'PATCH', `/hr/hiring/${VAGA}`, {
    sub: DONO,
    corpo: { stage: 'nao-existe' },
  });
  const etapaInvalidaRust = await chamar(RUST, 'PATCH', `/hr/hiring/${VAGA}`, {
    sub: DONO,
    corpo: { stage: 'nao-existe' },
  });
  comparar(
    'PATCH /hr/hiring/:id com etapa fora da lista (status)',
    etapaInvalidaNest.status,
    etapaInvalidaRust.status,
  );
  comparar(
    'PATCH /hr/hiring/:id com etapa fora da lista é 400 nas duas',
    etapaInvalidaNest.status,
    400,
  );

  // A vaga é a do seed e o caso acima muda a etapa dela: volta para a original, senão
  // outro caso que espere `screening` quebra dependendo da ordem.
  const voltouNest = await chamar(NEST, 'PATCH', `/hr/hiring/${VAGA}`, {
    sub: DONO,
    corpo: { stage: 'screening' },
  });
  const voltouRust = await chamar(RUST, 'PATCH', `/hr/hiring/${VAGA}`, {
    sub: DONO,
    corpo: { stage: 'screening' },
  });
  comparar(
    'PATCH /hr/hiring/:id volta a etapa do seed (200 nas duas)',
    [voltouNest.status, voltouRust.status],
    [200, 200],
  );

  compararResposta(
    'GET /hr/pulse',
    await chamar(NEST, 'GET', '/hr/pulse', { sub: DONO }),
    await chamar(RUST, 'GET', '/hr/pulse', { sub: DONO }),
  );

  const notaNest = await chamar(NEST, 'POST', '/hr/notes', {
    sub: DONO,
    corpo: { subjectId: FUNCIONARIA, title: 'Nota do contrato', body: 'Combinado' },
  });
  const notaRust = await chamar(RUST, 'POST', '/hr/notes', {
    sub: DONO,
    corpo: { subjectId: FUNCIONARIA, title: 'Nota do contrato', body: 'Combinado' },
  });
  comparar('POST /hr/notes (status)', notaNest.status, notaRust.status);
  comparar(
    'POST /hr/notes (campos)',
    Object.keys(notaNest.json?.data ?? {}).sort(),
    Object.keys(notaRust.json?.data ?? {}).sort(),
  );
  comparar(
    'POST /hr/notes (privada por padrao)',
    notaNest.json?.data?.private,
    notaRust.json?.data?.private,
  );

  const idNotaNest = notaNest.json?.data?.id;
  const idNotaRust = notaRust.json?.data?.id;

  compararResposta(
    'POST /hr/notes com pessoa que nao existe',
    await chamar(NEST, 'POST', '/hr/notes', {
      sub: DONO,
      corpo: {
        subjectId: '99999999-9999-4999-8999-999999999999',
        title: 'x',
        body: 'y',
      },
    }),
    await chamar(RUST, 'POST', '/hr/notes', {
      sub: DONO,
      corpo: {
        subjectId: '99999999-9999-4999-8999-999999999999',
        title: 'x',
        body: 'y',
      },
    }),
  );

  // Quem não é autor não remove: o admin tem a permissão e mesmo assim leva 403.
  const removeAlheiaNest = await chamar(NEST, 'DELETE', `/hr/notes/${idNotaNest}`, { sub: ADMIN });
  const removeAlheiaRust = await chamar(RUST, 'DELETE', `/hr/notes/${idNotaRust}`, { sub: ADMIN });
  comparar(
    'DELETE /hr/notes/:id de outra pessoa (status)',
    removeAlheiaNest.status,
    removeAlheiaRust.status,
  );
  comparar(
    'DELETE /hr/notes/:id de outra pessoa (corpo)',
    removeAlheiaNest.json,
    removeAlheiaRust.json,
  );

  const removeNotaNest = await chamar(NEST, 'DELETE', `/hr/notes/${idNotaNest}`, { sub: DONO });
  const removeNotaRust = await chamar(RUST, 'DELETE', `/hr/notes/${idNotaRust}`, { sub: DONO });
  comparar('DELETE /hr/notes/:id (status)', removeNotaNest.status, removeNotaRust.status);
  comparar(
    'DELETE /hr/notes/:id (corpo)',
    semTimestamp(removeNotaNest.json),
    semTimestamp(removeNotaRust.json),
  );

  // País e tipo de contrato são obrigatórios no cadastro desde a #952 (o
  // formulário do app manda os dois). A vaga base do contrato manda os dois
  // porque um POST sem eles deixou de ser um cadastro válido — sem isso, as
  // comparações abaixo comparariam dois 400 em vez de duas vagas.
  const vagaNest = await chamar(NEST, 'POST', '/hr/hiring', {
    sub: DONO,
    corpo: { title: 'Vaga do contrato', dept: 'Engenharia', pais: 'BR', tipoContrato: 'clt' },
  });
  const vagaRust = await chamar(RUST, 'POST', '/hr/hiring', {
    sub: DONO,
    corpo: { title: 'Vaga do contrato', dept: 'Engenharia', pais: 'BR', tipoContrato: 'clt' },
  });
  comparar('POST /hr/hiring (status)', vagaNest.status, vagaRust.status);
  comparar(
    'POST /hr/hiring (campos)',
    Object.keys(vagaNest.json?.data ?? {}).sort(),
    Object.keys(vagaRust.json?.data ?? {}).sort(),
  );
  comparar(
    'POST /hr/hiring (padroes)',
    {
      stage: vagaNest.json?.data?.stage,
      urgency: vagaNest.json?.data?.urgency,
      open: vagaNest.json?.data?.open,
    },
    {
      stage: vagaRust.json?.data?.stage,
      urgency: vagaRust.json?.data?.urgency,
      open: vagaRust.json?.data?.open,
    },
  );

  // Campos novos da vaga (#952): link do anúncio, país, contrato do país, modelo
  // de trabalho, cidade, senioridade, requisitos e remuneração com moeda e período.
  //
  // A tela de vaga é uma só: um lado devolvendo 11 campos e o outro 23 quebra o app
  // sem quebrar o teste de nenhuma das duas APIs isolada. Por isso o corpo inteiro
  // é comparado entre as duas, e não contra um valor esperado escrito aqui.
  const vagaCompleta = {
    title: 'Vaga com país e contrato',
    dept: 'Engenharia',
    linkVaga: 'https://exemplo.com/vagas/contrato',
    pais: 'BR',
    regiao: 'SP',
    tipoContrato: 'clt',
    modeloTrabalho: 'remoto',
    senioridade: 'pleno',
    requisitos: ['Node.js', 'Postgres', 'Node.js'],
    remuneracaoMin: 5000,
    remuneracaoMax: 7000,
    moeda: 'BRL',
    periodoRemuneracao: 'mes',
  };
  const camposDaVaga = dados => ({
    linkVaga: dados?.linkVaga,
    pais: dados?.pais,
    regiao: dados?.regiao,
    tipoContrato: dados?.tipoContrato,
    modeloTrabalho: dados?.modeloTrabalho,
    cidade: dados?.cidade,
    senioridade: dados?.senioridade,
    requisitos: dados?.requisitos,
    remuneracaoMin: dados?.remuneracaoMin,
    remuneracaoMax: dados?.remuneracaoMax,
    moeda: dados?.moeda,
    periodoRemuneracao: dados?.periodoRemuneracao,
  });

  const vagaCompletaNest = await chamar(NEST, 'POST', '/hr/hiring', {
    sub: DONO,
    corpo: vagaCompleta,
  });
  const vagaCompletaRust = await chamar(RUST, 'POST', '/hr/hiring', {
    sub: DONO,
    corpo: vagaCompleta,
  });
  comparar(
    'POST /hr/hiring com os campos novos (status)',
    vagaCompletaNest.status,
    vagaCompletaRust.status,
  );
  comparar(
    'POST /hr/hiring com os campos novos (200 nas duas)',
    [vagaCompletaNest.status, vagaCompletaRust.status],
    [201, 201],
  );
  comparar(
    'POST /hr/hiring com os campos novos (mesmos campos e valores)',
    camposDaVaga(vagaCompletaNest.json?.data),
    camposDaVaga(vagaCompletaRust.json?.data),
  );
  // O requisito repetido não vira requisito novo, e a ordem digitada é a da tela.
  comparar(
    'POST /hr/hiring com os campos novos (requisito repetido sai)',
    camposDaVaga(vagaCompletaRust.json?.data)?.requisitos,
    ['Node.js', 'Postgres'],
  );

  // A regra que amarra contrato a país: `clt` não existe nos Estados Unidos, e a
  // recusa acontece antes de gravar, não na leitura depois.
  const vagaContratoErradoNest = await chamar(NEST, 'POST', '/hr/hiring', {
    sub: DONO,
    corpo: { title: 'Contrato fora do país', dept: 'Engenharia', pais: 'US', tipoContrato: 'clt' },
  });
  const vagaContratoErradoRust = await chamar(RUST, 'POST', '/hr/hiring', {
    sub: DONO,
    corpo: { title: 'Contrato fora do país', dept: 'Engenharia', pais: 'US', tipoContrato: 'clt' },
  });
  comparar(
    'POST /hr/hiring com contrato fora do país (status)',
    vagaContratoErradoNest.status,
    vagaContratoErradoRust.status,
  );
  comparar(
    'POST /hr/hiring com contrato fora do país (400 nas duas)',
    [vagaContratoErradoNest.status, vagaContratoErradoRust.status],
    [400, 400],
  );

  // Cadastro sem país é recusado (#972): é o país que decide a lista de contratos,
  // e sem ele a vaga nasce sem contrato e sem filtro na tela.
  const vagaSemPaisNest = await chamar(NEST, 'POST', '/hr/hiring', {
    sub: DONO,
    corpo: { title: 'Vaga sem país', dept: 'Engenharia' },
  });
  const vagaSemPaisRust = await chamar(RUST, 'POST', '/hr/hiring', {
    sub: DONO,
    corpo: { title: 'Vaga sem país', dept: 'Engenharia' },
  });
  comparar(
    'POST /hr/hiring sem país (status)',
    vagaSemPaisNest.status,
    vagaSemPaisRust.status,
  );
  comparar(
    'POST /hr/hiring sem país (400 nas duas)',
    [vagaSemPaisNest.status, vagaSemPaisRust.status],
    [400, 400],
  );

  // A edição passa pelas mesmas regras: faixa invertida é recusada no PATCH.
  const vagaFaixaInvertidaNest = await chamar(NEST, 'PATCH', `/hr/hiring/${vagaCompletaNest.json?.data?.id}`, {
    sub: DONO,
    corpo: { remuneracaoMin: 9000, remuneracaoMax: 7000, moeda: 'BRL', periodoRemuneracao: 'mes' },
  });
  const vagaFaixaInvertidaRust = await chamar(RUST, 'PATCH', `/hr/hiring/${vagaCompletaRust.json?.data?.id}`, {
    sub: DONO,
    corpo: { remuneracaoMin: 9000, remuneracaoMax: 7000, moeda: 'BRL', periodoRemuneracao: 'mes' },
  });
  comparar(
    'PATCH /hr/hiring/:id com faixa invertida (status)',
    vagaFaixaInvertidaNest.status,
    vagaFaixaInvertidaRust.status,
  );
  comparar(
    'PATCH /hr/hiring/:id com faixa invertida (400 nas duas)',
    [vagaFaixaInvertidaNest.status, vagaFaixaInvertidaRust.status],
    [400, 400],
  );

  const idVagaNest = vagaNest.json?.data?.id;
  const idVagaRust = vagaRust.json?.data?.id;

  const edicaoVagaNest = await chamar(NEST, 'PATCH', `/hr/hiring/${idVagaNest}`, {
    sub: DONO,
    corpo: { stage: 'offer', candidates: 3 },
  });
  const edicaoVagaRust = await chamar(RUST, 'PATCH', `/hr/hiring/${idVagaRust}`, {
    sub: DONO,
    corpo: { stage: 'offer', candidates: 3 },
  });
  comparar('PATCH /hr/hiring/:id (status)', edicaoVagaNest.status, edicaoVagaRust.status);
  comparar(
    'PATCH /hr/hiring/:id (campos que mudaram)',
    { stage: edicaoVagaNest.json?.data?.stage, candidates: edicaoVagaNest.json?.data?.candidates },
    { stage: edicaoVagaRust.json?.data?.stage, candidates: edicaoVagaRust.json?.data?.candidates },
  );

  const kudosNest = await chamar(NEST, 'POST', '/hr/kudos', {
    sub: DONO,
    corpo: { toId: FUNCIONARIA, message: 'Mandou bem' },
  });
  const kudosRust = await chamar(RUST, 'POST', '/hr/kudos', {
    sub: DONO,
    corpo: { toId: FUNCIONARIA, message: 'Mandou bem' },
  });
  comparar('POST /hr/kudos (status)', kudosNest.status, kudosRust.status);
  comparar(
    'POST /hr/kudos (campos)',
    Object.keys(kudosNest.json?.data ?? {}).sort(),
    Object.keys(kudosRust.json?.data ?? {}).sort(),
  );

  const rhProibidoNest = await chamar(NEST, 'GET', '/hr/notes', { sub: FUNCIONARIA });
  const rhProibidoRust = await chamar(RUST, 'GET', '/hr/notes', { sub: FUNCIONARIA });
  comparar(
    'GET /hr/notes como employee (status)',
    rhProibidoNest.status,
    rhProibidoRust.status,
  );
  comparar(
    'GET /hr/notes como employee (corpo)',
    rhProibidoNest.json,
    rhProibidoRust.json,
  );

  console.log('\nRedefinição de senha');

  const TOKEN_ADMIN = 'cccc1111-1111-4111-8111-cccc11111111';
  const TOKEN_PENDENTE = 'cccc2222-2222-4222-8222-cccc22222222';
  const TOKEN_QUE_NAO_EXISTE = 'cccc9999-9999-4999-8999-cccc99999999';

  compararResposta(
    'POST /auth/forgot-password de um email que existe',
    await chamar(NEST, 'POST', '/auth/forgot-password', {
      corpo: { email: 'owner@contrato.local' },
    }),
    await chamar(RUST, 'POST', '/auth/forgot-password', {
      corpo: { email: 'owner@contrato.local' },
    }),
  );
  compararResposta(
    'POST /auth/forgot-password de um email que não existe',
    await chamar(NEST, 'POST', '/auth/forgot-password', {
      corpo: { email: 'ninguem@contrato.local' },
    }),
    await chamar(RUST, 'POST', '/auth/forgot-password', {
      corpo: { email: 'ninguem@contrato.local' },
    }),
  );
  compararResposta(
    'POST /auth/reset-password com token que não existe',
    await chamar(NEST, 'POST', '/auth/reset-password', {
      corpo: { token: TOKEN_QUE_NAO_EXISTE, newPassword: 'Senha@1234' },
    }),
    await chamar(RUST, 'POST', '/auth/reset-password', {
      corpo: { token: TOKEN_QUE_NAO_EXISTE, newPassword: 'Senha@1234' },
    }),
  );

  // Cada API gasta o seu token: a troca apaga a coluna.
  compararResposta(
    'POST /auth/reset-password',
    await chamar(NEST, 'POST', '/auth/reset-password', {
      corpo: { token: TOKEN_ADMIN, newPassword: 'Senha@1234' },
    }),
    await chamar(RUST, 'POST', '/auth/reset-password', {
      corpo: { token: TOKEN_PENDENTE, newPassword: 'Senha@1234' },
    }),
  );
  // Corpo fora do schema: as duas respondem 400 com uma mensagem única `campo: motivo`
  // (item 18 do doc de divergências). O texto ainda difere — o zod 4 escreve outra
  // frase para a mesma regra —, então o contrato compara status e a forma da mensagem.
  const senhaFracaNest = await chamar(NEST, 'POST', '/auth/reset-password', {
    corpo: { token: TOKEN_QUE_NAO_EXISTE, newPassword: 'senha' },
  });
  const senhaFracaRust = await chamar(RUST, 'POST', '/auth/reset-password', {
    corpo: { token: TOKEN_QUE_NAO_EXISTE, newPassword: 'senha' },
  });
  comparar(
    'POST /auth/reset-password com senha fraca (status)',
    senhaFracaNest.status,
    senhaFracaRust.status,
  );
  comparar(
    'POST /auth/reset-password com senha fraca (mensagem em texto nas duas)',
    typeof senhaFracaNest.json?.message,
    typeof senhaFracaRust.json?.message,
  );

  const tokenInvalidoNest = await chamar(NEST, 'POST', '/auth/reset-password', {
    corpo: { token: 'nao-e-uuid', newPassword: 'Senha@1234' },
  });
  const tokenInvalidoRust = await chamar(RUST, 'POST', '/auth/reset-password', {
    corpo: { token: 'nao-e-uuid', newPassword: 'Senha@1234' },
  });
  comparar(
    'POST /auth/reset-password com token fora do formato (status)',
    tokenInvalidoNest.status,
    tokenInvalidoRust.status,
  );

  const emailInvalidoNest = await chamar(NEST, 'POST', '/auth/forgot-password', {
    corpo: { email: 'nao-e-email' },
  });
  const emailInvalidoRust = await chamar(RUST, 'POST', '/auth/forgot-password', {
    corpo: { email: 'nao-e-email' },
  });
  comparar(
    'POST /auth/forgot-password com email inválido (status)',
    emailInvalidoNest.status,
    emailInvalidoRust.status,
  );

  compararResposta(
    'POST /auth/reset-password com o token já usado',
    await chamar(NEST, 'POST', '/auth/reset-password', {
      corpo: { token: TOKEN_ADMIN, newPassword: 'Senha@1234' },
    }),
    await chamar(RUST, 'POST', '/auth/reset-password', {
      corpo: { token: TOKEN_ADMIN, newPassword: 'Senha@1234' },
    }),
  );

  console.log('\nFeedback');

  const RELATO = 'eeeeeeee-1111-4111-8111-eeeeeeeeeeee';

  // O owner sempre vê; a lista de acesso decide o resto, e o admin não está nela.
  compararResposta(
    'GET /feedback/access/check do owner',
    await chamar(NEST, 'GET', '/feedback/access/check', { sub: DONO }),
    await chamar(RUST, 'GET', '/feedback/access/check', { sub: DONO }),
  );
  compararResposta(
    'GET /feedback/access/check de quem está na lista',
    await chamar(NEST, 'GET', '/feedback/access/check', { sub: FUNCIONARIA }),
    await chamar(RUST, 'GET', '/feedback/access/check', { sub: FUNCIONARIA }),
  );
  compararResposta(
    'GET /feedback/access/check de quem não está na lista',
    await chamar(NEST, 'GET', '/feedback/access/check', { sub: ADMIN }),
    await chamar(RUST, 'GET', '/feedback/access/check', { sub: ADMIN }),
  );

  compararResposta(
    'GET /feedback/access (owner)',
    await chamar(NEST, 'GET', '/feedback/access', { sub: DONO }),
    await chamar(RUST, 'GET', '/feedback/access', { sub: DONO }),
  );
  compararResposta(
    'GET /feedback/access como admin',
    await chamar(NEST, 'GET', '/feedback/access', { sub: ADMIN }),
    await chamar(RUST, 'GET', '/feedback/access', { sub: ADMIN }),
  );
  compararResposta(
    'GET /feedback/access/users',
    await chamar(NEST, 'GET', '/feedback/access/users', { sub: DONO }),
    await chamar(RUST, 'GET', '/feedback/access/users', { sub: DONO }),
  );

  // A lista é a fronteira: quem não está nela não lê feedback nenhum.
  compararResposta(
    'GET /feedback sem acesso',
    await chamar(NEST, 'GET', '/feedback', { sub: ADMIN }),
    await chamar(RUST, 'GET', '/feedback', { sub: ADMIN }),
  );
  compararResposta(
    'GET /feedback com acesso',
    await chamar(NEST, 'GET', '/feedback', { sub: FUNCIONARIA }),
    await chamar(RUST, 'GET', '/feedback', { sub: FUNCIONARIA }),
  );

  // As duas APIs gravam na mesma lista de acesso, então cada uma concede para uma
  // pessoa diferente: conceder o mesmo alvo nas duas daria 409 na segunda.
  const concessaoNest = await chamar(NEST, 'POST', '/feedback/access', {
    sub: DONO,
    corpo: { userId: ADMIN },
  });
  const concessaoRust = await chamar(RUST, 'POST', '/feedback/access', {
    sub: DONO,
    corpo: { userId: PENDENTE },
  });
  comparar('POST /feedback/access (status)', concessaoNest.status, concessaoRust.status);
  comparar(
    'POST /feedback/access (campos)',
    Object.keys(concessaoNest.json?.data ?? {}).sort(),
    Object.keys(concessaoRust.json?.data ?? {}).sort(),
  );
  comparar(
    'POST /feedback/access (quem concedeu e o select da pessoa)',
    {
      grantedBy: concessaoNest.json?.data?.grantedBy,
      user: Object.keys(concessaoNest.json?.data?.user ?? {}).sort(),
    },
    {
      grantedBy: concessaoRust.json?.data?.grantedBy,
      user: Object.keys(concessaoRust.json?.data?.user ?? {}).sort(),
    },
  );

  compararResposta(
    'POST /feedback/access repetido',
    await chamar(NEST, 'POST', '/feedback/access', { sub: DONO, corpo: { userId: ADMIN } }),
    await chamar(RUST, 'POST', '/feedback/access', { sub: DONO, corpo: { userId: ADMIN } }),
  );
  compararResposta(
    'POST /feedback/access para o próprio owner',
    await chamar(NEST, 'POST', '/feedback/access', { sub: DONO, corpo: { userId: DONO } }),
    await chamar(RUST, 'POST', '/feedback/access', { sub: DONO, corpo: { userId: DONO } }),
  );
  compararResposta(
    'POST /feedback/access como admin',
    await chamar(NEST, 'POST', '/feedback/access', { sub: ADMIN, corpo: { userId: ADMIN } }),
    await chamar(RUST, 'POST', '/feedback/access', { sub: ADMIN, corpo: { userId: ADMIN } }),
  );

  compararResposta(
    'DELETE /feedback/access/:userId',
    await chamar(NEST, 'DELETE', `/feedback/access/${ADMIN}`, { sub: DONO }),
    await chamar(RUST, 'DELETE', `/feedback/access/${PENDENTE}`, { sub: DONO }),
  );
  compararResposta(
    'DELETE /feedback/access que não existe',
    await chamar(NEST, 'DELETE', `/feedback/access/${ADMIN}`, { sub: DONO }),
    await chamar(RUST, 'DELETE', `/feedback/access/${ADMIN}`, { sub: DONO }),
  );

  const relatoNest = await chamar(NEST, 'POST', '/feedback', {
    sub: FUNCIONARIA,
    corpo: {
      title: 'Relato do contrato',
      description: 'O relato que o teste de contrato escreve',
      type: 'bug_report',
    },
  });
  const relatoRust = await chamar(RUST, 'POST', '/feedback', {
    sub: FUNCIONARIA,
    corpo: {
      title: 'Relato do contrato',
      description: 'O relato que o teste de contrato escreve',
      type: 'bug_report',
    },
  });
  comparar('POST /feedback (status)', relatoNest.status, relatoRust.status);
  comparar(
    'POST /feedback (campos e a prioridade padrão)',
    semInstaveis(relatoNest.json?.data),
    semInstaveis(relatoRust.json?.data),
  );

  compararResposta(
    'POST /feedback sem acesso',
    await chamar(NEST, 'POST', '/feedback', {
      sub: ADMIN,
      corpo: { title: 'Relato', description: 'Um relato do admin', type: 'suggestion' },
    }),
    await chamar(RUST, 'POST', '/feedback', {
      sub: ADMIN,
      corpo: { title: 'Relato', description: 'Um relato do admin', type: 'suggestion' },
    }),
  );

  const statusNest = await chamar(NEST, 'PATCH', `/feedback/${RELATO}/status`, {
    sub: DONO,
    corpo: { status: 'resolved' },
  });
  const statusRust = await chamar(RUST, 'PATCH', `/feedback/${RELATO}/status`, {
    sub: DONO,
    corpo: { status: 'resolved' },
  });
  comparar('PATCH /feedback/:id/status (status)', statusNest.status, statusRust.status);
  comparar(
    'PATCH /feedback/:id/status (campos e o carimbo do resolvedAt)',
    {
      campos: Object.keys(statusNest.json?.data ?? {}).sort(),
      status: statusNest.json?.data?.status,
      resolvido: typeof statusNest.json?.data?.resolvedAt === 'string',
    },
    {
      campos: Object.keys(statusRust.json?.data ?? {}).sort(),
      status: statusRust.json?.data?.status,
      resolvido: typeof statusRust.json?.data?.resolvedAt === 'string',
    },
  );

  compararResposta(
    'PATCH /feedback/:id/status inválido',
    await chamar(NEST, 'PATCH', `/feedback/${RELATO}/status`, {
      sub: DONO,
      corpo: { status: 'arquivado' },
    }),
    await chamar(RUST, 'PATCH', `/feedback/${RELATO}/status`, {
      sub: DONO,
      corpo: { status: 'arquivado' },
    }),
  );
  compararResposta(
    'PATCH /feedback/:id/status como employee',
    await chamar(NEST, 'PATCH', `/feedback/${RELATO}/status`, {
      sub: FUNCIONARIA,
      corpo: { status: 'open' },
    }),
    await chamar(RUST, 'PATCH', `/feedback/${RELATO}/status`, {
      sub: FUNCIONARIA,
      corpo: { status: 'open' },
    }),
  );
  compararResposta(
    'PATCH /feedback/:id/status de um feedback que não existe',
    await chamar(NEST, 'PATCH', '/feedback/00000000-0000-4000-8000-0000000000aa/status', {
      sub: DONO,
      corpo: { status: 'open' },
    }),
    await chamar(RUST, 'PATCH', '/feedback/00000000-0000-4000-8000-0000000000aa/status', {
      sub: DONO,
      corpo: { status: 'open' },
    }),
  );

  // Cada API apaga o relato que ela criou: os ids são diferentes.
  compararResposta(
    'DELETE /feedback/:id',
    await chamar(NEST, 'DELETE', `/feedback/${relatoNest.json?.data?.id}`, { sub: FUNCIONARIA }),
    await chamar(RUST, 'DELETE', `/feedback/${relatoRust.json?.data?.id}`, { sub: FUNCIONARIA }),
  );
  compararResposta(
    'DELETE /feedback/:id que não existe',
    await chamar(NEST, 'DELETE', '/feedback/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
    await chamar(RUST, 'DELETE', '/feedback/00000000-0000-4000-8000-0000000000aa', { sub: DONO }),
  );
  compararResposta(
    'GET /feedback depois das escritas',
    await chamar(NEST, 'GET', '/feedback', { sub: FUNCIONARIA }),
    await chamar(RUST, 'GET', '/feedback', { sub: FUNCIONARIA }),
  );

  console.log('\nNotificações');

  const AVISO_DONO = 'aaaa1111-1111-4111-8111-aaaa11111111';
  const AVISO_DA_FUNCIONARIA = 'aaaa3333-3333-4333-8333-aaaa33333333';

  compararResposta(
    'GET /notifications do owner',
    await chamar(NEST, 'GET', '/notifications', { sub: DONO }),
    await chamar(RUST, 'GET', '/notifications', { sub: DONO }),
  );
  compararResposta(
    'GET /notifications da employee',
    await chamar(NEST, 'GET', '/notifications', { sub: FUNCIONARIA }),
    await chamar(RUST, 'GET', '/notifications', { sub: FUNCIONARIA }),
  );
  compararResposta(
    'GET /notifications/unread-count',
    await chamar(NEST, 'GET', '/notifications/unread-count', { sub: DONO }),
    await chamar(RUST, 'GET', '/notifications/unread-count', { sub: DONO }),
  );

  // Notificação de outra pessoa: o Nest devolve `count: 0`, e não 404.
  compararResposta(
    'PATCH /notifications/:id/read de outra pessoa',
    await chamar(NEST, 'PATCH', `/notifications/${AVISO_DA_FUNCIONARIA}/read`, { sub: DONO }),
    await chamar(RUST, 'PATCH', `/notifications/${AVISO_DA_FUNCIONARIA}/read`, { sub: DONO }),
  );
  compararResposta(
    'PATCH /notifications/:id/read',
    await chamar(NEST, 'PATCH', `/notifications/${AVISO_DONO}/read`, { sub: DONO }),
    await chamar(RUST, 'PATCH', `/notifications/${AVISO_DONO}/read`, { sub: DONO }),
  );
  compararResposta(
    'PATCH /notifications/read-all',
    await chamar(NEST, 'PATCH', '/notifications/read-all', { sub: DONO }),
    await chamar(RUST, 'PATCH', '/notifications/read-all', { sub: DONO }),
  );
  compararResposta(
    'GET /notifications/unread-count depois de ler tudo',
    await chamar(NEST, 'GET', '/notifications/unread-count', { sub: DONO }),
    await chamar(RUST, 'GET', '/notifications/unread-count', { sub: DONO }),
  );
  compararResposta(
    'GET /notifications da employee continua com uma não lida',
    await chamar(NEST, 'GET', '/notifications/unread-count', { sub: FUNCIONARIA }),
    await chamar(RUST, 'GET', '/notifications/unread-count', { sub: FUNCIONARIA }),
  );

  console.log('\nAuth');

  const SENHA = 'Contrato@123';

  // `/me` com o token que as duas APIs aceitam: o caminho do token ponta a ponta.
  for (const [sub, papel] of Object.entries(PAPEIS)) {
    compararResposta(
      `GET /auth/me como ${papel}`,
      await chamar(NEST, 'GET', '/auth/me', { sub }),
      await chamar(RUST, 'GET', '/auth/me', { sub }),
    );
  }

  const loginNest = await chamar(NEST, 'POST', '/auth/login', {
    sub: MANAGER,
    corpo: { email: 'manager@contrato.local', password: SENHA },
  });
  comparar('POST /auth/login (status)', loginNest.status, 200);
  comparar(
    'POST /auth/login (campos do usuário)',
    Object.keys(loginNest.json?.data?.user ?? {}).sort(),
    [
      'avatarGradient',
      'avatarUrl',
      'dept',
      'email',
      'id',
      'initials',
      'name',
      'roleName',
    ].sort(),
  );

  // O refresh do Nest tem que funcionar antes do login do Rust, que sobrescreve o
  // campo único `refreshToken` da conta.
  const refreshNest = await chamar(NEST, 'POST', '/auth/refresh', {
    corpo: { refreshToken: loginNest.json?.data?.refreshToken },
  });
  comparar('POST /auth/refresh do NestJS', refreshNest.status, 200);
  comparar(
    'POST /auth/refresh do NestJS devolve um accessToken',
    typeof refreshNest.json?.data?.accessToken,
    'string',
  );

  // §8.4 do #20: o refresh que uma API emitiu vale na outra. Nenhuma das duas gira o
  // token no refresh, então o mesmo valor serve até o próximo login trocar a coluna.
  const refreshCruzadoNoRust = await chamar(RUST, 'POST', '/auth/refresh', {
    corpo: { refreshToken: loginNest.json?.data?.refreshToken },
  });
  comparar(
    'POST /auth/refresh do Rust aceita o refresh emitido pelo NestJS',
    refreshCruzadoNoRust.status,
    200,
  );

  // Antes do login do Rust: ele troca o hash bcrypt semeado por Argon2id, e a
  // comparação de senha errada tem que ver a mesma linha dos dois lados.
  compararResposta(
    'POST /auth/login com senha errada',
    await chamar(NEST, 'POST', '/auth/login', {
      corpo: { email: 'manager@contrato.local', password: 'SenhaErrada@1' },
    }),
    await chamar(RUST, 'POST', '/auth/login', {
      corpo: { email: 'manager@contrato.local', password: 'SenhaErrada@1' },
    }),
  );
  compararResposta(
    'POST /auth/login com email que não existe',
    await chamar(NEST, 'POST', '/auth/login', {
      corpo: { email: 'ninguem@contrato.local', password: SENHA },
    }),
    await chamar(RUST, 'POST', '/auth/login', {
      corpo: { email: 'ninguem@contrato.local', password: SENHA },
    }),
  );

  const loginRust = await chamar(RUST, 'POST', '/auth/login', {
    corpo: { email: 'manager@contrato.local', password: SENHA },
  });
  comparar('POST /auth/login do Rust (status)', loginRust.status, 200);
  comparar(
    'POST /auth/login: o usuário devolvido é o mesmo',
    loginNest.json?.data?.user?.id,
    loginRust.json?.data?.user?.id,
  );

  const refreshCruzadoNoNest = await chamar(NEST, 'POST', '/auth/refresh', {
    corpo: { refreshToken: loginRust.json?.data?.refreshToken },
  });
  comparar(
    'POST /auth/refresh do NestJS aceita o refresh emitido pelo Rust',
    refreshCruzadoNoNest.status,
    200,
  );

  const refreshRust = await chamar(RUST, 'POST', '/auth/refresh', {
    corpo: { refreshToken: loginRust.json?.data?.refreshToken },
  });
  comparar('POST /auth/refresh do Rust', refreshRust.status, 200);
  comparar(
    'POST /auth/refresh do Rust devolve um accessToken',
    typeof refreshRust.json?.data?.accessToken,
    'string',
  );

  // Sessões por dispositivo: lista, encerrar uma e id que não existe. As duas APIs leem
  // as mesmas linhas do seed, então navegador, sistema e IP têm que bater.
  //
  // Encerrar é destrutivo: chamar as duas no MESMO id não compara nada — a primeira
  // apaga a linha e a segunda responde 404. Cada API encerra a sua (o seed tem duas) e
  // o contrato compara o resultado.
  const SESSAO_DO_NEST = 'bbbb1111-1111-4111-8111-bbbb11111111';
  const SESSAO_DO_RUST = 'bbbb2222-2222-4222-8222-bbbb22222222';
  const dispositivos = (resposta) =>
    (resposta.json?.data ?? []).map((sessao) => ({
      id: sessao.id,
      browser: sessao.browser,
      os: sessao.os,
      ip: sessao.ip,
      current: sessao.current,
    }));
  const ids = (resposta) => dispositivos(resposta).map((sessao) => sessao.id);

  const sessoesNest = await chamar(NEST, 'GET', '/auth/sessions', { sub: MANAGER });
  const sessoesRust = await chamar(RUST, 'GET', '/auth/sessions', { sub: MANAGER });

  comparar('GET /auth/sessions (status)', sessoesNest.status, sessoesRust.status);
  comparar('GET /auth/sessions (dispositivos)', dispositivos(sessoesNest), dispositivos(sessoesRust));
  comparar(
    'GET /auth/sessions (lastUsed em ISO nas duas)',
    (sessoesNest.json?.data ?? []).every((sessao) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(sessao.lastUsed)),
    (sessoesRust.json?.data ?? []).every((sessao) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(sessao.lastUsed)),
  );
  // O login do próprio contrato abre sessão, então a lista pode ter mais que as duas do
  // seed: o que importa é que as duas do seed estão lá nas duas APIs.
  comparar(
    'GET /auth/sessions (as duas do seed estão nas duas)',
    [SESSAO_DO_NEST, SESSAO_DO_RUST].every((id) => ids(sessoesNest).includes(id)),
    [SESSAO_DO_NEST, SESSAO_DO_RUST].every((id) => ids(sessoesRust).includes(id)),
  );

  const apagadaNest = await chamar(NEST, 'DELETE', `/auth/sessions/${SESSAO_DO_NEST}`, { sub: MANAGER });
  const apagadaRust = await chamar(RUST, 'DELETE', `/auth/sessions/${SESSAO_DO_RUST}`, { sub: MANAGER });
  comparar(
    'DELETE /auth/sessions/:id de um dispositivo (200 nas duas)',
    [apagadaNest.status, apagadaRust.status],
    [200, 200],
  );
  comparar(
    'DELETE /auth/sessions/:id de um dispositivo (mesma mensagem)',
    apagadaNest.json?.data?.message,
    apagadaRust.json?.data?.message,
  );

  compararResposta(
    'DELETE /auth/sessions/:id que não existe',
    await chamar(NEST, 'DELETE', '/auth/sessions/bbbb9999-9999-4999-8999-bbbb99999999', { sub: MANAGER }),
    await chamar(RUST, 'DELETE', '/auth/sessions/bbbb9999-9999-4999-8999-bbbb99999999', { sub: MANAGER }),
  );

  const sessoesDepoisNest = await chamar(NEST, 'GET', '/auth/sessions', { sub: MANAGER });
  const sessoesDepoisRust = await chamar(RUST, 'GET', '/auth/sessions', { sub: MANAGER });
  comparar(
    'GET /auth/sessions (a lista encolheu uma nas duas)',
    dispositivos(sessoesNest).length - dispositivos(sessoesDepoisNest).length,
    dispositivos(sessoesRust).length - dispositivos(sessoesDepoisRust).length,
  );
  comparar(
    'GET /auth/sessions (a encerrada saiu das duas)',
    [ids(sessoesDepoisNest).includes(SESSAO_DO_NEST), ids(sessoesDepoisRust).includes(SESSAO_DO_RUST)],
    [false, false],
  );

  compararResposta(
    'DELETE /auth/sessions/all',
    await chamar(NEST, 'DELETE', '/auth/sessions/all', { sub: ADMIN }),
    await chamar(RUST, 'DELETE', '/auth/sessions/all', { sub: ADMIN }),
  );
  compararResposta(
    'POST /auth/logout',
    await chamar(NEST, 'POST', '/auth/logout', { sub: ADMIN }),
    await chamar(RUST, 'POST', '/auth/logout', { sub: ADMIN }),
  );

  // O campo do schema é `token`, e o corpo do erro é o item 18 (lista no Nest,
  // mensagem única no Rust): aqui o contrato é o status.
  const habilitaNest = await chamar(NEST, 'POST', '/auth/2fa/enable', {
    sub: FUNCIONARIA,
    corpo: { token: '123456' },
  });
  const habilitaRust = await chamar(RUST, 'POST', '/auth/2fa/enable', {
    sub: FUNCIONARIA,
    corpo: { token: '123456' },
  });
  comparar('POST /auth/2fa/enable sem setup (status)', habilitaNest.status, habilitaRust.status);

  const desabilitaNest = await chamar(NEST, 'POST', '/auth/2fa/disable', {
    sub: FUNCIONARIA,
    corpo: { token: '123456' },
  });
  const desabilitaRust = await chamar(RUST, 'POST', '/auth/2fa/disable', {
    sub: FUNCIONARIA,
    corpo: { token: '123456' },
  });
  comparar('POST /auth/2fa/disable sem 2FA (status)', desabilitaNest.status, desabilitaRust.status);

  compararResposta(
    'PATCH /auth/change-password com senha atual errada',
    await chamar(NEST, 'PATCH', '/auth/change-password', {
      sub: FUNCIONARIA,
      corpo: { currentPassword: 'Errada@123', newPassword: 'Outra@456' },
    }),
    await chamar(RUST, 'PATCH', '/auth/change-password', {
      sub: FUNCIONARIA,
      corpo: { currentPassword: 'Errada@123', newPassword: 'Outra@456' },
    }),
  );
  // Cada API troca a senha de uma pessoa diferente: a troca consome a senha atual, e
  // as duas escrevem na mesma conta. O Nest fica na employee e o Rust no manager porque
  // o login do Rust já trocou o hash do manager por Argon2id, e o bcryptjs do Nest não
  // confere Argon2id: quem passou pelo login em Rust só confere no Rust.
  compararResposta(
    'PATCH /auth/change-password',
    await chamar(NEST, 'PATCH', '/auth/change-password', {
      sub: FUNCIONARIA,
      corpo: { currentPassword: SENHA, newPassword: 'Outra@456' },
    }),
    await chamar(RUST, 'PATCH', '/auth/change-password', {
      sub: MANAGER,
      corpo: { currentPassword: SENHA, newPassword: 'Outra@456' },
    }),
  );

  console.log('\nDivergências registradas (o doc diz que são de propósito)');
  // Item 15 resolvido: os dois respondem 404 para OKR que não existe.
  const removeOkrAusenteNest = await chamar(NEST, 'DELETE', '/okr/00000000-0000-4000-8000-0000000000aa', { sub: DONO });
  const removeOkrAusenteRust = await chamar(RUST, 'DELETE', '/okr/00000000-0000-4000-8000-0000000000aa', { sub: DONO });
  comparar('DELETE /okr/:id que nao existe no NestJS é 404', removeOkrAusenteNest.status, 404);
  comparar('DELETE /okr/:id que nao existe no Rust é 404', removeOkrAusenteRust.status, 404);
  // `page` que não é inteiro é erro do cliente: as duas APIs respondem 400 com a
  // mesma frase (era `200` com a página 1 no Nest, que engolia o pedido).
  const paginaInvalidaNest = await chamar(NEST, 'GET', '/tasks?page=abc');
  const paginaInvalidaRust = await chamar(RUST, 'GET', '/tasks?page=abc');
  comparar('?page=abc no NestJS é 400', paginaInvalidaNest.status, 400);
  comparar('?page=abc no Rust é 400', paginaInvalidaRust.status, 400);
  comparar(
    '?page=abc com a mesma mensagem nas duas',
    paginaInvalidaNest.json?.message,
    paginaInvalidaRust.json?.message,
  );

  // O zod que roda dentro do serviço (tarefas, calendário, feedback) não é `HttpException`:
  // o filtro do Nest traduz o `ZodError` em `400`, como o Rust. O texto ainda difere
  // (o zod 4 escreve outra frase para a mesma regra) e por isso o contrato compara o
  // status e a forma da mensagem, não o texto — item 18 do doc.
  const relatoInvalidoNest = await chamar(NEST, 'POST', '/feedback', {
    sub: FUNCIONARIA,
    corpo: { title: 'ab', description: 'curto', type: 'bug_report' },
  });
  const relatoInvalidoRust = await chamar(RUST, 'POST', '/feedback', {
    sub: FUNCIONARIA,
    corpo: { title: 'ab', description: 'curto', type: 'bug_report' },
  });
  comparar('POST /feedback fora do schema no NestJS é 400', relatoInvalidoNest.status, 400);
  comparar('POST /feedback fora do schema no Rust é 400', relatoInvalidoRust.status, 400);
  comparar(
    'POST /feedback fora do schema: mensagem em texto nas duas',
    typeof relatoInvalidoNest.json?.message,
    typeof relatoInvalidoRust.json?.message,
  );

  const corpoInvalidoNest = await chamar(NEST, 'POST', '/tasks', {
    corpo: { title: 'x', assigneeIds: [] },
  });
  const corpoInvalidoRust = await chamar(RUST, 'POST', '/tasks', {
    corpo: { title: 'x', assigneeIds: [] },
  });
  comparar('corpo inválido de tarefa no NestJS é 400', corpoInvalidoNest.status, 400);
  comparar('corpo inválido de tarefa no Rust é 400', corpoInvalidoRust.status, 400);
  comparar(
    'corpo inválido de tarefa: mensagem em texto nas duas',
    typeof corpoInvalidoNest.json?.message,
    typeof corpoInvalidoRust.json?.message,
  );

  const eventoInvalidoNest = await chamar(NEST, 'POST', '/calendar/events', {
    sub: DONO,
    corpo: { title: '', date: '31/12/2026' },
  });
  const eventoInvalidoRust = await chamar(RUST, 'POST', '/calendar/events', {
    sub: DONO,
    corpo: { title: '', date: '31/12/2026' },
  });
  comparar('POST /calendar/events fora do schema no NestJS é 400', eventoInvalidoNest.status, 400);
  comparar('POST /calendar/events fora do schema no Rust é 400', eventoInvalidoRust.status, 400);

  // #631: o id de requisição vai e volta igual nas duas APIs — cabeçalho da resposta e
  // `requestId` no corpo de erro. Id curto demais é descartado e cada API gera o seu.
  const idDoTeste = 'contrato-abc-123';
  const ecoNest = await chamar(NEST, 'GET', '/users/00000000-0000-4000-8000-0000000000aa', {
    sub: DONO,
    requestId: idDoTeste,
  });
  const ecoRust = await chamar(RUST, 'GET', '/users/00000000-0000-4000-8000-0000000000aa', {
    sub: DONO,
    requestId: idDoTeste,
  });
  comparar('x-request-id no cabecalho (Nest)', ecoNest.headers.get('x-request-id'), idDoTeste);
  comparar('x-request-id no cabecalho (Rust)', ecoRust.headers.get('x-request-id'), idDoTeste);
  comparar('requestId no corpo de erro (Nest)', ecoNest.json?.requestId, idDoTeste);
  comparar('requestId no corpo de erro (Rust)', ecoRust.json?.requestId, idDoTeste);

  const curtoNest = await chamar(NEST, 'GET', '/users/00000000-0000-4000-8000-0000000000aa', {
    sub: DONO,
    requestId: 'curto',
  });
  const curtoRust = await chamar(RUST, 'GET', '/users/00000000-0000-4000-8000-0000000000aa', {
    sub: DONO,
    requestId: 'curto',
  });
  comparar('id curto descartado (Nest)', curtoNest.headers.get('x-request-id') === 'curto', false);
  comparar('id curto descartado (Rust)', curtoRust.headers.get('x-request-id') === 'curto', false);

  // ── Estatísticas: o painel agregado da home ──────────────────────────────────
  //
  // Sete contadores que saem de mensagens, tarefas, notificações e pessoas. É a
  // rota que a home abre primeiro, e um contador discordando entre as duas APIs
  // aparece como número errado na tela.
  compararResposta(
    'GET /stats',
    await chamar(NEST, 'GET', '/stats', { sub: DONO }),
    await chamar(RUST, 'GET', '/stats', { sub: DONO }),
  );
  comparar(
    'GET /stats sem sessao',
    (await chamar(NEST, 'GET', '/stats', {})).status,
    (await chamar(RUST, 'GET', '/stats', {})).status,
  );

  // ── Time: os membros, os contadores, os comentários da pessoa e a presença ───
  //
  // O time é a mesma pessoa que o RH enxerga, sem dado de RH. O cargo vira rótulo
  // e cor pelo `ROLE_META`, e é aí que as duas APIs podem divergir sem que o teste
  // de nenhuma delas reclame.
  compararResposta(
    'GET /team',
    await chamar(NEST, 'GET', '/team', { sub: DONO }),
    await chamar(RUST, 'GET', '/team', { sub: DONO }),
  );
  compararResposta(
    'GET /team/stats',
    await chamar(NEST, 'GET', '/team/stats', { sub: DONO }),
    await chamar(RUST, 'GET', '/team/stats', { sub: DONO }),
  );

  const comentarioNest = await chamar(NEST, 'POST', `/team/${DONO}/comments`, {
    sub: FUNCIONARIA,
    corpo: { body: '  Combinado para segunda.  ' },
  });
  const comentarioRust = await chamar(RUST, 'POST', `/team/${DONO}/comments`, {
    sub: FUNCIONARIA,
    corpo: { body: '  Combinado para segunda.  ' },
  });
  comparar('POST /team/:id/comments (status)', comentarioNest.status, comentarioRust.status);
  comparar(
    'POST /team/:id/comments (corpo gravado)',
    semInstaveis(comentarioNest.json?.data),
    semInstaveis(comentarioRust.json?.data),
  );
  comparar(
    'POST /team/:id/comments (texto sem espaços nas pontas)',
    [comentarioNest.json?.data?.body, comentarioRust.json?.data?.body],
    ['Combinado para segunda.', 'Combinado para segunda.'],
  );

  compararResposta(
    'GET /team/:id/comments',
    await chamar(NEST, 'GET', `/team/${DONO}/comments`, { sub: DONO }),
    await chamar(RUST, 'GET', `/team/${DONO}/comments`, { sub: DONO }),
  );
  compararResposta(
    'GET /team/:id/comments de quem nao existe',
    await chamar(NEST, 'GET', '/team/00000000-0000-4000-8000-0000000000ab/comments', { sub: DONO }),
    await chamar(RUST, 'GET', '/team/00000000-0000-4000-8000-0000000000ab/comments', { sub: DONO }),
  );
  comparar(
    'POST /team/:id/comments vazio (status)',
    (await chamar(NEST, 'POST', `/team/${DONO}/comments`, { sub: DONO, corpo: { body: '   ' } }))
      .status,
    (await chamar(RUST, 'POST', `/team/${DONO}/comments`, { sub: DONO, corpo: { body: '   ' } }))
      .status,
  );

  comparar(
    'PATCH /team/status (status)',
    (await chamar(NEST, 'PATCH', '/team/status', { sub: DONO, corpo: { status: 'away' } })).status,
    (await chamar(RUST, 'PATCH', '/team/status', { sub: DONO, corpo: { status: 'away' } })).status,
  );
  comparar(
    'PATCH /team/status com status fora da lista',
    (await chamar(NEST, 'PATCH', '/team/status', { sub: DONO, corpo: { status: 'invisible' } }))
      .status,
    (await chamar(RUST, 'PATCH', '/team/status', { sub: DONO, corpo: { status: 'invisible' } }))
      .status,
  );

  console.log(`\ncontrato: ${checks} comparações, ${failures.length} falha(s)`);
  if (failures.length > 0) process.exit(1);
}

await main();
