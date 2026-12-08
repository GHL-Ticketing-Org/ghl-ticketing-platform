// lib/phone.ts
// ============================================================
// Utilidades de teléfono compartidas por cliente y servidor.
// Módulo independiente para evitar acoplar el perfil/OTP a
// lib/utils.ts (y facilitar el hot-reload en desarrollo).
// ============================================================

export const INTERNATIONAL_PHONE_REGEX = /^[1-9]\d{9,14}$/;

/**
 * Normaliza un teléfono a solo dígitos, agregando el código de país
 * (Perú +51 por defecto) cuando el cliente escribe un número local.
 * Acepta espacios, guiones, paréntesis, "+51" y prefijos "00".
 *
 * Ej.: "987 654 321" -> "51987654321"; "+51 987654321" -> "51987654321".
 */
export function normalizePhoneNumber(value: unknown): string {
  let digits = String(value ?? "").replace(/\D/g, "");
  if (!digits) return "";

  if (digits.startsWith("00")) digits = digits.slice(2);
  digits = digits.replace(/^0+/, "");

  if (digits.length > 0 && digits.length < 10) {
    digits = `51${digits}`;
  }

  return digits;
}

/**
 * Validación permisiva: acepta números internacionales de 9 a 15
 * dígitos después de normalizar (con +51 agregado si es local).
 */
export function isValidPhoneNumber(value: unknown): boolean {
  const normalized = normalizePhoneNumber(value);
  return normalized.length >= 9 && normalized.length <= 15;
}
