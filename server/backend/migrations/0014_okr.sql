-- OKR (#317): o objetivo e o progresso.
--
-- Backfill da paridade: o schema Prisma em server/nest-api/prisma/schema.prisma é a
-- referência, e estas tabelas existiam só nele. Tudo é `IF NOT EXISTS` (e o enum é
-- criado dentro de um `DO` que engole o `duplicate_object`): num banco onde o Prisma já
-- criou a tabela, a migration não falha e não mexe em nada.

CREATE TABLE IF NOT EXISTS "OKR" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "colorClass" TEXT NOT NULL DEFAULT 'okr-blue',
    "quarter" TEXT NOT NULL DEFAULT 'Q1',
    "year" INTEGER NOT NULL DEFAULT 2025,
    "projectId" TEXT,
    "scope" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "OKR_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "OKR_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "OKR_projectId_idx" ON "OKR"("projectId");
