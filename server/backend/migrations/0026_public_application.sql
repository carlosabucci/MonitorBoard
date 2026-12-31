-- Link público de candidatura por vaga (#966).
--
-- Divulgar vaga hoje é copiar texto e receber currículo por mensagem. O link público é a
-- porta de entrada do candidato: rota sem sessão, token na URL, e a candidatura cai na
-- tabela `Candidate` que o Prisma já define.
--
-- `Candidate` aqui é paridade com `model Candidate` do `schema.prisma`: mesmas colunas,
-- mesma chave única (`hiringRoleId`, `email`) e os mesmos índices. O Rust não criava essa
-- tabela ainda porque nenhuma fatia dele lia candidato; esta é a primeira.
--
-- `HiringPublicLink` é nova dos dois lados: um link vivo por vaga (índice único parcial),
-- revogável, com prazo próprio. O link também morre quando a vaga fecha — isso é regra de
-- leitura, não coluna, para não depender de alguém lembrar de revogar.

CREATE TABLE IF NOT EXISTS "Candidate" (
    "id" TEXT NOT NULL,
    "hiringRoleId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "source" TEXT NOT NULL DEFAULT 'site',
    "linkedinUrl" TEXT,
    "resumeAttachmentId" TEXT,
    "stage" "HiringStage" NOT NULL DEFAULT 'screening',
    "stageChangedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "rejectedReason" TEXT,
    "consentAt" TIMESTAMP(3),
    "retentionUntil" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Candidate_pkey" PRIMARY KEY ("id")
);

-- A mesma pessoa não entra duas vezes na mesma vaga; em vagas diferentes, sim.
CREATE UNIQUE INDEX IF NOT EXISTS "Candidate_hiringRoleId_email_key"
    ON "Candidate"("hiringRoleId", "email");

CREATE INDEX IF NOT EXISTS "Candidate_hiringRoleId_stage_idx"
    ON "Candidate"("hiringRoleId", "stage");

CREATE INDEX IF NOT EXISTS "Candidate_hiringRoleId_stageChangedAt_idx"
    ON "Candidate"("hiringRoleId", "stageChangedAt");

-- O job de descarte varre por prazo de retenção.
CREATE INDEX IF NOT EXISTS "Candidate_retentionUntil_idx" ON "Candidate"("retentionUntil");

DO $$ BEGIN
    ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_hiringRoleId_fkey"
        FOREIGN KEY ("hiringRoleId") REFERENCES "HiringRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "HiringPublicLink" (
    "id" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "HiringPublicLink_pkey" PRIMARY KEY ("id")
);

-- O token é a credencial do candidato: dois iguais seriam duas vagas no mesmo endereço.
CREATE UNIQUE INDEX IF NOT EXISTS "HiringPublicLink_token_key"
    ON "HiringPublicLink"("token");

-- Um link vivo por vaga: gerar de novo rotaciona, e o endereço antigo para de valer.
CREATE UNIQUE INDEX IF NOT EXISTS "HiringPublicLink_roleId_vivo_key"
    ON "HiringPublicLink"("roleId") WHERE "revokedAt" IS NULL;

DO $$ BEGIN
    ALTER TABLE "HiringPublicLink" ADD CONSTRAINT "HiringPublicLink_roleId_fkey"
        FOREIGN KEY ("roleId") REFERENCES "HiringRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
