# Como contribuir

## O que tem onde

| pasta | o que é | roda com |
| --- | --- | --- |
| `apps/web` | a UI (React 19 + Vite) | `npm` |
| `apps/desktop` | o casco Tauri 2 | `npm` + `cargo` |
| `server/nest-api` | API NestJS + Prisma (o contrato de referência) | `npm` |
| `server/backend` | backend em Rust: services, lambdas, libs e migrations | `cargo` |
| `packages/ui-kit` | tokens e primitivos de interface | consumido da fonte pelo app |
| `packages/contracts` | tipos do contrato Nest ↔ app ↔ Rust | consumido da fonte |
| `packages/mocks` | dados de demonstração e handlers de MSW | `npm run dev:mock` no app |
| `packages/a11y` | movimento reduzido, teclado e anúncio para leitor de tela | consumido da fonte |
| `docs` | arquitetura, design (`docs/design`) e ADRs (`docs/adr`) | — |

A arquitetura em prosa e os comandos de cada área ficam no [`CLAUDE.md`](CLAUDE.md) — ele é a fonte única
para agente e para quem chega. Esta página cuida de licença, fluxo e gates.

## Licença das contribuições

O projeto **não é open source**: é código disponível com uso restrito (veja [LICENSE](LICENSE)). Uso pessoal
e de estudo são permitidos, com modificação; **uso por empresa ou comercial — inclusive interno — depende de
autorização escrita do titular**; **distribuir, vender ou oferecer como serviço não são**.

Ao abrir um PR você concorda que a sua contribuição entra sob os termos do `LICENSE` e concede ao titular
licença para usá-la e licenciá-la sob os termos que ele escolher (item 5 da licença). Se isso não servir
para você, não envie a contribuição.

## Fluxo

1. Abra uma issue com o template certo (`.github/ISSUE_TEMPLATE/`: bug, feature, refactor, design, i18n).
2. Crie a branch a partir de `main`: `feat/<slug>`, `fix/<slug>`, `refactor/<slug>`, `design/<slug>`, `i18n/<slug>`, `docs/<slug>`, `test/<slug>`.
3. Commits pequenos, no formato `emoji tipo(escopo): descrição` — em português, no imperativo.
   Exemplo real: `🌐 feat(i18n): chaves tipadas, com placeholders e completude dos três idiomas`.
4. Abra o PR usando o template, com `Closes #<issue>` e print do antes e depois quando mexe na interface.
5. O PR só entra com os gates verdes e revisão. Merge por squash, com o título do PR no mesmo formato do commit.

Nada de co-autoria de ferramenta no commit: o autor é sempre `carlosabucci`.

## Hooks de commit

O repositório instala os hooks sozinho: `npm ci` roda `prepare`, que roda
`lefthook install`. Depois disso, cada commit passa por três momentos:

| Momento | O que roda | Por quê |
| --- | --- | --- |
| `pre-commit` | Biome e eslint **nos arquivos que mudaram**, `check-structure`, `check-adrs`, `i18n:scan` e `gitleaks protect --staged` | O que o CI pegaria depois do push aparece antes dele, no arquivo em que você mexeu |
| `commit-msg` | Formato do commit: gitmoji da lista, `tipo(escopo): descrição` em português, sem co-autoria de ferramenta | O histórico é lido por gente; formato é o que deixa ele legível |
| `pre-push` | `tsc` do app e os testes **relacionados ao que está indo** (`vitest related`) | Pega o que quebrou sem transformar o hook em castigo |

Os hooks rodam no que mudou, não no repositório inteiro. Se um deles falhar, o
commit não sai — e é isso que se quer.

O `gitleaks` do `pre-commit` precisa estar instalado na máquina
(`brew install gitleaks`, ou o binário da release). Sem ele o hook falha com
`command not found`: instale antes do primeiro commit, em vez de pular o hook.

**`--no-verify` é exceção, não rotina.** Use quando o hook está errado ou quando
o commit é de emergência (revert de produção, por exemplo), e diga no PR por que
usou. O CI roda os mesmos checks de qualquer forma: pular o hook não pula o gate.

## Ambiente em container

