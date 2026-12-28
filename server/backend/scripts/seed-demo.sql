-- Dados de demonstracao do contrato (#19, fatia 2): 1 owner, 1 admin, 1 employee,
-- 1 projeto e 12 tarefas cobrindo os 5 status e as 4 prioridades.
-- Rodar depois das migrations: psql "$DATABASE_URL" -f scripts/seed-demo.sql

INSERT INTO "User" ("id", "name", "initials") VALUES
    ('u-owner', 'Ana Owner', 'AO'),
    ('u-admin', 'Bruno Admin', 'BA'),
    ('u-employee', 'Carla Employee', 'CE')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "Project" ("id", "name") VALUES ('p-demo', 'Projeto Demo')
ON CONFLICT ("id") DO NOTHING;

INSERT INTO "Task" ("id", "title", "tag", "status", "priority", "creatorId", "assigneeId", "projectId", "updatedAt")
SELECT
    't-' || n,
    'Tarefa ' || n,
    'Geral',
    (ARRAY['todo', 'in_progress', 'review', 'done', 'cancelled'])[(n % 5) + 1]::"TaskStatus",
    (ARRAY['low', 'medium', 'high', 'urgent'])[(n % 4) + 1]::"TaskPriority",
    'u-owner',
    CASE WHEN n % 3 = 0 THEN 'u-employee' ELSE 'u-admin' END,
    'p-demo',
    CURRENT_TIMESTAMP
FROM generate_series(1, 12) AS n
ON CONFLICT ("id") DO NOTHING;
