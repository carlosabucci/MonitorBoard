-- Rotas e revisão do modelo de recrutamento (#963).
--
-- Três ajustes que a revisão do #1018 apontou, e que fazem sentido juntos:
-- o contador antigo da vaga muda de nome para o plural ficar livre para a lista;
-- o candidato ganha índice de retenção, porque o job de descarte varre por ele;
-- e os entrevistadores deixam de ser lista de ids na entrevista e passam a
-- tabela de ligação, com integridade e índice por pessoa.

-- AlterTable
ALTER TABLE "HiringRole" RENAME COLUMN "candidates" TO "candidateCount";

-- AlterTable
ALTER TABLE "Interview" DROP COLUMN "interviewerIds";

-- CreateTable
CREATE TABLE "InterviewInterviewer" (
    "interviewId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "InterviewInterviewer_pkey" PRIMARY KEY ("interviewId","userId")
);

-- CreateIndex
CREATE INDEX "Candidate_retentionUntil_idx" ON "Candidate"("retentionUntil");

-- CreateIndex
CREATE INDEX "InterviewInterviewer_userId_idx" ON "InterviewInterviewer"("userId");

-- AddForeignKey
ALTER TABLE "InterviewInterviewer" ADD CONSTRAINT "InterviewInterviewer_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewInterviewer" ADD CONSTRAINT "InterviewInterviewer_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