`.devcontainer/` deixa uma máquina nova pronta sem instalar nada à mão (#873): Node 22, Rust,
as bibliotecas de sistema do Tauri e o Docker, com as dependências já baixadas.

- **VS Code ou Codespaces**: abra a pasta e aceite "Reopen in Container". O `postCreateCommand`
  roda `npm ci` nos três pacotes e `cargo fetch` nos dois crates — nada além disso.
- **Banco e cache**: sobem no `postStartCommand` (`docker compose -f server/compose.yml up -d`,
  que sem perfil levanta só Postgres e Redis). Para o ambiente inteiro — migração, seed, API e
  UI —, rode `npm run ambiente` dentro do container.
- **Portas encaminhadas**: 1573 (UI), 3000 (API Nest), 3001 (API em Rust), 6006 (Storybook),
  8025 (Mailpit), 5432 (Postgres) e 6379 (Redis).
- **A imagem não apodrece**: o workflow `Dev Container` a constrói toda segunda e no PR que
  mexe em `.devcontainer/`.

### Quando o `node_modules` está num volume de rede

Se o repositório mora num volume montado por rede (S3 via FUSE, NFS, um mount
de Codespaces que não é o disco local), `npm ci` pode levar minutos ou não
terminar. O motivo é o metadado: instalar 800 pacotes cria dezenas de milhares
de arquivos pequenos, e num volume assim **listar** uma pasta com 480 entradas
leva ~3,7 s, contra 0,002 s no disco local. Escrita sequencial é normal — o que
mata é o arquivo pequeno.

O conserto é instalar no disco local e apontar o projeto para lá:

```bash
mkdir -p /tmp/deps-api
cp server/nest-api/package.json server/nest-api/package-lock.json /tmp/deps-api/
(cd /tmp/deps-api && npm ci)          # 8 s, em vez de nunca
ln -sfn /tmp/deps-api/node_modules server/nest-api/node_modules
```

Com isso `prisma generate`, `tsc` e `jest` do `server/nest-api` rodam na máquina
local — e o ciclo de correção deixa de depender do CI. O mesmo vale para
`apps/web` e `packages/*`, cada um com o seu diretório em `/tmp`.

Dois cuidados:

- `npm ci` apaga o `node_modules` antes de instalar, então ele **recomeça do
  zero** a cada tentativa. Se a primeira for interrompida por tempo, use
  `npm install`, que aproveita o que já está lá e instala só o que falta.
- `--ignore-scripts` pula o `postinstall`, e no `server/nest-api` é o
  `postinstall` que gera o client do Prisma. Terminar com ele deixa o
  `node_modules` sem o client, e aí `tsc` e `jest` quebram por tipo faltando.
  Se precisar rodar assim para ganhar tempo, feche com `npx prisma generate`
  (ou `npm rebuild`, que roda o `postinstall` do que já está instalado) antes
  de rodar qualquer coisa.

## Gates

Cada gate abaixo tem um jeito de conferir. O nome é o do job no CI (`.github/workflows/`), para achar o log direto.

**App — job `App (React + Tauri)`**

```bash
cd apps/web && npm ci && npm run lint && npm run build && npm run test:cov
```

`lint` roda com `--max-warnings=0`, então warning também reprova. `build` é `tsc` + `vite` — erro de tipo é gate, não sugestão.

**API NestJS — job `API (NestJS + Prisma)`**

```bash
cd server/nest-api && npm ci && npx prisma generate && npm run lint:ci && npm run build && npm test
```

`lint:ci` é ESLint 9 (flat config) sem `--fix`. O `lint` com `--fix` continua para uso local.

Duas coisas que o lint da API **não** faz, de propósito:

- **não formata**: formatação é do Biome (`biome.json` na raiz). Prettier no ESLint da API e Biome na raiz são dois formatadores disputando o mesmo arquivo. As regras do ESLint aqui são de tipo.
- **não reprova**: o preset `recommendedTypeChecked` acusa **513 problemas (471 erros, 42 avisos)** num código que nunca passou por lint de tipo. O passo roda no CI, publica o número no resumo e não derruba o PR. `--max-warnings=0` e o gate entram quando a lista zerar, regra por regra, como na rampa do Biome (#219).

**Estrutura — job `Camadas, ADR e harness` (`estrutura.yml`)**

```bash
npm ci && npm run estrutura
node --test scripts/check-structure.test.mjs scripts/check-adrs.test.mjs scripts/check-harness.test.mjs
```

`npm run estrutura` roda os três scripts: camadas do frontend e anatomia (ADR 0009/0010/0011), formato e
índice dos ADRs, e o harness (`CLAUDE.md` no orçamento, raiz limpa, caminho citado existente). Vale a mesma
regra da rampa: o script só reprova nas regras já zeradas — `node scripts/check-structure.mjs --estrito`
mostra tudo o que ainda falta, e o resumo do run traz esse número.

**Rust da API — job `API (Rust + axum)`**

```bash
cd server/backend && cargo fmt --all --check && cargo clippy --all-targets -- -D warnings && cargo test
```

**Rust do app (Tauri) — job `Rust (Tauri)`**

```bash
cd apps/desktop && cargo fmt --all -- --check && cargo clippy --all-targets -- -D warnings && cargo test
```

O casco nunca passava por `fmt` nem `clippy` no CI: o Rust do app era o único código do repositório sem gate. O job roda em **Linux e Windows** — clippy só no Linux nunca olha o código de `#[cfg(windows)]`, e Windows é o alvo principal do app.

Ele fica no workflow `tauri.yml`, e não no `ci.yml`, porque o build é caro (dois, ~8 min cada). Mas o gatilho **não** usa `paths`: um check que não aparece deixa o PR travado esperando, quando ele for obrigatório (#216). O workflow roda sempre, e um job barato (`O crate mudou?`) decide se o build roda — então o check aparece como `skipped` quando o crate não muda, e `skipped` a proteção de branch aceita.

O filtro olha `apps/desktop/bundle/**`, `apps/desktop/crates/**`, o `Cargo.toml` e o `Cargo.lock` do workspace, `LICENSE` (o `Cargo.toml` aponta para ele em `license-file`) e o próprio workflow.

**Migrações — job `Migrações (schema x banco)`**

```bash
cd server/nest-api && npx prisma migrate deploy   # num Postgres vazio
npx prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel prisma/schema.prisma --exit-code
```

O job sobe um Postgres vazio, aplica as migrations e falha se o schema tiver mudança que não está numa
migration (`--exit-code` sai 2 quando há diferença). Mudou o schema sem gerar migration, o PR fica
vermelho aqui.

**Licença — job `Licença`**

```bash
node scripts/check-license.mjs
```

O `LICENSE` da raiz é a fonte única. O script reprova pacote que declara outra licença (MIT inclusive) ou
que aponta para um arquivo que não é ele: vale para `Cargo.toml` (`license-file`, próprio ou herdado do
workspace) e para `package.json` (`"license": "SEE LICENSE IN LICENSE"`).

**Versão — job `Versão única`**

```bash
npm run check:versao
npm run versao -- patch   # sobe a versão em todos os arquivos
```

A versão do produto mora num lugar: o `package.json` da raiz. O `versao.mjs` propaga para
`apps/web`, `apps/desktop`, `server/nest-api`, o `tauri.conf.json` e os dois arquivos do Cargo,
gera a seção nova do `docs/CHANGELOG.md` e deixa o commit pronto. O `check-versao` reprova
qualquer arquivo que discorde — inclusive o `tauri.conf.json`, que o `release.yml` compara com a
tag. Tag e release não são automáticos: continuam decisão do dono.

**Análise — jobs `CodeQL`, `Análise (javascript-typescript)`, `Análise do backend`, `Vulnerabilidade em dependência nova`, `SonarCloud`**

Rodam sozinhos no PR. Alerta novo de segurança ou de dependência é conversa antes do merge, não depois.

Um PR não entra com gate vermelho. Não se apaga nem se enfraquece teste para passar.

## Qualidade: a rampa do Biome (#219)

O repositório tem duas ferramentas de estilo, com papéis diferentes:

| ferramenta | papel | bloqueia? |
| --- | --- | --- |
| **ESLint** (`ci.yml`) | gate do dia a dia: `--max-warnings=0` no app, e `lint:ci` na API | **sim** |
| **Biome** (`qualidade.yml`) | formatador + lint amplo (a11y, complexidade, import, `any`, CSS) | **não, ainda** |

O Biome roda em `.github/workflows/qualidade.yml`, no job `Relatório do Biome`, e publica no resumo do
run quantas violações cada regra tem. Ele **não reprova PR**: são milhares de violações hoje, e ligar
tudo como erro deixa a fila vermelha para todo mundo, inclusive para os PRs já abertos.

**A regra da rampa**: nenhuma regra do Biome vira bloqueante antes de chegar a zero, e o commit que
zerou fica citado aqui. Hoje: **0 de 42 regras bloqueantes** — a rampa está no começo.

**`npm run lint` roda as três de uma vez** (`scripts/lint.mjs`), com papéis explícitos: o ESLint do app
é gate (reprova), o da API e o Biome são relatório (mostram o número e seguem). Antes cada um só rodava
se a pessoa lembrasse do comando certo.

```bash
npm ci                      # na raiz: instala só o Biome
npm run lint                # as três de uma vez: app (gate), api e Biome (relatório)
npm run qualidade           # relatório por regra (não falha por violação)
npm run qualidade -- --top 10
npm run formatar            # biome format --write . — formata o repositório inteiro
npm run check:biome         # biome check . — o que o CI roda
```

Config: `biome.json` na raiz. Aspas duplas, largura 100, `recommended` mais as regras que a issue pede
(`noUnusedImports`, `noUnusedVariables`, `noExplicitAny` como erro; complexidade cognitiva e
`noSvgWithoutTitle` como aviso), e `unsafeParameterDecoratorsEnabled` porque a API NestJS usa decorator
de parâmetro — sem isso o Biome não parseia 15 controllers.

Estado de 30/12/2026 (42 regras, 3340 diagnósticos em 349 arquivos):

| regra | total |
| --- | --- |
| `lint/style/noDescendingSpecificity` | 863 |
| `lint/a11y/useButtonType` | 397 |
| `lint/a11y/useValidAnchor` | 372 |
| `lint/a11y/noSvgWithoutTitle` | 327 |
| `format` | 309 |
| `lint/suspicious/noExplicitAny` | 219 |
| `assist/source/organizeImports` | 176 |
| `lint/style/useImportType` | 107 |
| `lint/a11y/noStaticElementInteractions` | 78 |
| `lint/complexity/noExcessiveCognitiveComplexity` | 69 |

Ordem da rampa: **Biome** (formatação e correções seguras) → regras de tipo do `typescript-eslint` →
`sonarjs`/`unicorn`/`jsx-a11y`. Cada grupo vira gate quando zera.

Exceção tem prazo: `eslint-disable` (e `biome-ignore`) exige comentário com a issue e a data, senão a
rampa vira uma coleção de exceções silenciosas.

## Auditoria de dependências (#214)

`npm audit` mistura o que roda em produção com o que só roda no CI. A diferença importa: dependência de
produção é risco de quem usa o app; dependência de desenvolvimento é risco de supply chain no job, que
tem o código e as secrets ao alcance.

```bash
npm run auditoria           # tabela por pacote: produção e desenvolvimento, com os avisos graves
node --test scripts/auditoria.test.mjs
```

O workflow `Auditoria de dependências` roda no PR, toda segunda e sob demanda, e publica a tabela no
resumo do job. O job `Rust (Cargo.lock)` faz o mesmo para `apps/desktop/Cargo.lock` e
`server/backend/Cargo.lock` com `cargo audit` — dependência de Rust não aparece em `npm audit`. É **relatório**: quem bloqueia dependência nova é o `Vulnerabilidade em dependência nova`
(dependency-review).

**Exceção de Rust (#856)**: o `cargo audit` roda com `--deny warnings`, e o que não tem correção
publicada entra em `apps/desktop/.cargo/audit.toml` ou `server/backend/.cargo/audit.toml`, com motivo e
data de revisão no comentário. Continua relatório: o job só falha se a auditoria não rodar.

**Imagem e SBOM (#856)**: o workflow `Segurança da imagem` constrói a imagem da API, roda o Trivy nela
(HIGH e CRITICAL com correção disponível) e no repositório, e guarda o SBOM CycloneDX como artefato do
run. Também é relatório até a lista zerar; aí o `exit-code` da varredura da imagem vira `1`.

```bash
docker build -t monitorboard-api:ci server/nest-api
docker run --rm -v /var/run/docker.sock:/var/run/docker.sock aquasec/trivy image \
  --severity HIGH,CRITICAL --ignore-unfixed monitorboard-api:ci
```

Estado de 30/12/2026 (`npm run auditoria`), depois do `@nestjs/cli` 12 e do override do `picomatch`:

| pacote | produção | desenvolvimento |
| --- | --- | --- |
| app (`apps/web`) | 0 | 7 (2 críticos: `tinypool` e `vitest`, 5 moderados) |
| API (`server/nest-api`) | 10 moderados | 7 moderados |

**Aviso alto: zero na API, incluindo ferramenta de build.** Os 4 altos que vinham da cadeia do
`@nestjs/cli` 10 saíram com a subida para a 12; o `picomatch` que sobrava em 4.0.1 (cadeia do
`@angular-devkit/schematics`, vindo de dependência de dependência) foi fixado por `overrides` em
`server/nest-api/package.json` — `"picomatch@^4": "^4.0.7"`, escopado na faixa 4 para não arrastar as
cópias 2.x que `micromatch` e `jest-util` usam.

**Exceção em vigor, revisão em 31/01/2027 (#777):** os 10 moderados de produção da API ficam abertos
até a API Nest sair do repositório (paridade do Rust, #317 e #90). Cada um, com o motivo:

| pacote | aviso | correção | por que fica |
| --- | --- | --- | --- |
| `@nestjs/core` | GHSA-36xv-jgw5-4q75, injeção em saída usada por componente a jusante | 12.8.0 (major) | major de framework numa API que sai |
| `@nestjs/platform-express` | via `@nestjs/core` | 12.8.0 (major) | idem |
| `@nestjs/common` | via `file-type` | patch, preso pela faixa do Nest | idem |
| `file-type` | loop no parser ASF e bomba de descompressão ZIP | patch | idem |
| `qs` | quatro avisos de DoS em `stringify` e no limite de array | patch | idem |
| `@nestjs/schedule` | via `@nestjs/core` e `uuid` | 12.0.5 (major) | idem |
| `@nestjs/swagger` | via `@nestjs/core` | 12.2.0 (major) | idem |
| `@nestjs/throttler` | via `@nestjs/core` | 6.8.0 (major) | idem |
| `@nestjs/cache-manager` | via `@nestjs/core` | 12.0.6 (major) | idem |
| `uuid` | falta checagem de limite de buffer em v3/v5/v6 | 11.1.1 | a raiz já está na 11.1.1; a cópia velha vem dentro do `@nestjs/schedule` |

Nenhum deles roda no app: são a API Nest, que está em descarte. Se a revisão de 31/01/2027 chegar com a
API Nest ainda no repositório, a exceção não se renova sozinha: ou o número vira bloqueio, ou a saída da
Nest entra na frente. Exceção sem data é aviso que ninguém vai olhar de novo.

Regra: **aviso alto ou crítico em dependência de produção é PR de correção antes de qualquer feature**.
Aviso em ferramenta de build entra na atualização da ferramenta (#34 para a API) ou vira exceção com
prazo — escrita aqui, com a issue e a data de revisão. Exceção sem data é aviso que ninguém vai olhar de
novo.

## Testes

- Teste ao lado do código (`Button.test.tsx` em `packages/ui-kit/src`), comportamento por papel ARIA, sem snapshot de árvore.
- Teste de tela e de fluxo usa os dados de `packages/mocks`, não a API de verdade: `import { server } from "@monitorboard/mocks/server"`.
- **Mudou fixture em `packages/mocks/src/fixtures.ts`? Rode `npm --prefix apps/web run test:visual`.** As 16 telas da regressão visual são fotografadas com esses dados: um convite a mais muda o cartão da Gestão, e o diff que aparece parece regressão de UI sem ser. Se o diff for só o dado novo, atualize a baseline na **mesma PR** (`--update-snapshots` restrito às telas afetadas) e diga no corpo da PR que foi dado, não desenho.
- Bug corrigido entra com teste que falha antes da correção — sem isso não dá para saber se a correção corrige.
- Cobertura é medida no CI (`npm run test:cov`). O limiar mínimo é assunto da #168 e só entra junto com teste de tela.

## Regras de código

- **Nomenclatura em inglês** em pastas, arquivos, variáveis, tipos e funções. Texto de interface em pt-BR, en, es via `i18n.ts` — nunca literal no JSX.
- **i18n é requisito de PR, não sugestão**: `texto("chave")` com chave tipada. Chave inexistente, placeholder faltando ou idioma faltando quebram o build (é o que `apps/web/src/i18n.tipos.test-d.ts` garante). Texto novo entra nos três idiomas no mesmo PR. **Idioma não se passa por prop**: texto(chave) já usa o idioma ativo do app (o que Configurações troca); o segundo argumento só serve para renderizar um idioma específico de propósito, em teste ou prévia. Eram 551 chamadas sem argumento e nenhuma passando idioma, e a interface ficava em português mesmo com inglês escolhido.
- **Acessibilidade é requisito de PR**: animação consulta `useReducedMotion` de `packages/a11y`; lista que navega com seta usa `useRovingTabIndex`; o que acontece fora da tela é falado por `anunciar`. Foco visível, contraste mínimo 4.5:1 e teclado em todo elemento interativo.
- **Design**: só tokens e primitivos do ui-kit (ver `docs/design/design-system.md`). Claro e escuro conferidos. Nada de valor solto por tela.
- **Segredo não entra no repositório**: nem chave, nem senha padrão, nem `.env`. `.env.example` com a chave vazia. Variável obrigatória falha na subida em vez de ter default no código (`server/nest-api/src/config/env.ts` é o exemplo).
- **Sem scaffold morto**: não crie tela, rota ou pacote para algo que ainda não existe.
- **Docs junto do código**: mudou arquitetura, atualize `docs/architecture.md` ou escreva um ADR em `docs/adr/`, numerado (`0002-...md`), com contexto, decisão e consequência.

## Labels

O repositório usa quatro famílias de label. Elas não são decoração: é como filtrar o que dá para pegar.

| Label | Significa |
| --- | --- |
| `type: bug` / `type: feature` / `type: design` / `type: chore` / `type: docs` | o tipo de trabalho |
| `area: frontend` / `area: backend` / `area: ui-kit` / `area: i18n` / `area: ci` / `area: infra` | onde o trabalho encosta |
| `priority: p0` / `p1` / `p2` | p0 é o que quebra o produto, p1 é o que trava a próxima entrega, p2 é o resto |
| `accessibility`, `security`, `rust`, `dependencies` | marca um assunto transversal |
| `night-loop` | **interna**: entrou na fila de trabalho da madrugada. Não é convite nem prioridade para quem vem de fora |
| `good first issue` | pequena, isolada e com contexto suficiente para alguém de fora fazer sozinho |
| `help wanted` | aceita contribuição de fora, mas não é primeira contribuição |

### Primeira contribuição

Comece pelas issues com `good first issue`: são pequenas, isoladas e o corpo diz onde mexer. Antes de abrir PR, comente na issue dizendo que você pegou — evita duas pessoas no mesmo arquivo.

**Falha de segurança não vira issue pública.** O canal é o [`SECURITY.md`](.github/SECURITY.md); issue pública de segurança expõe o problema antes da correção.

Convivência: [`CODE_OF_CONDUCT.md`](.github/CODE_OF_CONDUCT.md).

## Banco

- **NestJS**: o schema é `server/nest-api/prisma/schema.prisma` e as migrations ficam em
  `server/nest-api/prisma/migrations`. Mudança de modelo entra no schema **e numa migration**
  (`npx prisma migrate dev --name o-que-muda`), com o aviso no PR. Em produção é `migrate deploy`,
  nunca `migrate dev`. O `0_init` é a linha de base e não se edita.
- **Rust**: `server/backend/migrations`, versionada por arquivo. Ordem de enum e tipo de coluna são parte do contrato (a ordenação de prioridade depende da ordem do enum).
- Mudança destrutiva (coluna removida, tipo alterado) precisa de plano de migração com dados preservados e rollback escrito no PR.

## Estrutura de um PR

Resumo, issue fechada, tipo, como testar, checklist e prints. PR grande é PR dividido.
