# ADR 0005 — Identidade do pedido até a #20

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #19 (fatia 3), #20 (auth)

## Contexto

`GET /api/v1/tasks` e `GET /api/v1/tasks/stats` dependem de saber quem está pedindo: o cargo
decide o recorte (`owner`, `admin` e `manager` veem tudo; o resto vê só o que criou ou recebeu).
O JWT do NestJS é a #20, e a fatia 3 da #19 vem antes dela. Sem identidade nenhuma, a autorização
por cargo não teria como ser exercitada — nem no teste de contrato, nem nos testes do serviço.

## Decisões

1. **A identidade é um dado do pedido, não da rota**: `identity::actor` devolve `Actor` (id e
   cargo) ou `401`. A regra de cargo (`is_admin`, `TaskScope::for_actor`) fica no domínio, sem
   saber de onde a identidade veio.
2. **Cabeçalho só com a feature `contract-test`**: com ela ligada, `x-user-id` e `x-role`
   alimentam o `Actor`; sem ela, `identity::actor` responde `401` sempre, e o caminho por
   cabeçalho não existe no binário. O build de release não liga a feature.
3. **O `401` é o estado real até a #20**: a rota existe, o contrato dela existe, e a resposta de
   quem não está autenticado é a mesma do `JwtAuthGuard` (`Não autorizado`). Não há identidade
   sintética em produção, nem flag de ambiente que a invente.
4. **O teste de contrato dirige a autorização pelos cabeçalhos** (`--features contract-test`), e o
   CI roda `cargo test -p monitorboard-tasks --features contract-test` para o caminho não apodrecer.
5. **Sem `pending` bloqueado nesta rota**: o `RolesGuard` do NestJS só barra `pending` quando a rota
   exige cargo ou permissão, e `@Auth()` em `tasks` não exige. O Rust reproduz isso: `pending` vê o
   próprio recorte. (A #19 §7.2 dizia o contrário; o código do NestJS é a referência.)

## Consequências

- A #20 troca o adapter de identidade (JWT → `Actor`) sem tocar no domínio, no fluxo nem no DTO.
- Quem rodar o binário sem a feature vê `401` em `/tasks`, o que é honesto: não há autenticação.
- O caminho por cabeçalho é superfície de teste, e por isso não entra no binário de release.
