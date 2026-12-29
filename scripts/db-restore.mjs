#!/usr/bin/env node
/**
 * Restauração do banco da API (#198) a partir de um `.dump` do `pg_dump -Fc`.
 *
 * Restaurar apaga dado: por isso o script **não faz nada** sem `--confirmar`. Sem a flag ele diz
 * o que faria, com qual arquivo e em qual banco (senha mascarada) — que é a hora de conferir se a
 * URL é mesmo a de produção.
 *
 * Uso:
 *   node scripts/db-restore.mjs backups/monitorboard-20261229-211000.dump            # só mostra
 *   DATABASE_URL=... node scripts/db-restore.mjs backups/....dump --confirmar [--limpar]
 */
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mascararUrl, separarCredenciais, sha256DeArquivo } from "./db-backup.mjs";

export function lerArgumentos(argv, ambiente = process.env) {
  const args = { arquivo: "", url: ambiente.DATABASE_URL ?? "", confirmar: false, limpar: false, sha256: "" };

  for (let i = 0; i < argv.length; i += 1) {
    const atual = argv[i];
    if (atual === "--url") args.url = argv[(i += 1)];
    else if (atual === "--sha256") args.sha256 = argv[(i += 1)];
    else if (atual === "--confirmar") args.confirmar = true;
    else if (atual === "--limpar") args.limpar = true;
    else if (atual.startsWith("--")) throw new Error(`argumento desconhecido: ${atual}`);
    else args.arquivo = atual;
  }

  return args;
}

export function argumentosDoRestore(urlSemSenha, arquivo, limpar) {
  const args = ["--no-owner", "--no-privileges", "--dbname", urlSemSenha];
  if (limpar) args.push("--clean", "--if-exists");
  args.push(arquivo);
  return args;
}

/** Restaurar dump que não confere com o hash registrado é restaurar o arquivo errado. */
export function hashConfere(esperado, calculado) {
  if (!esperado) return true;
  return esperado.trim().toLowerCase() === calculado.trim().toLowerCase();
}

async function principal() {
  const args = lerArgumentos(process.argv.slice(2));

  if (!args.arquivo) {
    console.error("Informe o arquivo: node scripts/db-restore.mjs <arquivo.dump> --confirmar");
    process.exit(1);
  }
  if (!existsSync(args.arquivo)) {
    console.error(`Arquivo não encontrado: ${args.arquivo}`);
    process.exit(1);
  }
  if (!args.url) {
    console.error("DATABASE_URL não definida. Passe --url ou exporte a variável.");
    process.exit(1);
  }

  const calculado = await sha256DeArquivo(args.arquivo);

  if (!hashConfere(args.sha256, calculado)) {
    console.error(`sha256 do arquivo não confere.`);
    console.error(`  esperado: ${args.sha256}`);
    console.error(`  arquivo:  ${calculado}`);
    process.exit(1);
  }

  const { urlSemSenha, senha } = separarCredenciais(args.url);
  const comando = ["pg_restore", ...argumentosDoRestore(urlSemSenha, args.arquivo, args.limpar)];

  if (!args.confirmar) {
    console.log("[sem --confirmar] nada foi restaurado. O comando seria:");
    console.log(`  ${comando[0]} ${comando.slice(1, -1).join(" ")} ${args.arquivo}`);
    console.log(`  banco: ${mascararUrl(args.url)}`);
    console.log(`  sha256: ${calculado}${args.sha256 ? " (confere com --sha256)" : ""}`);
    console.log("\nConfira que a URL é o banco certo e repita com --confirmar.");
    return;
  }

  console.log(`Restaurando ${args.arquivo} (sha256 ${calculado}) em ${mascararUrl(args.url)}...`);
  execFileSync(comando[0], comando.slice(1), {
    stdio: "inherit",
    env: senha ? { ...process.env, PGPASSWORD: senha } : process.env,
  });
  console.log("\n✅ Restauração concluída. Rode as migrations pendentes e confira o login antes de seguir.");
}

if (import.meta.url === `file://${process.argv[1]}`) principal();
