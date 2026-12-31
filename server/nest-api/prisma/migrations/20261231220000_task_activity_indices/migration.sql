-- O par que faltava na lista de tarefas (#auditoria: 60x/900x).
--
-- `Task(projectId)` sozinho já existe desde a `0_init`, mas não serve para o filtro
-- combinado: a tela do projeto filtra `projectId` **e** `status` juntos, e o planejador
-- não usa o índice de uma coluna só para isso.
--
-- `Task_creatorId_idx` e `Activity_createdAt_idx` também já vêm da `0_init`; a migration
-- do Rust (`0028`) as repete com `IF NOT EXISTS` porque num banco migrado só pelo Rust
-- elas podem não existir. Aqui, no Prisma, só o par é novo.

CREATE INDEX "Task_projectId_status_idx" ON "Task"("projectId", "status");
