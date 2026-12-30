-- Remoção de nota de RH deixa rastro em `AuditLog` (#158 §7).
--
-- `AuditAction` é enum fechado: a ação nova precisa existir no tipo antes de a
-- linha de auditoria ser gravada. `IF NOT EXISTS` porque o mesmo valor também é
-- criado pela migration do Rust (`server/backend/migrations/0006_hr_note_delete.sql`)
-- quando as duas rodam no mesmo banco.

ALTER TYPE "AuditAction" ADD VALUE IF NOT EXISTS 'hr_note_delete';
