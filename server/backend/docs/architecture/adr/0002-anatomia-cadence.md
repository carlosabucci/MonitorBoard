# ADR 0002 — Anatomia do backend copiada do Cadence

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #317, #19

## Contexto

Pedido do dono em 28/12: "bota o api dentro de backend e essas coisas mano, pega literalmente
o back do cadence, olha, e replica a arquitetura de lá pra cá". O backend do Cadence
(`InserthLTDA/cadence-backend`, privado) é a referência de estrutura e de padrões.

## Decisões

1. **`server/backend/` é o workspace Cargo**, com `cmd/`, `services/`, `lambdas/` e `libs/`
   na raiz, exatamente como no Cadence.
2. **O NestJS sai de `server/backend` para `server/nest-api/`**, sem ser apagado antes da
   paridade. Scripts, CI, Sonar, CodeQL, Dependabot e docs foram atualizados no mesmo PR.
3. **Anatomia fixa por unidade**, verificada por `scripts/check-structure.mjs`:
   - serviço: `Cargo.toml`, `src/{lib,http,service,dto}.rs` e `src/modules/<feature>/`;
   - lambda: `Cargo.toml`, `src/{main,handler,event,service}.rs` e `events/` com payloads;
   - lib: `Cargo.toml` e `src/lib.rs`.
4. **Lints no máximo**: `clippy::all` e `clippy::pedantic` em `deny` no workspace, com
   exceções nomeadas (`missing_errors_doc`, `missing_panics_doc`, `module_name_repetitions`,
   `must_use_candidate`), como no Cadence.
5. **Harness mínimo**: `justfile` com `check` = fmt + clippy + test + structure,
   `lefthook.yml` nos hooks, `CLAUDE.md` como fonte única de instrução, `docs/architecture/`
   com arquitetura, contrato e ADRs.

## Desvios do Cadence, e por quê

- O Cadence guarda config, telemetria e middleware HTTP dentro de `cmd/api`; aqui eles são
  `libs/config`, `libs/observability` e `libs/http`, porque o envelope, o request id e a regra
  de HTTPS são usados pelos serviços e pelo processo, e duplicá-los seria pior.
- O Cadence tem `libs/{domain,providers,storage}`; aqui só `domain` existe por enquanto.
  `storage` e `providers` entram com o banco e com a primeira integração, não antes
  (sem scaffold morto).
- O Cadence tem `infra/` (k8s, ambientes) e `release-plz`; nada disso entra aqui enquanto
  não houver deploy decidido.

## Consequências

- PRs em andamento que tocam `server/backend` (NestJS) precisam de rebase para `server/nest-api`.
- Um diretório novo no topo do backend exige ADR e `CLAUDE.md` no mesmo PR, senão o lint falha.
