-- Modelos de comunicado (#1083).
--
-- Modelo é o texto que se repete: o aviso de manutenção, o de fim de trimestre, o de
-- boas-vindas. Não é comunicado publicado: não entra na lista, não conta no total e não
-- dispara notificação — é só o rascunho que já vem escrito.
--
-- O comunicado criado a partir de um modelo **guarda o próprio texto**: não há referência
-- viva aqui, e apagar o modelo não toca em comunicado nenhum.
--
-- `channel` e `audience` são sugestão para a tela ("canal e público sugerido"); o
-- comunicado em si não tem esses campos, então eles ficam no modelo e não são copiados.

CREATE TABLE IF NOT EXISTS "AnnouncementTemplate" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "tag" TEXT NOT NULL DEFAULT 'Update',
    "tagBg" TEXT NOT NULL DEFAULT 'var(--blue-tint)',
    "tagColor" TEXT NOT NULL DEFAULT 'var(--blue)',
    "channel" TEXT,
    "audience" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "AnnouncementTemplate_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AnnouncementTemplate_createdAt_idx"
    ON "AnnouncementTemplate"("createdAt" DESC);

DO $$ BEGIN
    ALTER TABLE "AnnouncementTemplate" ADD CONSTRAINT "AnnouncementTemplate_createdById_fkey"
        FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
