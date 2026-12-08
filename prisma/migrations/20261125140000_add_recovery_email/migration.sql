-- Migration: add_recovery_email
-- Correo de recuperación para OTP de operaciones sensibles del Admin.

ALTER TABLE "users" ADD COLUMN "recoveryEmail" TEXT;
