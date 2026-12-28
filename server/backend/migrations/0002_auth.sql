-- Autenticacao e conta propria (#20, fatia 1).
-- A referencia de paridade e o schema Prisma em server/nest-api/prisma/schema.prisma:
-- nomes de tipo, coluna e indice seguem o modelo, e os valores dos enums seguem a
-- ordem declarada la. O "User" do 0001 entrou recortado para as tarefas; aqui ele
-- ganha o resto das colunas que a sessao le e grava.

CREATE TYPE "RoleName" AS ENUM (
    'owner',
    'admin',
    'manager',
    'tech_lead',
    'team_lead',
    'hr',
    'recruiter',
    'finance',
    'legal',
    'data_analyst',
    'senior_dev',
    'junior_dev',
    'devops',
    'qa_engineer',
    'senior_designer',
    'junior_designer',
    'senior_pm',
    'junior_pm',
    'employee',
    'intern',
    'pending'
);

CREATE TYPE "AccountStatus" AS ENUM ('active', 'suspended', 'pending', 'deleted');

CREATE TYPE "UserStatus" AS ENUM ('online', 'away', 'offline');

CREATE TYPE "AuditAction" AS ENUM (
    'login',
    'logout',
    'register',
    'password_change',
    'role_change',
    'user_create',
    'user_update',
    'user_delete',
    'user_suspend',
    'task_create',
    'task_update',
    'task_delete',
    'project_create',
    'project_update',
    'project_delete',
    'announcement_create',
    'okr_create',
    'okr_update',
    'finance_view',
    'hr_view',
    'audit_view',
    'settings_update',
    'totp_enable',
    'totp_disable',
    'api_key_create',
    'api_key_revoke',
    'invite_create',
    'invite_revoke'
);

-- Sem default em "email" e "passwordHash": conta sem credencial nao existe. Um banco
-- que ja tenha linhas do recorte antigo precisa de backfill antes desta migracao; no
-- caminho Rust ele nasce vazio.
ALTER TABLE "User"
    ADD COLUMN "email" TEXT NOT NULL,
    ADD COLUMN "passwordHash" TEXT NOT NULL,
    ADD COLUMN "dept" TEXT NOT NULL DEFAULT '',
    ADD COLUMN "avatarUrl" TEXT,
    ADD COLUMN "roleName" "RoleName" NOT NULL DEFAULT 'pending',
    ADD COLUMN "status" "UserStatus" NOT NULL DEFAULT 'offline',
    ADD COLUMN "accountStatus" "AccountStatus" NOT NULL DEFAULT 'active',
    ADD COLUMN "failedLoginCount" INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN "lastFailedLoginAt" TIMESTAMP(3),
    ADD COLUMN "failedLoginResetAt" TIMESTAMP(3),
    ADD COLUMN "twoFactorSecret" TEXT,
    ADD COLUMN "twoFactorEnabled" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "refreshToken" TEXT,
    ADD COLUMN "refreshTokenExp" TIMESTAMP(3),
    ADD COLUMN "passwordResetToken" TEXT,
    ADD COLUMN "passwordResetExp" TIMESTAMP(3),
    ADD COLUMN "emailVerifyToken" TEXT,
    ADD COLUMN "emailVerified" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "lastLoginAt" TIMESTAMP(3),
    ADD COLUMN "lastLoginIp" TEXT,
    ADD COLUMN "preferences" JSONB,
    ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE INDEX "User_roleName_idx" ON "User"("roleName");
CREATE INDEX "User_accountStatus_idx" ON "User"("accountStatus");

CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "action" "AuditAction" NOT NULL,
    "resource" TEXT,
    "resourceId" TEXT,
    "oldValue" JSONB,
    "newValue" JSONB,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AuditLog_userId_idx" ON "AuditLog"("userId");
CREATE INDEX "AuditLog_action_idx" ON "AuditLog"("action");
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
