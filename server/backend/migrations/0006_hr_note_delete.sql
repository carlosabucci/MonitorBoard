-- Remoção de nota de RH deixa rastro em `AuditLog` (#158 §7).
--
-- `AuditAction` é enum fechado (o `CREATE TYPE` está na 0002): a ação nova
-- entra aqui, no fim da lista, igual ao `schema.prisma`. `IF NOT EXISTS` porque
-- o banco do contrato nasce do `prisma db push`, que já traz o valor.

ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'hr_note_delete';
