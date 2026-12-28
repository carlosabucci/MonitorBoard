-- Convites de registro (#20, fatia 6).
-- A referencia de paridade e o schema Prisma em server/nest-api/prisma/schema.prisma:
-- nomes de tabela, coluna, tipo e indices seguem o modelo InviteCode.

CREATE TABLE "InviteCode" (
    "code" VARCHAR(9) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "note" VARCHAR(200),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT NOT NULL,
    "usedById" TEXT,
    "revokedById" TEXT,
    CONSTRAINT "InviteCode_pkey" PRIMARY KEY ("code")
);

CREATE INDEX "InviteCode_usedAt_idx" ON "InviteCode"("usedAt");
CREATE INDEX "InviteCode_revokedAt_idx" ON "InviteCode"("revokedAt");
CREATE INDEX "InviteCode_expiresAt_idx" ON "InviteCode"("expiresAt");

ALTER TABLE "InviteCode" ADD CONSTRAINT "InviteCode_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InviteCode" ADD CONSTRAINT "InviteCode_usedById_fkey"
    FOREIGN KEY ("usedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "InviteCode" ADD CONSTRAINT "InviteCode_revokedById_fkey"
    FOREIGN KEY ("revokedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
