-- Feedback de entrevista (#963).
--
-- A entrevista existia; o que saía dela, não. Aqui entra o registro de quem
-- entrevistou: nota de 1 a 5, pontos fortes, riscos e a recomendação.
--
-- `@@unique(interviewId, authorId)`: cada entrevistador tem a sua avaliação da
-- mesma conversa — a segunda pessoa não sobrescreve a primeira, e a mesma
-- pessoa reavalia editando a própria linha.
--
-- `recommendation` é enum: a ficha colore e resume por ele, e texto livre
-- divergiria na primeira escrita ("seguir", "Seguir", "sim").
--
-- `onDelete: Cascade` da entrevista para o feedback: avaliação não existe sem
-- a conversa que a gerou. Do autor não: usuário apagado é bloqueado pela FK,
-- como no histórico de etapa.

-- CreateEnum
CREATE TYPE "InterviewRecommendation" AS ENUM ('seguir', 'nao_seguir', 'talvez');

-- CreateTable
CREATE TABLE "InterviewFeedback" (
    "id" TEXT NOT NULL,
    "interviewId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "strengths" TEXT NOT NULL,
    "risks" TEXT NOT NULL,
    "recommendation" "InterviewRecommendation" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InterviewFeedback_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "InterviewFeedback_interviewId_idx" ON "InterviewFeedback"("interviewId");

-- CreateIndex
CREATE UNIQUE INDEX "InterviewFeedback_interviewId_authorId_key" ON "InterviewFeedback"("interviewId", "authorId");

-- AddForeignKey
ALTER TABLE "InterviewFeedback" ADD CONSTRAINT "InterviewFeedback_interviewId_fkey" FOREIGN KEY ("interviewId") REFERENCES "Interview"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InterviewFeedback" ADD CONSTRAINT "InterviewFeedback_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
