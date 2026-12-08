// lib/codes.ts
// ============================================================
// Generación de códigos correlativos por evento (PR-4).
// Formato:
//   Orden:   ORD-{PREFIX}-{AÑO}-{00001}
//   Ticket:  {PREFIX}-{AÑO}-{00001}
//   Voucher: VCH-{PREFIX}-{AÑO}-{00001}
// El correlativo se calcula contando registros del evento + 1.
// ============================================================

export function normalizePrefix(value?: string | null): string | null {
  if (!value) return null;

  const clean = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 12);

  return clean || null;
}

export function resolveEventPrefix(
  prefix?: string | null,
  slug?: string | null
): string {
  return normalizePrefix(prefix) ?? normalizePrefix(slug) ?? "EVT";
}

export function getEventYear(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Lima",
    year: "numeric",
  }).formatToParts(date);

  const year = Number(parts.find((part) => part.type === "year")?.value);
  return Number.isFinite(year) ? year : date.getUTCFullYear();
}

export function formatSequence(value: number): string {
  return String(Math.max(1, Math.trunc(value))).padStart(5, "0");
}

export function formatOrderCode(
  prefix: string,
  year: number,
  sequence: number
): string {
  return `ORD-${prefix}-${year}-${formatSequence(sequence)}`;
}

export function formatTicketCode(
  prefix: string,
  year: number,
  sequence: number
): string {
  return `${prefix}-${year}-${formatSequence(sequence)}`;
}

export function formatVoucherCode(
  prefix: string,
  year: number,
  sequence: number
): string {
  return `VCH-${prefix}-${year}-${formatSequence(sequence)}`;
}
