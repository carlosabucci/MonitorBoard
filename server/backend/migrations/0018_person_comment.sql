-- Comentário na página da pessoa (#837).
--
-- Backfill da paridade: a tabela nasceu no Prisma e o Rust passou a lê-la com o
-- módulo de time. Mesma forma do que a tela mostra: texto, autor e data, sem
-- título e sem flag de privacidade — a visibilidade é a da página.
--
-- `ON DELETE CASCADE` nos dois lados: comentário não sobrevive à pessoa apagada
-- nem a quem escreveu. Tudo idempotente, como as outras do backfill.

CREATE TABLE IF NOT EXISTS "PersonComment" (
    "id" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PersonComment_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "PersonComment_subjectId_createdAt_idx"
    ON "PersonComment"("subjectId", "createdAt");

DO $$ BEGIN
    ALTER TABLE "PersonComment" ADD CONSTRAINT "PersonComment_subjectId_fkey"
        FOREIGN KEY ("subjectId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "PersonComment" ADD CONSTRAINT "PersonComment_authorId_fkey"
        FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
