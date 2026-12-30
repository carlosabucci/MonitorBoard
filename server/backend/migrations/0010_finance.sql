-- Finanças (#317): os lançamentos.
--
-- Backfill da paridade: o schema Prisma em server/nest-api/prisma/schema.prisma é a
-- referência, e estas tabelas existiam só nele. Tudo é `IF NOT EXISTS` (e o enum é
-- criado dentro de um `DO` que engole o `duplicate_object`): num banco onde o Prisma já
-- criou a tabela, a migration não falha e não mexe em nada.

DO $$ BEGIN
    CREATE TYPE "TransactionType" AS ENUM ('revenue', 'expense', 'transfer');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "FinanceTransaction" (
    "id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "amount" DECIMAL(65,30) NOT NULL,
    "type" "TransactionType" NOT NULL,
    "category" TEXT NOT NULL,
    "tag" TEXT NOT NULL DEFAULT 'Geral',
    "tagColor" TEXT NOT NULL DEFAULT 'var(--blue)',
    "status" TEXT,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "FinanceTransaction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "FinanceTransaction_type_idx" ON "FinanceTransaction"("type");
CREATE INDEX IF NOT EXISTS "FinanceTransaction_date_idx" ON "FinanceTransaction"("date");
