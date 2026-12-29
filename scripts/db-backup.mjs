#!/usr/bin/env node
/**
 * Backup do banco da API (#198), em formato custom do `pg_dump` (`-Fc`).
 *
 * Formato custom é o que o `pg_restore` restaura seletivamente (uma tabela, um schema) e o que
 * aceita `--clean`; um `.sql` puro só volta inteiro. O arquivo sai com carimbo em UTC, e o caminho
 * e o sha256 são impressos: backup sem registro de onde está e de qual bytes é backup que ninguém
 * acha na hora do incidente.
 *
 * Uso:
 *   DATABASE_URL=postgres://... node scripts/db-backup.mjs
 *   node scripts/db-backup.mjs --saida /var/backups --url postgres://... [--dry-run]
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** `2026-12-29T21:10:00Z` → `20261229-211000`, sempre em UTC. */
export function carimbo(data = new Date()) {
  const dois = (n) => String(n).padStart(2, "0");
  return (
    `${data.getUTCFullYear()}${dois(data.getUTCMonth() + 1)}${dois(data.getUTCDate())}` +
    `-${dois(data.getUTCHours())}${dois(data.getUTCMinutes())}${dois(data.getUTCSeconds())}`
  );
}

/** Esconde a senha da URL antes de qualquer log: log de backup não é lugar de credencial. */
export function mascararUrl(url) {
  return url.replace(/:\/\/([^:/@]+):([^@]*)@/, "://$1:***@");
}

export function lerArgumentos(argv, ambiente = process.env) {
  const args = { saida: "backups", url: ambiente.DATABASE_URL ?? "", seco: false };

  for (let i = 0; i < argv.length; i += 1) {
    const atual = argv[i];
    if (atual === "--saida") args.saida = argv[(i += 1)];
    else if (atual === "--url") args.url = argv[(i += 1)];
    else if (atual === "--dry-run") args.seco = true;
    else throw new Error(`argumento desconhecido: ${atual}`);
  }

  return args;
}

export function argumentosDoDump(url, destino) {
  return ["--format=custom", "--no-owner", "--no-privileges", "--file", destino, url];
}

function principal() {
  const args = lerArgumentos(process.argv.slice(2));

  if (!args.url) {
    console.error("DATABASE_URL não definida. Passe --url ou exporte a variável.");
    process.exit(1);
  }

  const destino = join(args.saida, `monitorboard-${carimbo()}.dump`);
  const comando = ["pg_dump", ...argumentosDoDump(args.url, destino)];

  if (args.seco) {
    console.log(`[dry-run] ${comando.slice(0, -1).join(" ")} ${mascararUrl(args.url)}`);
    return;
  }

  mkdirSync(args.saida, { recursive: true });
  execFileSync(comando[0], comando.slice(1), { stdio: "inherit" });

  const bytes = readFileSync(destino);
  const sha256 = createHash("sha256").update(bytes).digest("hex");

  console.log(`\n✅ Backup: ${destino}`);
  console.log(`   tamanho: ${(statSync(destino).size / 1024 / 1024).toFixed(1)} MB`);
  console.log(`   sha256:  ${sha256}`);
  console.log(`   origem:  ${mascararUrl(args.url)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) principal();
