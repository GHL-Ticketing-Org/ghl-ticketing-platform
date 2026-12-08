// lib/access-tokens.ts
// ============================================================
// Tokens de acceso para enlaces privados (tickets y órdenes).
//
// Los códigos son correlativos (GALA-2026-00001), por lo que NO
// sirven como secreto. Estos tokens HMAC permiten que el enlace
// enviado al correo del comprador funcione sin login, sin abrir
// la puerta a que cualquiera enumere códigos ajenos.
//
// El acceso también se permite por sesión (dueño o staff).
// ============================================================

import crypto from "crypto";

function accessSecret(): string {
  return (
    process.env.TICKET_ACCESS_SECRET ??
    process.env.QR_SECRET ??
    process.env.AUTH_SECRET ??
    process.env.NEXTAUTH_SECRET ??
    "ghl-dev-access-secret"
  );
}

function sign(scope: string, code: string): string {
  return crypto
    .createHmac("sha256", accessSecret())
    .update(`${scope}:${code}`)
    .digest("hex")
    .slice(0, 32);
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

export function ticketAccessToken(code: string): string {
  return sign("ticket-access", code);
}

export function isValidTicketAccessToken(
  code: string,
  token: string | null | undefined
): boolean {
  if (!token) return false;
  return safeEqual(ticketAccessToken(code), token);
}

export function orderAccessToken(code: string): string {
  return sign("order-access", code);
}

export function isValidOrderAccessToken(
  code: string,
  token: string | null | undefined
): boolean {
  if (!token) return false;
  return safeEqual(orderAccessToken(code), token);
}

/** Ruta relativa con token, para incluir en correos o redirecciones. */
export function buildTicketUrl(code: string): string {
  return `/ticket/${encodeURIComponent(code)}?k=${ticketAccessToken(code)}`;
}

/**
 * URL del PNG del QR (con logo) para incrustar en correos o enviar
 * por WhatsApp. Incluye el token de acceso en `k`.
 */
export function buildTicketQrUrl(code: string): string {
  return `/api/ticket/${encodeURIComponent(code)}/qr?k=${ticketAccessToken(code)}`;
}

export function buildOrderUrl(code: string): string {
  return `/orden/${encodeURIComponent(code)}?k=${orderAccessToken(code)}`;
}
