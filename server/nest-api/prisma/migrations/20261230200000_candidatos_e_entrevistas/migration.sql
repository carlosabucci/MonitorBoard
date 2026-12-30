-- Candidatos, histórico de etapa e entrevistas (#963).
--
-- A tela de recrutamento mostrava candidato em coluna, mas o dado era de
-- exemplo: não havia modelo. Aqui entra o mínimo que a vaga precisa no dia a
-- dia — quem são os candidatos, em que etapa cada um está, o que saiu de cada
-- entrevista e desde quando a etapa não muda.
--
-- `stage` reaproveita o enum `HiringStage` que a vaga já usa: as duas colunas
-- falam das mesmas etapas, e um enum paralelo divergiria na primeira mudança.
--
-- `onDelete: Cascade` do candidato para a vaga, do histórico e da entrevista
-- para o candidato: nada disso existe fora do pai.

-- CreateTable
CREATE TABLE "Candidate" (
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

-- CreateTable
CREATE TABLE "CandidateStageEvent" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "from" "HiringStage",
    "to" "HiringStage" NOT NULL,
    "byId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "note" TEXT,

    CONSTRAINT "CandidateStageEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Interview" (
    "id" TEXT NOT NULL,
    "candidateId" TEXT NOT NULL,
    "scheduledAt" TIMESTAMP(3) NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 60,
    "kind" TEXT NOT NULL DEFAULT 'entrevista',
    "meetingUrl" TEXT,
    "notes" TEXT,
    "interviewerIds" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Interview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Candidate_hiringRoleId_email_key" ON "Candidate"("hiringRoleId", "email");

-- CreateIndex
CREATE INDEX "Candidate_hiringRoleId_stage_idx" ON "Candidate"("hiringRoleId", "stage");

-- CreateIndex
CREATE INDEX "Candidate_hiringRoleId_stageChangedAt_idx" ON "Candidate"("hiringRoleId", "stageChangedAt");

-- CreateIndex
CREATE INDEX "CandidateStageEvent_candidateId_at_idx" ON "CandidateStageEvent"("candidateId", "at");

-- CreateIndex
CREATE INDEX "Interview_candidateId_scheduledAt_idx" ON "Interview"("candidateId", "scheduledAt");

-- AddForeignKey
ALTER TABLE "Candidate" ADD CONSTRAINT "Candidate_hiringRoleId_fkey" FOREIGN KEY ("hiringRoleId") REFERENCES "HiringRole"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateStageEvent" ADD CONSTRAINT "CandidateStageEvent_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CandidateStageEvent" ADD CONSTRAINT "CandidateStageEvent_byId_fkey" FOREIGN KEY ("byId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Interview" ADD CONSTRAINT "Interview_candidateId_fkey" FOREIGN KEY ("candidateId") REFERENCES "Candidate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
