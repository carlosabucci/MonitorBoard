-- Índice da contagem de conclusão por período no relatório (#156).
--
-- A referência é o schema Prisma em server/nest-api/prisma/schema.prisma: nome, coluna
-- e ordem seguem o `@@index` de `Task`. `Task.status` é igualdade e `Task.completedAt`
-- é faixa, então a coluna de igualdade vem primeiro.
--
-- Sem número medido: a medição fica com a #167, que roda carga de verdade.
-- `IF NOT EXISTS` porque um banco já criado pelo Prisma pode ter o mesmo índice: a
-- migration do Rust não pode falhar na subida por causa disso.

CREATE INDEX IF NOT EXISTS "Task_status_completedAt_idx" ON "Task"("status", "completedAt");
