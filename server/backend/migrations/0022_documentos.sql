-- Documentos com vencimento e aceite versionado (#962).
--
-- O arquivo em si é o anexo privado da #956: `"attachmentId"` aponta para a linha de
-- `"Attachment"`, e o balde guarda os bytes. Documento é o metadado que o anexo não tem:
-- tipo, de quem é, até quando vale e se exige leitura registrada.
--
-- O aceite é da **versão**, não do documento: publicar a v3 não herda o aceite da v2, e
-- por isso `version` está na chave. O histórico fica — apagar o aceite da v2 destruiria a
-- prova de que a pessoa leu o que estava valendo em julho.
--
-- A linha de `"DocumentAck"` nasce no pedido de aceite (`requestedAt`, `ackedAt` nulo) e
-- vira prova quando a pessoa abre (`ackedAt` preenchido). Uma linha só, dois estados: a
-- lista de pendentes é `ackedAt IS NULL` na versão corrente.

DO $$ BEGIN
    CREATE TYPE "DocumentKind" AS ENUM ('contrato', 'politica', 'licenca', 'certificado', 'outro');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "DocumentScope" AS ENUM ('pessoa', 'empresa');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Document" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "scope" "DocumentScope" NOT NULL,
    "subjectId" TEXT,
    "attachmentId" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "validFrom" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "confidential" BOOLEAN NOT NULL DEFAULT true,
    "requiresAck" BOOLEAN NOT NULL DEFAULT false,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- Documento de pessoa sem pessoa seria um documento de ninguém: o CHECK fecha o par.
DO $$ BEGIN
    ALTER TABLE "Document" ADD CONSTRAINT "Document_scope_subject_check"
        CHECK (("scope" = 'pessoa' AND "subjectId" IS NOT NULL)
            OR ("scope" = 'empresa' AND "subjectId" IS NULL));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "Document" ADD CONSTRAINT "Document_subjectId_fkey"
        FOREIGN KEY ("subjectId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- O anexo não sai por baixo do documento: apagar o arquivo deixaria a linha apontando
-- para o vazio, então o banco recusa até alguém decidir o que fazer com o documento.
DO $$ BEGIN
    ALTER TABLE "Document" ADD CONSTRAINT "Document_attachmentId_fkey"
        FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "Document" ADD CONSTRAINT "Document_createdById_fkey"
        FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- O check de vencimento varre por faixa de data dentro de um escopo.
CREATE INDEX IF NOT EXISTS "Document_scope_expiresAt_idx" ON "Document"("scope", "expiresAt");

CREATE INDEX IF NOT EXISTS "Document_subjectId_idx" ON "Document"("subjectId");

-- "Quais documentos exigem aceite" é pergunta de tela, não de relatório.
CREATE INDEX IF NOT EXISTS "Document_requiresAck_idx" ON "Document"("requiresAck");

CREATE TABLE IF NOT EXISTS "DocumentAck" (
    "documentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ackedAt" TIMESTAMP(3),
    CONSTRAINT "DocumentAck_pkey" PRIMARY KEY ("documentId", "userId", "version")
);

DO $$ BEGIN
    ALTER TABLE "DocumentAck" ADD CONSTRAINT "DocumentAck_documentId_fkey"
        FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "DocumentAck" ADD CONSTRAINT "DocumentAck_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- As pendências de uma pessoa: o que foi pedido a ela e ela ainda não leu.
CREATE INDEX IF NOT EXISTS "DocumentAck_userId_ackedAt_idx" ON "DocumentAck"("userId", "ackedAt");
