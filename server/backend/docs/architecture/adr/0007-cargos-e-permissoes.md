# ADR 0007 — Cargo, permissão e conta vivem no domínio

- **Status**: aceito
- **Data**: 28/12/2026
- **Issues**: #20 (fatia 1)

## Contexto

A autenticação do NestJS espalha três coisas pelo código: o enum `RoleName` no Prisma, a matriz
de permissões em `shared/constants/permissions.ts` e o `RolesGuard`, que decide no meio da
requisição. O Rust precisa das mesmas respostas para responder o mesmo que a produção — e as
duas APIs vão rodar contra o mesmo banco durante a migração.

Uma permissão decidida na borda não é testável sem subir a borda. Uma matriz copiada para dentro
de um handler diverge da original na primeira alteração que só um dos lados recebe.

## Decisão

1. `RoleName`, `Permission` e `AccountStatus` são tipos do crate `monitorboard-domain`, sem I/O.
   `RoleName::permissions` é a matriz: cargo → lista de permissões.
2. A matriz é **dado de domínio**, não regra de rota. A borda pergunta
   `user.role.has_permission(Permission::X)`; ela não conhece listas de cargos.
3. Um teste do domínio compara a matriz 21×16 com uma lista esperada escrita à parte, na forma
   `cargo → ["view:hr_notes", ...]`. Se a matriz mudar sem a lista mudar, o teste cai. A lista
   espelha `permissions.ts`; a implementação não é a fonte do teste.
4. `User` e `Account` também são do domínio, e a porta `UserRepository` declara o que a sessão
   lê e grava. O adapter Postgres mora em `libs/storage`.
5. Os valores dos enums seguem a **ordem** do Prisma: `RoleName` tem 21 valores e a ordem importa
   para quem compara (`RoleName::ALL`), igual ao `enum` do schema.

## Consequências

- A borda fica burra: extrai o usuário do token, olha o cargo e a permissão, chama o serviço.
- O teste de contrato pode comparar o RBAC das duas APIs rota a rota, sem fixture de permissão.
- A migração `0002_auth.sql` cria os enums com os mesmos nomes e a mesma ordem do Prisma, e
  completa o `User` que o `0001` tinha recortado para as tarefas.
- `owner` tem todas as permissões por curinga; `admin` tem as 16 na lista. A diferença aparece
  se alguém criar uma permissão nova: o `owner` ganha de graça, o `admin` não. É o que o Nest faz
  hoje e o teste fixa isso.
