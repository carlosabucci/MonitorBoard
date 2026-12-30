-- Comunicados (#317, módulo sem issue própria até aqui).
--
-- A referencia de paridade e o schema Prisma em server/nest-api/prisma/schema.prisma:
-- nome de tabela, coluna, tipo, default, nulidade, indice e chave estrangeira seguem o
-- modelo Announcement. O `id` e gerado pelo store (`gen_random_uuid()::text`), como nas
-- outras tabelas do Rust, porque o Prisma gera no cliente.

CREATE TABLE "Announcement" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "tag" TEXT NOT NULL DEFAULT 'Update',
    "tagBg" TEXT NOT NULL DEFAULT 'var(--blue-tint)',
    "tagColor" TEXT NOT NULL DEFAULT 'var(--blue)',
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "authorId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Announcement_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Announcement_createdAt_idx" ON "Announcement"("createdAt");

ALTER TABLE "Announcement" ADD CONSTRAINT "Announcement_authorId_fkey"
    FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
