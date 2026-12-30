-- Anexo privado (#956, peça A).
--
-- O binário não fica no banco: fica no balde, com a chave opaca em `<purpose>/<aaaa>/<mm>/<uuid>`.
-- A linha guarda o que a API precisa para autorizar e conferir: de quem é, para que serve,
-- nome original, tipo real, tamanho e o hash.
--
-- `sha256` e `completedAt` nascem nulos: a linha é criada quando a URL de upload é assinada,
-- e só vira anexo de verdade no `complete`, quando o cliente informa o hash e o objeto
-- existe no balde. O que ficou sem completar é varrido e apagado — por isso as duas colunas,
-- e não só o hash.
--
-- `deletedAt` é marca lógica primeiro, objeto depois: apagar o objeto é o job de limpeza,
-- e a linha continua contando para a trilha até o objeto sumir.

DO $$ BEGIN
    CREATE TYPE "AttachmentPurpose" AS ENUM ('recibo', 'documento', 'avatar');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Attachment" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "purpose" "AttachmentPurpose" NOT NULL,
    "key" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "byteSize" INTEGER NOT NULL,
    "sha256" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "Attachment_pkey" PRIMARY KEY ("id")
);

-- A chave é o caminho no balde: duas linhas não podem apontar para o mesmo objeto.
CREATE UNIQUE INDEX IF NOT EXISTS "Attachment_key_key" ON "Attachment"("key");

CREATE INDEX IF NOT EXISTS "Attachment_ownerId_createdAt_idx"
    ON "Attachment"("ownerId", "createdAt" DESC);

DO $$ BEGIN
    ALTER TABLE "Attachment" ADD CONSTRAINT "Attachment_ownerId_fkey"
        FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
