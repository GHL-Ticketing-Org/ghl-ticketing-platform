// lib/zone-display.ts
// Decide si la zona del ticket aporta información al personal.
// No participa en la validación del escaneo: solo controla la etiqueta visual.

const CONSUMPTION_MARKERS = ["consumo", "voucher", "kermes"];

const GENERIC_SINGLE_ZONES = new Set([
  "general",
  "unica",
  "unico",
  "entrada general",
  "zona general",
  "sin zona",
  "principal",
]);

function normalizeZoneName(value?: string | null): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

/** Zonas de consumo (Kermés / vouchers) no representan una entrada real. */
export function isConsumptionZoneName(name?: string | null): boolean {
  const normalized = normalizeZoneName(name);
  if (!normalized) return true;
  return CONSUMPTION_MARKERS.some((marker) => normalized.includes(marker));
}

/**
 * Muestra la zona solo cuando el evento tiene entradas diferenciadas.
 *
 * - FREE_ENTRY / RESERVATION: sin entradas por zona -> ocultar.
 * - Una sola zona (aunque se llame "VIP") -> ocultar.
 * - Varias zonas reales -> mostrar.
 * - Sin conteo disponible -> ocultar nombres genéricos de una sola zona.
 */
export function shouldShowZoneLabel(params: {
  zoneName?: string | null;
  zoneCount?: number | null;
  accessModel?: string | null;
  isFreeEntry?: boolean;
}): boolean {
  const { zoneName, zoneCount, accessModel, isFreeEntry } = params;

  if (
    isFreeEntry ||
    accessModel === "FREE_ENTRY" ||
    accessModel === "RESERVATION"
  ) {
    return false;
  }

  if (isConsumptionZoneName(zoneName)) return false;

  if (typeof zoneCount === "number") return zoneCount > 1;

  return !GENERIC_SINGLE_ZONES.has(normalizeZoneName(zoneName));
}
