-- Fila de aprovação (#956, peça B).
--
-- Um pedido de férias, uma despesa com recibo e (depois) uma compra são o mesmo
-- gesto: alguém pede, o dono decide. Uma tabela só evita três máquinas de estado
-- paralelas e três jeitos de aprovar.
--
-- A FK é tipada, e não um `payload` JSON: cada tipo aponta para a tabela da sua
-- feature. As tabelas de férias (#957), despesa (#958) e compra ainda não existem,
-- então as colunas nascem anuláveis e **sem** FK — cada migration que criar a
-- tabela mãe acrescenta a constraint dela. O CHECK de "exatamente uma preenchida
-- para o tipo" já vale desde agora, então nenhuma linha incoerente entra.
--
-- Tudo idempotente: a tabela nasce igual num banco migrado só pelo Rust e num
-- banco onde o Prisma já criou.

DO $$ BEGIN
    CREATE TYPE "ApprovalKind" AS ENUM ('ferias', 'despesa', 'compra');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "ApprovalDecision" AS ENUM ('pendente', 'aprovado', 'recusado');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- A decisão entra na trilha de auditoria, e a ação é nova no enum do Prisma.
-- `ADD VALUE` não pode ser usado na mesma transação em que é referenciado, e esta
-- migration só declara o valor: quem grava é o serviço, depois.
ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'approval_decision';

CREATE TABLE IF NOT EXISTS "Approval" (
    "id" TEXT NOT NULL,
    "kind" "ApprovalKind" NOT NULL,
    "absenceId" TEXT,
    "expenseId" TEXT,
    "purchaseId" TEXT,
    "requestedById" TEXT NOT NULL,
    "decidedById" TEXT,
    "decision" "ApprovalDecision" NOT NULL DEFAULT 'pendente',
    "reason" TEXT,
    "decidedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Approval_pkey" PRIMARY KEY ("id"),
    -- Exatamente a coluna do tipo, e nenhuma das outras: é o que impede um pedido
    -- de férias apontando para uma despesa.
    CONSTRAINT "Approval_subject_por_tipo" CHECK (
        ("kind" = 'ferias'  AND "absenceId"  IS NOT NULL AND "expenseId" IS NULL AND "purchaseId" IS NULL)
     OR ("kind" = 'despesa' AND "expenseId"  IS NOT NULL AND "absenceId" IS NULL AND "purchaseId" IS NULL)
     OR ("kind" = 'compra'  AND "purchaseId" IS NOT NULL AND "absenceId" IS NULL AND "expenseId" IS NULL)
    ),
    -- Recusa sem motivo é recusa que ninguém entende depois.
    CONSTRAINT "Approval_recusa_com_motivo" CHECK (
        "decision" <> 'recusado' OR ("reason" IS NOT NULL AND "reason" <> '')
    )
);

CREATE INDEX IF NOT EXISTS "Approval_decision_createdAt_idx"
    ON "Approval"("decision", "createdAt" DESC);

CREATE INDEX IF NOT EXISTS "Approval_requestedById_idx"
    ON "Approval"("requestedById");

DO $$ BEGIN
    ALTER TABLE "Approval" ADD CONSTRAINT "Approval_requestedById_fkey"
        FOREIGN KEY ("requestedById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "Approval" ADD CONSTRAINT "Approval_decidedById_fkey"
        FOREIGN KEY ("decidedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
