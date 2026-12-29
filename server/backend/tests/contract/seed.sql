-- Seed do teste de contrato (#19, fatia 5): o mesmo banco para o NestJS e para o Rust.
-- Roda sobre o schema do Prisma (prisma db push), não sobre a migration do Rust:
-- é o esquema que a produção usa hoje.
--
--   psql "$DATABASE_URL" -f tests/contract/seed.sql

DELETE FROM "Activity";
DELETE FROM "Notification";
DELETE FROM "CalendarEvent";
DELETE FROM "Task";
DELETE FROM "Project";
DELETE FROM "User";

-- Ids são UUID porque o corpo do POST/PATCH valida `assigneeId`/`projectId` como uuid.
INSERT INTO "User" ("id", "email", "passwordHash", "name", "initials", "roleName", "updatedAt")
VALUES
    ('11111111-1111-4111-8111-111111111111', 'owner@contrato.local', 'nao-usado-no-contrato', 'Ana Owner', 'AO', 'owner', CURRENT_TIMESTAMP),
    ('22222222-2222-4222-8222-222222222222', 'admin@contrato.local', 'nao-usado-no-contrato', 'Bruno Admin', 'BA', 'admin', CURRENT_TIMESTAMP),
    ('33333333-3333-4333-8333-333333333333', 'manager@contrato.local', 'nao-usado-no-contrato', 'Bia Manager', 'BM', 'manager', CURRENT_TIMESTAMP),
    ('44444444-4444-4444-8444-444444444444', 'employee@contrato.local', 'nao-usado-no-contrato', 'Carla Employee', 'CE', 'employee', CURRENT_TIMESTAMP),
    ('55555555-5555-4555-8555-555555555555', 'pending@contrato.local', 'nao-usado-no-contrato', 'Davi Pendente', 'DP', 'pending', CURRENT_TIMESTAMP);

INSERT INTO "Project" ("id", "name", "updatedAt")
VALUES ('66666666-6666-4666-8666-666666666666', 'Projeto Contrato', CURRENT_TIMESTAMP);

-- Doze tarefas com os cinco status e as quatro prioridades. O id é UUID porque as
-- rotas de escrita passam pelo ParseUUIDPipe do Nest.
INSERT INTO "Task"
    ("id", "title", "description", "tag", "status", "priority", "dueDate",
     "creatorId", "assigneeId", "projectId", "updatedAt")
SELECT
    format('00000000-0000-4000-8000-%s', lpad(n::text, 12, '0')),
    'Tarefa ' || n,
    CASE WHEN n % 2 = 0 THEN 'Descrição da tarefa ' || n ELSE NULL END,
    'Geral',
    (ARRAY['todo', 'in_progress', 'review', 'done', 'cancelled'])[(n % 5) + 1]::"TaskStatus",
    (ARRAY['low', 'medium', 'high', 'urgent'])[(n % 4) + 1]::"TaskPriority",
    CASE WHEN n % 2 = 1 THEN TIMESTAMP '2026-01-12 18:00:00' + (n || ' days')::interval ELSE NULL END,
    '11111111-1111-4111-8111-111111111111',
    CASE WHEN n % 3 = 0 THEN '44444444-4444-4444-8444-444444444444'
         ELSE '22222222-2222-4222-8222-222222222222' END,
    '66666666-6666-4666-8666-666666666666',
    CURRENT_TIMESTAMP
FROM generate_series(1, 12) AS n;

-- Um evento de calendário: o criador é o owner e a participante é a employee, então
-- cada um vê o mesmo evento por um caminho diferente (criador e participante).
INSERT INTO "CalendarEvent"
    ("id", "title", "description", "date", "time", "endTime", "color", "type", "creatorId", "createdAt", "updatedAt")
VALUES
    ('77777777-7777-4777-8777-777777777777', 'Reunião Contrato', 'Pauta do contrato',
     '2026-12-29', '10:00', '11:00', 'var(--blue)', 'meeting',
     '11111111-1111-4111-8111-111111111111', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "CalendarEventAttendee" ("id", "eventId", "userId")
VALUES
    ('88888888-8888-4888-8888-888888888888', '77777777-7777-4777-8777-777777777777',
     '44444444-4444-4444-8444-444444444444');
