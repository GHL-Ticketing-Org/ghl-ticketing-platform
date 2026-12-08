-- Migration: add_temp_password
-- Contraseña temporal de un solo cliente, con caducidad de 5 minutos.
-- No modifica passwordHash: la contraseña original queda intacta.

ALTER TABLE "users" ADD COLUMN "tempPassword" TEXT;
ALTER TABLE "users" ADD COLUMN "tempPasswordExpiresAt" TIMESTAMP(3);
