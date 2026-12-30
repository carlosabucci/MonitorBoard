#!/usr/bin/env node
/**
 * Os recursos da AWS que o backend usa, no emulador local (#834).
 *
 * O backend vai falar com S3 (anexos), SQS (trabalho assíncrono) e Lambda (o
 * mailer). Em produção são três serviços; na máquina de quem desenvolve é um
 * container só — o MiniStack, que responde S3, SQS e Lambda na mesma porta e
 * aceita qualquer credencial (a assinatura só é conferida com `AUTH=true`).
 *
 * Este script cria o que precisa existir para o backend subir: um bucket e uma
 * fila. Rodar duas vezes não duplica nada — criar bucket e fila é idempotente
 * do lado do serviço, e o script confere antes de reclamar.
 *
 * Uso:
 *   node scripts/aws-local.mjs              # cria bucket e fila
 *   node scripts/aws-local.mjs --verificar  # só diz o que existe
 *   node scripts/aws-local.mjs --limpar     # apaga o que este script criou
 *   node scripts/aws-local.mjs --lambda mailer.zip   # sobe um Lambda, quando houver o pacote
 *
 * Por que não usa o SDK da AWS: uma dependência a mais no repositório só para
 * criar um bucket não se paga. O protocolo de query do SQS e o PUT do S3 são
 * HTTP simples, e o Node 22 já tem `fetch`.
 */

/** Onde o emulador atende. É a mesma variável que o backend lê em dev. */
export const ENDPOINT = (process.env.AWS_ENDPOINT_URL ?? "http://localhost:4566").replace(
  /\/+$/u,
  "",
);
export const REGIAO = process.env.AWS_REGION ?? "us-east-1";
export const BUCKET = process.env.S3_BUCKET ?? "monitorboard-dev";
export const FILA = process.env.SQS_QUEUE ?? "monitorboard-mail";

/** Nome do recurso como o log e o runbook chamam. */
export const RECURSOS = { bucket: BUCKET, fila: FILA };

/**
 * A URL da fila no emulador.
 *
 * O SQS devolve a URL na criação; antes disso ela é previsível: `/<conta>/<nome>`
 * com a conta padrão do MiniStack (os 12 dígitos da chave de acesso, `000000000000`
 * quando não há chave).
 */
export function urlDaFila(nome = FILA, conta = process.env.AWS_ACCOUNT_ID ?? "000000000000") {
  return `${ENDPOINT}/${conta}/${nome}`;
}

/** O corpo do `CreateQueue`, no protocolo de query do SQS. */
export function corpoCriarFila(nome = FILA) {
  return new URLSearchParams({ Action: "CreateQueue", QueueName: nome }).toString();
}

/** O corpo de `SendMessage` / `ReceiveMessage`, para o teste e para o runbook. */
export function corpoEnviarMensagem(corpo, url = urlDaFila()) {
  return new URLSearchParams({
    Action: "SendMessage",
    QueueUrl: url,
    MessageBody: corpo,
  }).toString();
}

export function corpoReceberMensagem(url = urlDaFila(), maximo = 1) {
  return new URLSearchParams({
    Action: "ReceiveMessage",
    QueueUrl: url,
    MaxNumberOfMessages: String(maximo),
    WaitTimeSeconds: "1",
  }).toString();
}

async function pedir(caminho, opcoes = {}) {
  const resposta = await fetch(`${ENDPOINT}${caminho}`, {
    ...opcoes,
    headers: { "Content-Type": "application/x-www-form-urlencoded", ...(opcoes.headers ?? {}) },
  });
  return resposta;
}

/** O emulador está de pé? Endpoint errado e container parado dão o mesmo erro. */
export async function emuladorNoAr() {
  try {
    const resposta = await fetch(`${ENDPOINT}/_ministack/health`, {
      signal: AbortSignal.timeout(2000),
    });
    return resposta.ok;
  } catch {
    return false;
  }
}

export async function bucketExiste(nome = BUCKET) {
  const resposta = await pedir(`/${nome}`, { method: "HEAD" });
  return resposta.status === 200;
}

export async function criarBucket(nome = BUCKET) {
  const resposta = await pedir(`/${nome}`, { method: "PUT" });
  // 409 = já existe e é desta conta. Não é erro: o script é idempotente.
  if (!resposta.ok && resposta.status !== 409) {
    throw new Error(`criar o bucket ${nome} falhou com ${resposta.status}`);
  }
  return resposta.status === 200;
}

export async function criarFila(nome = FILA) {
  const resposta = await pedir("/", { method: "POST", body: corpoCriarFila(nome) });
  if (!resposta.ok) throw new Error(`criar a fila ${nome} falhou com ${resposta.status}`);
  return urlDaFila(nome);
}

export async function enviarMensagem(corpo, url = urlDaFila()) {
  const resposta = await pedir("/", { method: "POST", body: corpoEnviarMensagem(corpo, url) });
  if (!resposta.ok) throw new Error(`enviar mensagem falhou com ${resposta.status}`);
  return resposta.text();
}

/** Devolve a lista de mensagens (vazia quando a fila está vazia). */
export async function receberMensagens(url = urlDaFila(), maximo = 1) {
  const resposta = await pedir("/", { method: "POST", body: corpoReceberMensagem(url, maximo) });
  if (!resposta.ok) throw new Error(`receber mensagem falhou com ${resposta.status}`);
  const texto = await resposta.text();
  // O protocolo de query responde XML; o corpo da mensagem é o que interessa.
  return [...texto.matchAll(/<Body>([\s\S]*?)<\/Body>/gu)].map((achado) => achado[1]);
}

export async function limpar() {
  const saida = {};
  const fila = await pedir("/", {
    method: "POST",
    body: new URLSearchParams({ Action: "DeleteQueue", QueueUrl: urlDaFila() }).toString(),
  });
  saida.fila = fila.ok;
  const bucket = await pedir(`/${BUCKET}`, { method: "DELETE" });
  saida.bucket = bucket.ok;
  return saida;
}

async function principal() {
  const argv = process.argv.slice(2);
  const tem = (nome) => argv.includes(`--${nome}`);
  const valor = (nome) => {
    const i = argv.indexOf(`--${nome}`);
    return i >= 0 ? argv[i + 1] : null;
  };

  if (!(await emuladorNoAr())) {
    console.error(
      `o MiniStack não respondeu em ${ENDPOINT}.\n` +
        "Suba o ambiente com `docker compose -f server/compose.yml --profile dev up -d ministack`.",
    );
    process.exit(1);
  }

  if (tem("limpar")) {
    const saida = await limpar();
    console.log(
      `limpo: fila ${saida.fila ? "removida" : "não existia"}, bucket ${saida.bucket ? "removido" : "não existia"}`,
    );
    return;
  }

  if (tem("verificar")) {
    console.log(`bucket ${BUCKET}: ${(await bucketExiste()) ? "existe" : "não existe"}`);
    console.log(`fila ${FILA}: ${urlDaFila()}`);
    return;
  }

  const criado = await criarBucket();
  console.log(`bucket ${BUCKET}: ${criado ? "criado" : "já existia"}`);
  const url = await criarFila();
  console.log(`fila ${FILA}: ${url}`);

  const zip = valor("lambda");
  if (zip) {
    console.error(
      `--lambda ${zip}: subir função ainda não é possível — o mailer é um binário local, ` +
        "não um handler de Lambda (veja server/backend/lambdas/mailer/README.md e a #20).",
    );
    process.exitCode = 1;
    return;
  }
  console.log("pronto. O backend aponta para cá com AWS_ENDPOINT_URL no .env (veja .env.example).");
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop())) principal();
