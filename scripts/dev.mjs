#!/usr/bin/env node
/**
 * Sobe o ambiente local inteiro (#833).
 *
 * O que ele faz além de chamar o Compose:
 * 1. cria `server/nest-api/.env` a partir do `.env.example` quando não existe —
 *    é o passo que faz "máquina nova" funcionar sem ninguém adivinhar variável;
 * 2. espera os `healthcheck` ficarem saudáveis (`--wait`), em vez de imprimir
 *    URL de um serviço que ainda não responde;
 * 3. diz onde olhar quando algo não subiu.
 *
 * Uso:
 *   npm run ambiente            # sobe tudo (perfil dev)
 *   npm run ambiente -- --infra # sobe só banco e cache
 *   npm run ambiente -- --derrubar
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), "..");
const COMPOSE = join(RAIZ, "server/compose.yml");
const ENV = join(RAIZ, "server/nest-api/.env");
const EXEMPLO = join(RAIZ, "server/nest-api/.env.example");

const argumentos = process.argv.slice(2);

/** Roda o Compose herdando o terminal, para o log aparecer como se fosse à mão. */
function compose(args) {
  execFileSync("docker", ["compose", "-f", COMPOSE, ...args], { stdio: "inherit", cwd: RAIZ });
}

function exigirDocker() {
  try {
    execFileSync("docker", ["compose", "version"], { stdio: "ignore" });
  } catch {
    console.error(
      "Docker com o plugin `compose` não encontrado.\n" +
        "Instale o Docker Desktop (Windows/macOS) ou docker + docker-compose-plugin (Linux).",
    );
    process.exit(1);
  }
}

/**
 * Chaves que a API recusa em branco (validação de ambiente) ou que vêm com
 * placeholder no exemplo. Sem isto, "máquina nova" sobe o banco e a API morre na
 * primeira validação — que é justamente o que o comando único existe para evitar.
 */
export const SEGREDOS_DE_DESENVOLVIMENTO = [
  "JWT_SECRET",
  "JWT_REFRESH_SECRET",
  "UPDATER_SECRET",
  "TOTP_ENC_KEY",
  "COMPANY_INVITE_CODE",
];

/** Troca valor vazio ou placeholder por um valor aleatório de desenvolvimento. */
export function preencherSegredos(texto, gerar = (bytes) => randomBytes(bytes).toString("base64url")) {
  let saida = texto;
  for (const chave of SEGREDOS_DE_DESENVOLVIMENTO) {
    const linha = new RegExp(`^${chave}=.*$`, "m");
    const atual = saida.match(linha)?.[0] ?? `${chave}=`;
    const valor = atual.slice(chave.length + 1).trim();
    const precisa = valor === "" || valor.startsWith("troque-por");
    if (precisa) saida = saida.replace(linha, `${chave}=${gerar(48)}`);
  }
  return saida;
}

function garantirEnv() {
  if (existsSync(ENV)) return;
  copyFileSync(EXEMPLO, ENV);
  writeFileSync(ENV, preencherSegredos(readFileSync(ENV, "utf8")));
  console.log(
    "criei server/nest-api/.env a partir do .env.example, com segredos de\n" +
      "desenvolvimento gerados na hora. Eles servem para rodar local — não use em produção.",
  );
}

function principal() {
  exigirDocker();
  garantirEnv();

  if (argumentos.includes("--derrubar")) {
    compose(["down", "--remove-orphans"]);
    return;
  }

  const infra = argumentos.includes("--infra");
  const perfil = infra ? [] : ["--profile", "dev"];

  // A migração é um serviço **one-shot**: ele roda e sai. O `up --wait` espera
  // todo serviço ficar saudável ou sair com zero, e em algumas versões do
  // Compose o container que já terminou conta como "não saudável" — o comando
  // falhava com tudo certo (#901). Por isso a ordem aqui é explícita:
  //
  //   1. sobe a infraestrutura e espera os `healthcheck` (é o que o `--wait`
  //      faz bem: serviço de longa duração);
  //   2. roda a migração com `run --rm`, cujo código de saída é o sinal de
  //      verdade — sem depender de como o Compose interpreta o one-shot;
  //   3. sobe o resto com `--no-deps`: as dependências já estão no ar (a
  //      migração inclusive), e o `--wait` fica só com quem tem `healthcheck`.
  const INFRA = ["postgres", "redis"];
  const RESTO = ["ministack", "api", "web", "backend-rust", "caddy"];

  try {
    compose([...perfil, "up", "-d", "--wait", ...INFRA]);
    if (!infra) {
      compose([...perfil, "run", "--rm", "migrate"]);
      compose([...perfil, "up", "-d", "--wait", "--no-deps", ...RESTO]);
    }
  } catch {
    console.error(
      "\nalgo não ficou saudável (ou a migração falhou). O log de cada serviço:\n" +
        "  docker compose -f server/compose.yml logs --tail 80\n" +
        "  docker compose -f server/compose.yml ps\n",
    );
    process.exit(1);
  }

  console.log(
    infra
      ? "\nbanco em localhost:5432, cache em localhost:6379."
      : "\nUI:    http://localhost:1573\n" +
          "API:   http://localhost:3000/api/v1/health\n" +
          "Docs:  http://localhost:3000/api/docs\n\n" +
          "log da API:  docker compose -f server/compose.yml logs -f api\n" +
          "derrubar:    npm run ambiente -- --derrubar",
  );
}

// Só roda quando chamado direto: o teste importa as funções sem subir nada.
if (process.argv[1] && process.argv[1].endsWith("dev.mjs")) principal();
