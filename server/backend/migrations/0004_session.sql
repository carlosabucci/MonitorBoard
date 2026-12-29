-- Sessão por dispositivo (#502, item 5).
-- A referência de paridade é o modelo `Session` em server/nest-api/prisma/schema.prisma:
-- nomes de tabela, coluna, tipo e índices seguem o Prisma, para o teste de paridade passar.
--
-- O Nest continua lendo `User.refreshToken`: o Rust grava a linha aqui e mantém a coluna
-- em dia, então as duas APIs convivem contra o mesmo banco.

CREATE TABLE "Session" (
    "id"               TEXT NOT NULL,
    "userId"           TEXT NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "expiresAt"        TIMESTAMP(3) NOT NULL,
    "ip"               VARCHAR(45),
    "userAgent"        VARCHAR(200),
    "createdAt"        TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt"       TIMESTAMP(3),
    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

ALTER TABLE "Session"
    ADD CONSTRAINT "Session_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
