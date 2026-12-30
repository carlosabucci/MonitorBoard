-- RH (#317): nota, vaga, pulse e kudos.
--
-- Backfill da paridade: o schema Prisma em server/nest-api/prisma/schema.prisma é a
-- referência, e estas tabelas existiam só nele. Tudo é `IF NOT EXISTS` (e o enum é
-- criado dentro de um `DO` que engole o `duplicate_object`): num banco onde o Prisma já
-- criou a tabela, a migration não falha e não mexe em nada.

DO $$ BEGIN
    CREATE TYPE "HiringStage" AS ENUM ('screening', 'technical', 'interview', 'offer', 'hired', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "HrNote" (
    "id" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "private" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HrNote_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "HrNote_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "HrNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "HrNote_subjectId_idx" ON "HrNote"("subjectId");
CREATE INDEX IF NOT EXISTS "HrNote_authorId_idx" ON "HrNote"("authorId");
CREATE INDEX IF NOT EXISTS "HrNote_createdAt_idx" ON "HrNote"("createdAt");

CREATE TABLE IF NOT EXISTS "HiringRole" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "dept" TEXT NOT NULL,
    "stage" "HiringStage" NOT NULL DEFAULT 'screening',
    "candidates" INTEGER NOT NULL DEFAULT 0,
    "deadline" TIMESTAMP(3),
    "urgency" TEXT NOT NULL DEFAULT 'Normal',
    "urgencyColor" TEXT NOT NULL DEFAULT 'var(--blue)',
    "open" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "HiringRole_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "HiringRole_open_createdAt_idx" ON "HiringRole"("open", "createdAt");

CREATE TABLE IF NOT EXISTS "PulseSurvey" (
    "id" TEXT NOT NULL,
    "week" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "satisfaction" INTEGER NOT NULL DEFAULT 0,
    "workload" INTEGER NOT NULL DEFAULT 0,
    "recognition" INTEGER NOT NULL DEFAULT 0,
    "alignment" INTEGER NOT NULL DEFAULT 0,
    "responseCount" INTEGER NOT NULL DEFAULT 0,
    "totalExpected" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PulseSurvey_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "PulseSurvey_week_year_key" ON "PulseSurvey"("week", "year");

CREATE TABLE IF NOT EXISTS "Kudos" (
    "id" TEXT NOT NULL,
    "giverId" TEXT NOT NULL,
    "toId" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Kudos_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Kudos_giverId_fkey" FOREIGN KEY ("giverId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Kudos_toId_fkey" FOREIGN KEY ("toId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "Kudos_toId_idx" ON "Kudos"("toId");
CREATE INDEX IF NOT EXISTS "Kudos_giverId_idx" ON "Kudos"("giverId");
CREATE INDEX IF NOT EXISTS "Kudos_createdAt_idx" ON "Kudos"("createdAt");
