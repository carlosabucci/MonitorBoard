-- Ciclos de pulse (#1073).
--
-- A pesquisa semanal do `PulseSurvey` é uma linha de agregado por semana: não guarda
-- pergunta, convidado nem resposta, então não há como comparar dois ciclos. O ciclo é o
-- que dá identidade a uma rodada da pesquisa.
--
-- **Perguntas e convidados são congelados no ciclo**, não lidos do cadastro na hora de
-- calcular: se a pergunta muda de texto ou de escala, comparar dois ciclos viraria
-- comparação de coisas diferentes, e a taxa de resposta é `respostas / convidados do
-- ciclo`, não a equipe de hoje.
--
-- Um ciclo aberto por vez (índice único parcial): abrir outro fecha o anterior na mesma
-- transação, e o fechado não recebe resposta nova. O histórico não é apagado.

DO $$ BEGIN
    CREATE TYPE "PulseCycleStatus" AS ENUM ('aberto', 'fechado');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PulseCycle" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "endsAt" TIMESTAMP(3),
    "status" "PulseCycleStatus" NOT NULL DEFAULT 'aberto',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closedAt" TIMESTAMP(3),
    CONSTRAINT "PulseCycle_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PulseCycle_aberto_key"
    ON "PulseCycle"("status") WHERE "status" = 'aberto';

CREATE INDEX IF NOT EXISTS "PulseCycle_startsAt_idx" ON "PulseCycle"("startsAt" DESC);

DO $$ BEGIN
    ALTER TABLE "PulseCycle" ADD CONSTRAINT "PulseCycle_createdById_fkey"
        FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PulseCycleQuestion" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "text" TEXT NOT NULL,
    "maxScore" INTEGER NOT NULL,
    CONSTRAINT "PulseCycleQuestion_pkey" PRIMARY KEY ("id")
);

-- A posição é a ordem da tela e o nome da pergunta na comparação: duas iguais no mesmo
-- ciclo deixariam a comparação ambígua.
CREATE UNIQUE INDEX IF NOT EXISTS "PulseCycleQuestion_cycleId_position_key"
    ON "PulseCycleQuestion"("cycleId", "position");

DO $$ BEGIN
    ALTER TABLE "PulseCycleQuestion" ADD CONSTRAINT "PulseCycleQuestion_cycleId_fkey"
        FOREIGN KEY ("cycleId") REFERENCES "PulseCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PulseCycleGuest" (
    "cycleId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    CONSTRAINT "PulseCycleGuest_pkey" PRIMARY KEY ("cycleId", "userId")
);

DO $$ BEGIN
    ALTER TABLE "PulseCycleGuest" ADD CONSTRAINT "PulseCycleGuest_cycleId_fkey"
        FOREIGN KEY ("cycleId") REFERENCES "PulseCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "PulseCycleGuest" ADD CONSTRAINT "PulseCycleGuest_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "PulseCycleAnswer" (
    "id" TEXT NOT NULL,
    "cycleId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "score" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PulseCycleAnswer_pkey" PRIMARY KEY ("id")
);

-- Uma resposta por pergunta por pessoa: responder de novo corrige a nota, não soma outra.
CREATE UNIQUE INDEX IF NOT EXISTS "PulseCycleAnswer_questionId_userId_key"
    ON "PulseCycleAnswer"("questionId", "userId");

CREATE INDEX IF NOT EXISTS "PulseCycleAnswer_cycleId_idx" ON "PulseCycleAnswer"("cycleId");

DO $$ BEGIN
    ALTER TABLE "PulseCycleAnswer" ADD CONSTRAINT "PulseCycleAnswer_cycleId_fkey"
        FOREIGN KEY ("cycleId") REFERENCES "PulseCycle"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "PulseCycleAnswer" ADD CONSTRAINT "PulseCycleAnswer_questionId_fkey"
        FOREIGN KEY ("questionId") REFERENCES "PulseCycleQuestion"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "PulseCycleAnswer" ADD CONSTRAINT "PulseCycleAnswer_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
