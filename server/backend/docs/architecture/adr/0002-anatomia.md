# ADR 0002 — Anatomia do backend

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #317, #19

## Contexto

Pedido do dono em 28/12: pôr a API dentro de `server/backend` e replicar aqui, literalmente,
a arquitetura do backend que ele já opera em outro projeto privado. Esse backend é a
referência de estrutura e de padrões; este ADR registra o que veio dele e o que ficou
diferente.

> As falas do dono que este ADR citava traziam o nome do projeto de referência. Elas foram
> parafraseadas para tirar o nome, sem mudar o pedido.

## Decisões

1. **`server/backend/` é o workspace Cargo**, com `cmd/`, `services/`, `lambdas/` e `libs/`
   na raiz, exatamente como na referência.
2. **O NestJS sai de `server/backend` para `server/nest-api/`**, sem ser apagado antes da
   paridade. Scripts, CI, Sonar, CodeQL, Dependabot e docs foram atualizados no mesmo PR.
3. **Anatomia fixa por unidade**, verificada por `scripts/check-structure.mjs`:
   - serviço: `Cargo.toml`, `src/{lib,http,service,dto}.rs` e `src/modules/<feature>/`;
   - lambda: `Cargo.toml`, `src/{main,handler,event,service}.rs` e `events/` com payloads;
   - lib: `Cargo.toml` e `src/lib.rs`.
4. **Lints no máximo**: `clippy::all` e `clippy::pedantic` em `deny` no workspace, com
   exceções nomeadas (`missing_errors_doc`, `missing_panics_doc`, `module_name_repetitions`,
   `must_use_candidate`), como na referência.
5. **Harness mínimo**: `justfile` com `check` = fmt + clippy + test + structure,
   `lefthook.yml` nos hooks, `CLAUDE.md` como fonte única de instrução, `docs/architecture/`
   com arquitetura, contrato e ADRs.

## Desvios da referência, e por quê

- Na referência, config, telemetria e middleware HTTP ficam dentro de `cmd/api`; aqui eles são
  `libs/config`, `libs/observability` e `libs/http`, porque o envelope, o request id e a regra
  de HTTPS são usados pelos serviços e pelo processo, e duplicá-los seria pior.
- A referência tem `libs/{domain,providers,storage}`; aqui só `domain` existe por enquanto.
  `storage` e `providers` entram com o banco e com a primeira integração, não antes
  (sem scaffold morto).
- A referência tem `infra/` (k8s, ambientes) e `release-plz`; nada disso entra aqui enquanto
  não houver deploy decidido.

## Consequências

- PRs em andamento que tocam `server/backend` (NestJS) precisam de rebase para `server/nest-api`.
- Um diretório novo no topo do backend exige ADR e `CLAUDE.md` no mesmo PR, senão o lint falha.
