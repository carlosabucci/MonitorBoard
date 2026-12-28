# ADR 0006 — Migração incremental da API de NestJS para Rust

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #183, #317 (épica), #19, #20, #90, #150–#161

## Contexto

A API em produção é NestJS + Prisma (`server/nest-api`). A decisão de migrar para
Rust + axum está em `docs/architecture.md` como alvo, e a #317 detalha o desenho. O
que faltava era registrar alternativas, custo e o critério objetivo de troca — sem
isso, "migrar para Rust" é opinião que ninguém consegue contestar depois.

O ADR 0001 fixou a anatomia interna do backend em Rust (services, lambdas, libs) e
apontou o código para `server/api/`. **Este ADR corrige o caminho**: o Rust está em
`server/backend` e o NestJS em `server/nest-api` — foi assim que o repositório
ficou depois da reorganização, e o `CONTRIBUTING` já descreve essa estrutura.

## Decisão

Migração **incremental, por módulo, com os dois backends convivendo** até o Rust
passar no mesmo teste de contrato que o NestJS.

- O NestJS continua sendo a API que o app consome até a troca.
- O Rust entra em `server/backend`, um módulo por vez (#150–#161), cada um com
  paridade de contrato verificada (#90, #22).
- A ordem é a das fatias da #317: auth, users, tasks, projects, calendar, finance,
  reports, okr, hr, feedback, notifications, invites.

**Critério de troca (objetivo):**

1. teste de contrato Nest ↔ Rust verde para os 12 módulos (#90);
2. teste de carga dentro da meta da #167 no endpoint mais pesado (`/reports`);
3. as duas APIs respondendo o mesmo envelope de erro (#42).

**Critério de abandono:** se o contrato não fechar em três meses de trabalho
contínuo, a migração para e o NestJS volta a ser o alvo único — o custo de manter
dois runtimes passa a ser maior que o ganho, e o Rust fica só no que já provou
valor (o core do app, em `src-tauri`).

## Alternativas consideradas

- **Continuar em NestJS**: é o mais barato no curto prazo e o que a base de código
  já domina. Descartado pelo objetivo declarado do projeto (Rust no core e no
  backend, como projeto de aprendizado e por custo de runtime), não por falha do
  NestJS.
- **Reescrever tudo de uma vez**: descartado. Seria um PR de milhares de linhas,
  sem revisão possível, com o app quebrado até o fim.
- **Migrar só os endpoints quentes** (`/reports`, agregações): descartado porque
  cria dois backends permanentes com regra de negócio dividida — exatamente o
  problema que a migração quer resolver.

## Consequências

- Custo aceito: dois runtimes no repositório, dois conjuntos de dependências, CI
  maior e a obrigação de manter paridade enquanto a migração dura.
- Obrigatório: toda fatia nova do Rust entra com teste de contrato; divergência
  silenciosa de enum ou tipo é o risco real (a ordem do enum de prioridade muda a
  ordenação sem ninguém mexer no código).
- Não migra: o app continua React + Tauri; o `src-tauri` continua sendo o core do
  desktop.
