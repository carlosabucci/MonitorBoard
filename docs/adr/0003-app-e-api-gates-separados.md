# ADR 0003 — App e API no mesmo repositório, com gates separados

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #182, #202, #23

## Contexto

App e API vivem no mesmo repositório (ADR 0002), mas são projetos independentes:
o app instala com `npm ci` em `apps/desktop`, a API NestJS em `server/nest-api`, e
o backend em Rust compila com `cargo` em `server/backend`. Cada um tem seu
gerenciador, seu lockfile e seu tempo de build.

Um pipeline único que roda tudo em sequência teria dois problemas: o tempo de
feedback do PR que só mexe em documentação seria o do build inteiro, e a falha de
um projeto esconderia o resultado dos outros.

## Decisão

Um workflow de CI com **um job por projeto**, independentes, e um nome estável por
job (é o que o `CONTRIBUTING` cita e o que a proteção de branch exige):

| job | roda | comando |
| --- | --- | --- |
| `App (React + Tauri)` | `apps/desktop` | `npm ci`, `npm run lint`, `npm run build`, `npm run test:cov` |
| `API (NestJS + Prisma)` | `server/nest-api` | `npm ci`, `prisma generate`, `npm run build`, `npm test` |
| `CodeQL`, `Análise (javascript-typescript)`, `Análise do backend` | todo o repositório | análise estática |
| `Vulnerabilidade em dependência nova` | diff de dependências | bloqueia CVE conhecido em dependência nova |

O backend em Rust tem o job próprio previsto na #23; enquanto ele não existe, o
resultado de `cargo fmt --check`, `cargo clippy -- -D warnings` e `cargo test` vai
no corpo do PR — está escrito assim no `CONTRIBUTING` porque regra que o CI não
checa não pode ser chamada de gate.

App e API **não viram submódulos** (#202): o contrato muda nos dois lados no mesmo
commit, e submódulo transforma isso em dois commits e uma referência a atualizar.

## Alternativas consideradas

- **Um job só, sequencial**: descartado pelo tempo de feedback e por esconder
  falha parcial.
- **Jobs por pasta com filtro `paths:`**: desejável, mas hoje o custo de rodar os
  dois é baixo e o filtro erra fácil (mudança em `packages/` afeta o app). Fica
  como otimização quando o tempo de CI incomodar.
- **Submódulos** para `server/`: descartado pelo motivo acima e porque o dono já
  usa esse modelo onde ele faz sentido (repositórios de skill), não aqui.

## Consequências

- Fica fácil: PR de documentação não espera build de API; falha diz de qual projeto é.
- Fica difícil: manter quatro definições de gate em sincronia (workflow, proteção
  de branch, `CONTRIBUTING`, template de PR) — por isso o nome do job é citado no
  `CONTRIBUTING` e não a descrição.
- Obrigatório: todo job novo entra com nome estável e documentado no `CONTRIBUTING`.
