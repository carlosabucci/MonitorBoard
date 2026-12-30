# CLAUDE.md — MonitorBoard

App de gestão de empresa pequena: casco Tauri + React no cliente, API NestJS + Prisma e a
API em Rust no mesmo repositório. Este arquivo é a **única fonte de verdade para agente**:
comandos, camadas, regras e gates. Licença e fluxo de contribuição ficam no `CONTRIBUTING.md`;
o desenho em prosa, em `docs/architecture.md`; as decisões, em ADR (PT-BR, `docs/adr/`).

## Comandos

Raiz (Biome, scripts, estrutura):

```bash
npm ci
npm run lint              # ESLint do app (gate) + ESLint da API e Biome (relatório)
npm run estrutura         # check-structure + check-adrs + check-harness
npm run test:scripts      # testes dos scripts em `scripts/`
npm run qualidade         # relatório do Biome por regra (rampa da #219)
npm run bench             # mede o tamanho do app e escreve docs/bench/app-<data>.md
npm run bench:check       # o mesmo, saindo 1 quando estoura a meta
npm run bench:api         # p95, erro e memória da API no ar (metas de docs/requisitos.json)
npm run perf:seed         # dataset de carga: 10 mil tarefas, 5 mil lançamentos
npm run perf:fumaca       # k6 na API local (k6 é binário: server/perf/README.md)
npm run aws:local         # bucket e fila no MiniStack local (S3, SQS e Lambda, #834)
npm run versao -- patch   # sobe a versão em todos os arquivos e no docs/CHANGELOG.md
npm run check:versao      # gate: os arquivos dizem a mesma versão?
npm run k8s:local         # vitrine em kind: cluster local com a API (precisa de kind e kubectl)
```

UI (`apps/web`) e casco (`apps/desktop`):

```bash
npm --prefix apps/web ci
npm --prefix apps/web run dev        # Vite, porta 1573
npm --prefix apps/web run dev:mock   # dados de demonstração, sem API
npm --prefix apps/web run build      # tsc + vite
npm --prefix apps/web run test       # vitest
npm --prefix apps/web run lint       # eslint --max-warnings=0
npm --prefix apps/web run i18n:scan  # texto de tela fora do dicionário
npm --prefix apps/web run test:e2e   # playwright

npm --prefix apps/desktop ci                 # só o CLI do Tauri
npm --prefix apps/desktop run tauri -- build # casco + UI
```

API e Rust:

```bash
npm --prefix server/nest-api ci && npm --prefix server/nest-api run test
cd server/backend && cargo fmt --all -- --check && cargo clippy --workspace --all-targets -- -D warnings && cargo test --workspace
cd apps/desktop && cargo fmt --all -- --check && cargo test --workspace
```

## Estrutura

A UI é `apps/web` (ADR 0011) e o casco é `apps/desktop/{bundle,crates}` (ADR 0010), como
no alvo da épica (#767):

```
apps/web/            a UI: React 19 + Vite, src/{platform,lib,features,components,pages}
apps/desktop/        o casco: bundle/ (tauri.conf, capabilities, ícones) + crates/{shell,domain}
packages/            ui-kit, i18n, contracts, api-client, mocks, config, a11y (consumidos da fonte)
server/              backend (Rust/axum) e nest-api (NestJS, produção até a paridade)
docs/                architecture.md, design/ (mockups), adr/
scripts/             gates do repositório (estrutura, ADR, harness, qualidade, changelog)
```

## Camadas e regras (ADR 0009)

```
src/platform/    a ÚNICA fronteira de I/O: API nativa (Tauri) e http.ts, a porta da API
src/lib/         puro: sem DOM, sem fetch, sem Tauri
src/features/    a lógica de UI de cada área
src/components/  apresentacional, reutilizável, sem dono de área
src/pages/       a tela fina de cada rota
```

`node scripts/check-structure.mjs` confere as doze regras: Tauri só em `platform/`;
`components/` não importa `features/` nem `pages/`; `pages/` não importa `pages/`; `lib/` é
puro; `features/` não importa `pages/`; `@monitorboard/mocks` só em `main.tsx` e em teste;
pacote só pelo alias `@monitorboard/*`; pacote não importa o app; `src/` só tem as camadas
declaradas; a raiz só tem a lista branca; `crates/domain` é Rust puro; arquivo com cara de
segredo nunca entra.

Rampa: regra já zerada é **gate** e reprova o PR; regra com dívida é **relatório** (conta e
não reprova) e vira gate no PR que a zera. `--estrito` roda todas como gate.

## Gates

- **App** (`ci.yml`, job `App (React + Tauri)`): lint, varredura de i18n, tipos + build,
  testes com piso de cobertura.
- **API** (`ci.yml`, job `API (NestJS + Prisma)`): build e testes; o ESLint de tipo é
  relatório até a lista zerar.
- **Estrutura** (`estrutura.yml`): `check-structure`, `check-adrs`, `check-harness` e os
  testes deles.
- **Qualidade** (`qualidade.yml`): Biome por regra, relatório da rampa #219.
- **E2E** (`e2e.yml`): Playwright no fluxo principal, sobre os dados de demonstração.
- **Rust**, **contrato**, **auditoria**, **sonar**, **codeql**, **tauri**, **release**: cada
  um com o seu caminho.
- **Segurança da imagem** (`seguranca-imagens.yml`): Trivy na imagem da API e SBOM CycloneDX como
  artefato; relatório até a lista de HIGH/CRITICAL com correção zerar.
- **Requisitos** (`requisitos.yml`): `npm run bench:check` contra as metas de
  `docs/requisitos.json` (explicadas em `docs/requisitos.md`).
- **Versão** (`ci.yml`, job `Versão única`): `check-versao` reprova arquivo que declare
  versão diferente da raiz. Propagação e changelog saem de `npm run versao`.

Merge só com gate verde e revisão. Sem deploy por enquanto: nada de Render, nada de release.

## Convenções

- Commit: gitmoji + Conventional Commits, **em português**, imperativo — `🌐 feat(i18n): ...`.
  Autor sempre `carlosabucci`; nunca co-autoria de ferramenta.
- Branch + PR sempre, com issue: `feat/`, `fix/`, `refactor/`, `design/`, `i18n/`, `docs/`,
  `test/`. Merge por squash, com o título do PR no mesmo formato do commit.
- Arquivo e identificador em inglês kebab-case; texto de tela e documento em português
  (ADR 0008). Texto de tela sempre pelo dicionário (`npm run i18n:scan` é gate).
- PR que pode mover pixel traz print antes e depois, mesmo viewport, mesmo tema, mesmo dado.
- Refatoração não muda comportamento: os testes existentes passam sem alterar expectativa.

## Nunca

- Chamar a API nativa fora de `src/platform/` (regra 1) nem `fetch` fora de `src/lib` e `platform`.
- Importar `@monitorboard/mocks` fora de `main.tsx` e de teste.
- Editar ADR aceito: decisão nova é ADR novo que o substitui.
- Criar `.md` na raiz além dos três (`README.md`, `CONTRIBUTING.md`, `CLAUDE.md`).
- Mexer em deploy, Render ou Dependabot sem pedido explícito do dono.
