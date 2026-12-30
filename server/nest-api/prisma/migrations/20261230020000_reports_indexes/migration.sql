-- Índice da contagem de conclusão por período no relatório (#156).
--
-- `Task.status` é igualdade e `Task.completedAt` é faixa, então a coluna de
-- igualdade vem primeiro. Não há número medido ainda: a medição fica com a #167.
-- `Activity.createdAt` já tem índice desde a `0_init`, por isso ele não entra aqui.

CREATE INDEX "Task_status_completedAt_idx" ON "Task"("status", "completedAt");
