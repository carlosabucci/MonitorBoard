/**
 * O que dá para provar do `aws-local.mjs` sem o emulador no ar (#834): as URLs e
 * os corpos do protocolo de query. O teste de verdade — criar bucket, publicar e
 * ler a mensagem — roda quando o MiniStack está de pé e é pulado quando não está,
 * em vez de falhar numa máquina sem Docker.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BUCKET,
  corpoCriarFila,
  corpoEnviarMensagem,
  corpoReceberMensagem,
  ENDPOINT,
  emuladorNoAr,
  enviarMensagem,
  FILA,
  receberMensagens,
  urlDaFila,
} from "./aws-local.mjs";

test("a URL da fila segue o formato do SQS", () => {
  assert.equal(urlDaFila("minha-fila", "000000000000"), `${ENDPOINT}/000000000000/minha-fila`);
});

test("o CreateQueue manda o nome da fila", () => {
  const corpo = new URLSearchParams(corpoCriarFila("minha-fila"));
  assert.equal(corpo.get("Action"), "CreateQueue");
  assert.equal(corpo.get("QueueName"), "minha-fila");
});

test("o SendMessage manda a URL da fila e o corpo", () => {
  const corpo = new URLSearchParams(corpoEnviarMensagem("oi", urlDaFila("fila", "1")));
  assert.equal(corpo.get("Action"), "SendMessage");
  assert.equal(corpo.get("QueueUrl"), `${ENDPOINT}/1/fila`);
  assert.equal(corpo.get("MessageBody"), "oi");
});

test("o ReceiveMessage espera um pouco em vez de voltar vazio na hora", () => {
  const corpo = new URLSearchParams(corpoReceberMensagem(urlDaFila("fila", "1"), 3));
  assert.equal(corpo.get("Action"), "ReceiveMessage");
  assert.equal(corpo.get("MaxNumberOfMessages"), "3");
  assert.equal(corpo.get("WaitTimeSeconds"), "1");
});

test("os nomes padrão são os que o .env.example usa", () => {
  assert.equal(BUCKET, "monitorboard-dev");
  assert.equal(FILA, "monitorboard-mail");
});

test("ida e volta pela fila, quando o MiniStack está no ar", async (t) => {
  if (!(await emuladorNoAr())) {
    t.skip(`MiniStack não respondeu em ${ENDPOINT}`);
    return;
  }
  const corpo = `teste-${Date.now()}`;
  await enviarMensagem(corpo);
  const recebidas = await receberMensagens();
  assert.ok(
    recebidas.includes(corpo),
    `a mensagem enviada não voltou da fila (recebi ${JSON.stringify(recebidas)})`,
  );
});
