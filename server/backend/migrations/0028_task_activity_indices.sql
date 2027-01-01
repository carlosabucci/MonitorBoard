-- Os índices que faltavam para a lista de tarefas e para o feed de atividade.
--
-- `Task(projectId, status)`: a tela do projeto filtra as duas colunas juntas e nenhum
-- índice cobria o par. `Task(creatorId)`: a lista e a contagem recortam por criador para
-- quem não é admin. `Activity(createdAt)`: o feed é sempre "mais recente primeiro".
--
-- Idempotente de propósito: num banco onde o Prisma já criou os índices, estas linhas não
-- fazem nada. O `schema.prisma` espelha o par (projectId, status), que é índice novo.

CREATE INDEX IF NOT EXISTS "Task_projectId_status_idx" ON "Task"("projectId", "status");
CREATE INDEX IF NOT EXISTS "Task_creatorId_idx" ON "Task"("creatorId");
CREATE INDEX IF NOT EXISTS "Activity_createdAt_idx" ON "Activity"("createdAt");
