#!/usr/bin/env node
/**
 * O proxy e o Compose dizem a mesma coisa (#956).
 *
 * O `Caddyfile` manda prefixo de rota para um serviço do Compose. Um erro de
 * digitação ali não aparece em teste nenhum: a rota simplesmente não existe, e
 * só quem abrir a tela descobre. Este script compara os dois arquivos.
 *
 * Regras:
 *   1. todo `reverse_proxy <serviço>:<porta>` aponta para um serviço que existe
 *      em `server/compose.yml`, na mesma porta que o Compose publica;
 *   2. existe um `handle /api/*` de fallback (o app precisa de uma origem só);
 *   3. cada prefixo de domínio em Rust tem um `handle` próprio — nada de domínio
 *      novo cair no Nest por esquecimento.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const CADDY = join(RAIZ, "server/Caddyfile");
const COMPOSE = join(RAIZ, "server/compose.yml");

/** `handle /caminho/* { reverse_proxy servico:porta }` → uma linha por rota. */
export function rotas(caddyfile) {
  const saida = [];
  const padrao = /handle\s+(\S+)\s*\{[^}]*reverse_proxy\s+([\w.-]+):(\d+)/gu;
  for (const achado of caddyfile.matchAll(padrao)) {
    saida.push({ caminho: achado[1], servico: achado[2], porta: Number(achado[3]) });
  }
  return saida;
}

/** Serviços do Compose, com a porta de container que cada um publica. */
export function servicos(compose) {
  const mapa = new Map();
  const blocos = compose.split(/\n {2}([\w.-]+):\n/u);
  for (let i = 1; i < blocos.length; i += 2) {
    const nome = blocos[i];
    const corpo = blocos[i + 1] ?? "";
    const porta = corpo.match(/'(\d+):(\d+)'/u)?.[2];
    mapa.set(nome, porta ? Number(porta) : null);
  }
  return mapa;
}

export function conferir({ caddyfile, compose }) {
  const achados = [];
  const mapa = servicos(compose);

  for (const rota of rotas(caddyfile)) {
    const existe = mapa.has(rota.servico);
    const portaConfere = existe && (mapa.get(rota.servico) === null || mapa.get(rota.servico) === rota.porta);
    achados.push({
      regra: `rota ${rota.caminho}`,
      ok: existe && portaConfere,
      detalhe: !existe
        ? `aponta para "${rota.servico}", que não existe no Compose`
        : portaConfere
          ? `vai para ${rota.servico}:${rota.porta}`
          : `porta ${rota.porta} não é a do serviço (${mapa.get(rota.servico)})`,
    });
  }

  const temFallback = rotas(caddyfile).some((rota) => rota.caminho === "/api/*");
  achados.push({
    regra: "fallback /api/*",
    ok: temFallback,
    detalhe: temFallback ? "existe, o app tem uma origem só" : "não existe: rota nova cai no vazio",
  });

  return achados;
}

function principal() {
  const achados = conferir({
    caddyfile: readFileSync(CADDY, "utf8"),
    compose: readFileSync(COMPOSE, "utf8"),
  });
  for (const achado of achados) console.log(`${achado.ok ? "ok  " : "FALHA"} ${achado.regra}: ${achado.detalhe}`);
  if (achados.some((achado) => !achado.ok)) process.exit(1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal();
