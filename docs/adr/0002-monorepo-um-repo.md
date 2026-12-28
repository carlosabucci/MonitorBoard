# ADR 0002 — Um repositório só: apps, packages e server

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #182, #5, #202

## Contexto

O produto tem três partes que mudam juntas: o app desktop (`apps/desktop`), a API
(`server/nest-api` hoje, `server/backend` em Rust no alvo) e o que os dois
compartilham (`packages/`: tokens e primitivos de interface, tipos do contrato,
dados de demonstração, utilidades de acessibilidade).

O caminho que mais dói quando as partes se separam aparece cedo aqui: mudar um
campo de resposta da API exige mudar o app no mesmo instante, senão a tela quebra
em silêncio. O app não tem build publicado que segure a versão antiga por meses:
ele é instalado e atualizado pelo updater, e o contrato é o mesmo `/api/v1`.

Custo concreto do monorepo, já visível: o repositório não é workspace npm — a raiz
usa `npm --prefix` em cada projeto, com um `package-lock.json` por projeto — e os
pacotes de `packages/` são consumidos da fonte por alias, não publicados.

## Decisão

Um repositório, com quatro áreas na raiz: `apps/`, `packages/`, `server/` e `docs/`.

- Cada projeto instala as próprias dependências (`npm --prefix <projeto> ci`).
- `packages/*` não é publicado em registry: quem consome aponta para o `src`.
- O contrato é versionado junto: mudança de campo entra no mesmo PR do app que a usa.
- CI roda os gates por área (ver ADR 0003), não um pipeline único que só falha no fim.

## Alternativas consideradas

- **Um repositório por parte** (app, api, pacotes): descartado. O contrato mudaria
  em três PRs coordenados à mão, e a versão do pacote viraria o problema principal
  de um projeto de uma pessoa.
- **Monorepo com npm workspaces**: descartado por enquanto. Seria a solução
  canônica, mas reescreve o `install`/`lockfile` de dois projetos que hoje instalam
  separado, e não resolve nada que `npm --prefix` não resolva. Fica registrado como
  caminho se o número de pacotes crescer (a #202 é o lugar da discussão).
- **Submódulos git** (o modelo usado nos outros projetos do dono): descartado aqui
  justamente porque contrato e app precisam mudar no mesmo commit — submódulo
  congela a referência e obriga dois commits para uma mudança só.

## Consequências

- Fica fácil: mudança de contrato em um commit; um PR só para app + API + pacote.
- Fica difícil: clonar é maior; um `npm ci` por projeto; o CI precisa saber qual
  área mudou para não rodar tudo sempre.
- Obrigatório: gate por área verde antes do merge (ADR 0003) e disciplina de não
  importar de `apps/` para dentro de `packages/` (pacote não conhece tela).
