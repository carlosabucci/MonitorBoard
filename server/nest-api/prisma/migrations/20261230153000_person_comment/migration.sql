-- Comentário na página da pessoa (página da pessoa).
--
-- Mesma forma do que a tela mostra (`docs/design/mockups/detalhe.html`, bloco
-- `.comment`): texto, autor e data. Sem título e sem flag de privacidade: a
-- visibilidade é a mesma da página, "só você e o time", então quem lê a página
-- lê o comentário.
--
-- `onDelete: Cascade` nos dois lados: comentário não sobrevive à pessoa apagada
-- nem a quem escreveu. Apagar quem comentou não pode travar a remoção da conta.

-- CreateTable
CREATE TABLE "PersonComment" (
    "id" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "authorId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PersonComment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PersonComment_subjectId_createdAt_idx" ON "PersonComment"("subjectId", "createdAt");

-- AddForeignKey
ALTER TABLE "PersonComment" ADD CONSTRAINT "PersonComment_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PersonComment" ADD CONSTRAINT "PersonComment_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
