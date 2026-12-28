#!/usr/bin/env node
// Lint de arquitetura do workspace Rust (ADR 0001/0002). Não precisa de toolchain:
// regras de texto sobre os .rs e regras de anatomia de pastas.
// Uso: node scripts/check-structure.mjs
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = '.';
const violations = [];

const rs = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true })
        .filter((f) => String(f).endsWith('.rs'))
        .map((f) => join(dir, String(f)))
    : [];

const lines = (files) =>
  files.flatMap((f) =>
    readFileSync(f, 'utf8')
      .split('\n')
      .map((line, i) => ({ file: f, number: i + 1, line: line.trim() })),
  );

const check = (files, re, rule) => {
  for (const { file, number, line } of lines(files)) {
    if (line.startsWith('//')) continue;
    if (re.test(line)) violations.push(`${relative(ROOT, file)}:${number} ${rule} -> ${line}`);
  }
};

check(rs('libs/domain'), /\b(sqlx|reqwest|aws_sdk|axum|tokio|tonic)\b/,
  'libs/domain nao pode fazer I/O nem usar framework');
check(rs('libs/storage'), /\baxum\b/, 'libs/storage nao pode depender de axum');
check(rs('libs/providers'), /\baxum\b/, 'libs/providers nao pode depender de axum');
check(rs('lambdas'), /\baxum\b/, 'lambda nao pode depender de axum');

const services = existsSync('services')
  ? readdirSync('services').filter((e) => statSync(join('services', e)).isDirectory())
  : [];
for (const entry of services) {
  const others = services
    .filter((name) => name !== entry)
    .map((name) => `monitorboard_${name.replace(/-/g, '_')}`);
  for (const { file, number, line } of lines(rs(join('services', entry)))) {
    if (line.startsWith('//')) continue;
    for (const other of others) {
      if (new RegExp(`\\b${other}\\b`).test(line)) {
        violations.push(`${relative(ROOT, file)}:${number} servico "${entry}" importa "${other}" (import cruzado proibido)`);
      }
    }
    if (/\b(sqlx|reqwest|aws_sdk)\b/.test(line)) {
      violations.push(`${relative(ROOT, file)}:${number} servico usa porta do dominio, nunca crate de adaptador`);
    }
  }
}

const need = (base, files, kind) => {
  for (const f of files) {
    if (!existsSync(join(base, f))) {
      violations.push(`${base}: ${kind} sem ${f} (anatomia fixada no ADR 0002)`);
    }
  }
};
for (const entry of services) {
  const dir = join('services', entry);
  need(dir, ['Cargo.toml', 'src/lib.rs', 'src/service.rs', 'src/dto.rs', 'src/http.rs'], `servico "${entry}"`);
  if (!existsSync(join(dir, 'src', 'modules'))) {
    violations.push(`${dir}: servico sem src/modules/ — rota mora numa pasta por feature`);
  }
}
need('cmd/api', ['Cargo.toml', 'src/main.rs'], 'raiz de composicao "cmd/api"');
for (const entry of existsSync('lambdas') ? readdirSync('lambdas') : []) {
  const dir = join('lambdas', entry);
  if (!statSync(dir).isDirectory()) continue;
  need(dir, ['Cargo.toml', 'src/main.rs', 'src/handler.rs', 'src/event.rs', 'src/service.rs', 'events'], `lambda "${entry}"`);
}
for (const entry of existsSync('libs') ? readdirSync('libs') : []) {
  const dir = join('libs', entry);
  if (!statSync(dir).isDirectory()) continue;
  need(dir, ['Cargo.toml', 'src/lib.rs'], `lib "${entry}"`);
}

const TOP_DIRS = new Set(['cmd', 'services', 'lambdas', 'libs', 'docs', 'migrations', 'scripts', 'tests', 'target']);
const TOP_FILES = new Set([
  'Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml', 'justfile', 'lefthook.yml', 'README.md',
  'CLAUDE.md', '.env.example', '.gitignore', '.editorconfig', 'deny.toml', 'CHANGELOG.md',
]);
for (const entry of readdirSync(ROOT, { withFileTypes: true })) {
  if (entry.name.startsWith('.')) continue;
  if (entry.isDirectory() && !TOP_DIRS.has(entry.name)) {
    violations.push(`${entry.name}/: diretorio de topo fora da lista (ADR 0002)`);
  }
  if (entry.isFile() && !TOP_FILES.has(entry.name)) {
    violations.push(`${entry.name}: arquivo de topo fora da lista (ADR 0002)`);
  }
}

if (violations.length > 0) {
  console.error(`check-structure: ${violations.length} violacao(oes)`);
  for (const v of violations) console.error(`  ${v}`);
  process.exit(1);
}
console.log('check-structure: ok');
