-- Seed do teste de contrato (#19, fatia 5): o mesmo banco para o NestJS e para o Rust.
-- Roda sobre o schema do Prisma (prisma db push), não sobre a migration do Rust:
-- é o esquema que a produção usa hoje.
--
--   psql "$DATABASE_URL" -f tests/contract/seed.sql

DELETE FROM "Activity";
DELETE FROM "HrNote";
DELETE FROM "HiringRole";
DELETE FROM "Kudos";
DELETE FROM "Message";
DELETE FROM "PulseSurvey";
DELETE FROM "FeedbackAccess";
DELETE FROM "Feedback";
DELETE FROM "OKR";
DELETE FROM "FinanceTransaction";
DELETE FROM "Notification";
DELETE FROM "CalendarEvent";
DELETE FROM "Task";
DELETE FROM "Project";
DELETE FROM "User";

-- Ids são UUID porque o corpo do POST/PATCH valida `assigneeId`/`projectId` como uuid.
-- O manager e a employee têm hash bcrypt de `Contrato@123`: o contrato de auth precisa
-- de uma senha que as duas APIs aceitem para exercitar login, refresh e troca. O admin
-- não serve porque o bloco de redefinição troca a senha dele antes.
INSERT INTO "User" ("id", "email", "passwordHash", "name", "initials", "roleName", "updatedAt")
VALUES
    ('11111111-1111-4111-8111-111111111111', 'owner@contrato.local', 'nao-usado-no-contrato', 'Ana Owner', 'AO', 'owner', CURRENT_TIMESTAMP),
    ('22222222-2222-4222-8222-222222222222', 'admin@contrato.local', 'nao-usado-no-contrato', 'Bruno Admin', 'BA', 'admin', CURRENT_TIMESTAMP),
    ('33333333-3333-4333-8333-333333333333', 'manager@contrato.local', '$2b$12$8HMwdU8Cpu0N2t04ZZz9a.Hrj3JOFMVkR322RQtO16VUfI54rdD2e', 'Bia Manager', 'BM', 'manager', CURRENT_TIMESTAMP),
    ('44444444-4444-4444-8444-444444444444', 'employee@contrato.local', '$2b$12$8HMwdU8Cpu0N2t04ZZz9a.Hrj3JOFMVkR322RQtO16VUfI54rdD2e', 'Carla Employee', 'CE', 'employee', CURRENT_TIMESTAMP),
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

-- Lançamentos de finanças: três meses, duas categorias de despesa e uma receita.
-- As datas são distintas para a ordem da lista não depender de empate.
INSERT INTO "FinanceTransaction"
    ("id", "description", "amount", "type", "category", "tag", "tagColor", "status", "date", "createdById", "createdAt", "updatedAt")
VALUES
    ('99999999-9999-4999-8999-999999999991', 'Contrato anual', 12000.50, 'revenue', 'Vendas', 'Contrato', 'var(--green)', 'paid', '2026-10-05 12:00:00', '11111111-1111-4111-8111-111111111111', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('99999999-9999-4999-8999-999999999992', 'Servidor', 1500.00, 'expense', 'Infra', 'Mensal', 'var(--orange)', 'paid', '2026-10-20 12:00:00', '11111111-1111-4111-8111-111111111111', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('99999999-9999-4999-8999-999999999993', 'Assinatura', 2400.75, 'revenue', 'Vendas', 'Mensal', 'var(--green)', 'paid', '2026-11-03 12:00:00', '11111111-1111-4111-8111-111111111111', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('99999999-9999-4999-8999-999999999994', 'Anúncios', 800.00, 'expense', 'Marketing', 'Campanha', 'var(--purple)', 'pending', '2026-11-18 12:00:00', '11111111-1111-4111-8111-111111111111', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('99999999-9999-4999-8999-999999999995', 'Projeto', 9500.00, 'revenue', 'Vendas', 'Projeto', 'var(--green)', 'pending', '2026-12-02 12:00:00', '11111111-1111-4111-8111-111111111111', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('99999999-9999-4999-8999-999999999996', 'Equipe', 3200.25, 'expense', 'Pessoas', 'Mensal', 'var(--blue)', 'paid', '2026-12-15 12:00:00', '11111111-1111-4111-8111-111111111111', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Duas mensagens e uma pesquisa de pulse: os relatórios contam mensagens e leem o
-- NPS da última pesquisa.
INSERT INTO "Message" ("id", "subject", "body", "senderId", "createdAt", "updatedAt")
VALUES
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1', 'Contrato', 'Mensagem do contrato',
     '11111111-1111-4111-8111-111111111111', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2', 'Contrato 2', 'Outra mensagem',
     '44444444-4444-4444-8444-444444444444', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "PulseSurvey" ("id", "week", "year", "satisfaction", "responseCount", "totalExpected", "createdAt")
VALUES
    -- A mais recente tem só 2 respondentes: abaixo do mínimo de 3, então
    -- `GET /hr/pulse` tem que devolver os números nulos (não expor resposta
    -- individual por dedução). É o caso que o contrato compara com a Nest.
    ('cccccccc-cccc-4ccc-8ccc-ccccccccccc2', 52, 2026, 60, 2, 20, CURRENT_TIMESTAMP + interval '1 hour'),
    -- A anterior tem 12: é a que dá número para comparar.
    ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', 51, 2026, 74, 12, 20, CURRENT_TIMESTAMP);

-- RH: uma nota (owner escreveu sobre a employee), uma vaga e dois kudos no mês.
INSERT INTO "HrNote" ("id", "subjectId", "authorId", "title", "body", "private", "createdAt", "updatedAt")
VALUES ('aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa', '44444444-4444-4444-8444-444444444444',
        '11111111-1111-4111-8111-111111111111', 'Nota Contrato', 'Combinado no contrato', true,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "HiringRole" ("id", "title", "dept", "stage", "candidateCount", "urgency", "urgencyColor", "open", "createdAt", "updatedAt")
VALUES ('bbbbbbbb-1111-4111-8111-bbbbbbbbbbbb', 'Vaga Contrato', 'Engenharia', 'screening', 2,
        'Normal', 'var(--blue)', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO "Kudos" ("id", "giverId", "toId", "message", "createdAt")
VALUES
    ('dddddddd-1111-4111-8111-dddddddddddd', '11111111-1111-4111-8111-111111111111',
     '44444444-4444-4444-8444-444444444444', 'Mandou bem', CURRENT_TIMESTAMP),
    ('dddddddd-2222-4222-8222-dddddddddddd', '44444444-4444-4444-8444-444444444444',
     '11111111-1111-4111-8111-111111111111', 'Valeu', CURRENT_TIMESTAMP);

-- Feedback: dois relatos (o aberto é da employee, o fechado é do admin) e a lista de
-- acesso com a employee. O owner tem acesso irrestrito e por isso não entra na lista.
INSERT INTO "Feedback"
    ("id", "title", "description", "type", "status", "priority", "authorId", "createdAt", "updatedAt", "resolvedAt")
VALUES
    ('eeeeeeee-1111-4111-8111-eeeeeeeeeeee', 'Botão torto',
     'O botão de salvar sai da tela em 1280px', 'bug_report', 'open', 'high',
     '44444444-4444-4444-8444-444444444444',
     TIMESTAMP '2026-12-20 12:00:00', TIMESTAMP '2026-12-20 12:00:00', NULL),
    ('eeeeeeee-2222-4222-8222-eeeeeeeeeeee', 'Ideia de relatório',
     'Um relatório semanal por e-mail', 'suggestion', 'closed', 'low',
     '22222222-2222-4222-8222-222222222222',
     TIMESTAMP '2026-12-19 12:00:00', TIMESTAMP '2026-12-19 12:00:00', NULL);

INSERT INTO "FeedbackAccess" ("id", "userId", "grantedBy", "grantedAt")
VALUES ('ffffffff-1111-4111-8111-ffffffffffff', '44444444-4444-4444-8444-444444444444',
        '11111111-1111-4111-8111-111111111111', TIMESTAMP '2026-12-18 12:00:00');

-- Tokens de redefinição plantados para o contrato: um por API, porque a troca de
-- senha apaga o token e as duas não podem usar o mesmo.
UPDATE "User" SET "passwordResetToken" = 'cccc1111-1111-4111-8111-cccc11111111',
                  "passwordResetExp" = TIMESTAMP '2027-01-05 12:00:00'
WHERE "id" = '22222222-2222-4222-8222-222222222222';

UPDATE "User" SET "passwordResetToken" = 'cccc2222-2222-4222-8222-cccc22222222',
                  "passwordResetExp" = TIMESTAMP '2027-01-05 12:00:00'
WHERE "id" = '55555555-5555-4555-8555-555555555555';

-- Notificações: uma lida e uma não lida para o owner, uma não lida para a employee.
-- As datas são antigas de propósito: o texto relativo ("Há 2 dias") não pode
-- depender do minuto em que o contrato roda.
INSERT INTO "Notification"
    ("id", "userId", "title", "body", "type", "isNew", "icon", "iconBg", "iconColor", "readAt", "link", "createdAt")
VALUES
    ('aaaa1111-1111-4111-8111-aaaa11111111', '11111111-1111-4111-8111-111111111111',
     'Tarefa atribuída', 'Você recebeu a tarefa do contrato', 'task', true,
     'bell', 'var(--blue-tint)', 'var(--blue)', NULL, '/tarefas',
     TIMESTAMP '2026-12-27 12:00:00'),
    ('aaaa2222-2222-4222-8222-aaaa22222222', '11111111-1111-4111-8111-111111111111',
     'Relatório pronto', 'O relatório semanal está pronto', 'system', false,
     'bell', 'var(--blue-tint)', 'var(--blue)', TIMESTAMP '2026-12-26 12:00:00', NULL,
     TIMESTAMP '2026-12-26 12:00:00'),
    ('aaaa3333-3333-4333-8333-aaaa33333333', '44444444-4444-4444-8444-444444444444',
     'Nova mensagem', 'Você recebeu uma mensagem no inbox', 'message', true,
     'bell', 'var(--blue-tint)', 'var(--blue)', NULL, '/inbox',
     TIMESTAMP '2026-12-25 12:00:00');

-- Dois OKRs com progressos distintos: a lista vem do maior para o menor.
INSERT INTO "OKR" ("id", "title", "description", "progress", "colorClass", "quarter", "year", "scope", "createdAt", "updatedAt")
VALUES
    ('77777777-7777-4777-8777-777777777701', 'Crescer receita', 'Objetivo do contrato', 60, 'okr-blue', 'Q4', 2026, 'company', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('77777777-7777-4777-8777-777777777702', 'Reduzir churn', NULL, 25, 'okr-green', 'Q4', 2026, 'team', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- Sessões por dispositivo do manager: uma usada ontem (Chrome no Windows) e uma que
-- nunca renovou (Firefox no Linux). O `GET /auth/sessions` lista as duas nas duas APIs,
-- com navegador e sistema lidos do agente pela mesma regra.
INSERT INTO "Session"
    ("id", "userId", "refreshTokenHash", "expiresAt", "ip", "userAgent", "createdAt", "lastUsedAt")
VALUES
    ('bbbb1111-1111-4111-8111-bbbb11111111', '33333333-3333-4333-8333-333333333333',
     '$2b$10$abcdefghijklmnopqrstuv0123456789ABCDEFGHIJKLMNOPQRSTU', TIMESTAMP '2027-01-20 12:00:00',
     '203.0.113.10',
     'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
     TIMESTAMP '2026-12-29 09:00:00', TIMESTAMP '2026-12-29 15:00:00'),
    ('bbbb2222-2222-4222-8222-bbbb22222222', '33333333-3333-4333-8333-333333333333',
     '$2b$10$ZYXWVUTSRQPONMLKJIHGFE9876543210KJIHGFEDCBAZYXWVUTSRQ', TIMESTAMP '2027-01-21 12:00:00',
     '203.0.113.11',
     'Mozilla/5.0 (X11; Linux x86_64; rv:121.0) Gecko/20100101 Firefox/121.0',
     TIMESTAMP '2026-12-28 08:00:00', NULL);
