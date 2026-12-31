-- Férias e ausências (#957).
--
-- Numeração: 0027 porque a 0026 é a do link público de candidatura (#966), ainda em
-- revisão quando esta foi escrita. Migração é create-only e idempotente, então a ordem
-- entre as duas não importa.
--
-- Ausência é **dia**, não intervalo de minutos: `startDate` e `endDate` são datas
-- inclusivas, e `days` é calculado no servidor a partir da regra da empresa — nunca
-- enviado pelo cliente, que não decide quantos dias tirou.
--
-- `ausencia_medica` é dado pessoal sensível (LGPD art. 5º, II). A tabela guarda só o tipo
-- e as datas: nada de CID, diagnóstico, médico ou atestado. A visibilidade é regra de
-- leitura, no serviço, e toda leitura por terceiro escreve auditoria.

DO $$ BEGIN
    CREATE TYPE "AbsenceKind" AS ENUM ('ferias', 'folga', 'licenca', 'ausencia_medica');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "AbsenceStatus" AS ENUM ('solicitado', 'aprovado', 'recusado', 'cancelado');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Absence" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "kind" "AbsenceKind" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "days" INTEGER NOT NULL,
    "status" "AbsenceStatus" NOT NULL DEFAULT 'solicitado',
    "note" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Absence_pkey" PRIMARY KEY ("id")
);

-- Fim antes do começo não é ausência: é erro de digitação, e o banco recusa.
DO $$ BEGIN
    ALTER TABLE "Absence" ADD CONSTRAINT "Absence_periodo_check"
        CHECK ("endDate" >= "startDate");
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "Absence" ADD CONSTRAINT "Absence_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "Absence" ADD CONSTRAINT "Absence_approvedById_fkey"
        FOREIGN KEY ("approvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- O saldo soma as aprovadas de uma pessoa num período.
CREATE INDEX IF NOT EXISTS "Absence_userId_startDate_idx" ON "Absence"("userId", "startDate");

-- "Fora hoje" e a fila de pendentes varrem por estado e data.
CREATE INDEX IF NOT EXISTS "Absence_status_startDate_idx" ON "Absence"("status", "startDate");

CREATE TABLE IF NOT EXISTS "AbsenceRule" (
    "kind" "AbsenceKind" NOT NULL,
    "entitlementDays" INTEGER NOT NULL,
    "accrualMonths" INTEGER NOT NULL,
    "minNoticeDays" INTEGER NOT NULL,
    "maxPendingDays" INTEGER NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AbsenceRule_pkey" PRIMARY KEY ("kind")
);

-- A regra de fábrica: trinta dias por ano de casa, quinze dias de antecedência, no máximo
-- trinta dias pendentes de uma vez. Não é direito trabalhista codificado — é o ponto de
-- partida que o RH edita na aba de ausências.
INSERT INTO "AbsenceRule" ("kind", "entitlementDays", "accrualMonths", "minNoticeDays",
    "maxPendingDays", "updatedAt")
VALUES
    ('ferias', 30, 12, 15, 30, CURRENT_TIMESTAMP),
    ('folga', 0, 12, 2, 5, CURRENT_TIMESTAMP),
    ('licenca', 0, 12, 0, 365, CURRENT_TIMESTAMP),
    ('ausencia_medica', 0, 12, 0, 30, CURRENT_TIMESTAMP)
ON CONFLICT ("kind") DO NOTHING;
