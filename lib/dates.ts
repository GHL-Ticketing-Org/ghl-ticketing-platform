// lib/dates.ts
// ============================================================
// ZONA HORARIA ÚNICA: America/Lima (UTC-5, sin horario de verano).
// Todo formateo de fechas/horas del sistema debe pasar por aquí.
// ============================================================

export const PERU_TIME_ZONE = "America/Lima";
/** Desfase fijo de Lima respecto a UTC (Perú no aplica DST). */
export const PERU_UTC_OFFSET = "-05:00";

/**
 * @deprecated Usar `new Date()` para persistir instantes absolutos.
 *
 * Antes devolvía una fecha "desplazada" a la pared de Lima. Al guardarse
 * en columnas TIMESTAMP(3) y formatearse luego con America/Lima, ese
 * desplazamiento restaba 5 horas adicionales y producía el desfase en
 * auditoría. Ahora devuelve el instante real; el formateo a Lima se hace
 * con getLimaDate()/getLimaTimestamp().
 */
export function getPeruDate(): Date {
  return new Date();
}

/**
 * Formato fijo `dd/mm/yyyy HH:mm:ss` en America/Lima.
 * Es el formato de auditoría que usan escaneos, Sheets y PDFs.
 */
export function getLimaTimestamp(value: Date | string | number = new Date()): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const p = getPeruParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");

  return `${pad(p.day)}/${pad(p.month)}/${p.year} ${pad(p.hour)}:${pad(
    p.minute
  )}:${pad(p.second)}`;
}

/**
 * Fecha y hora actual (o la indicada) formateada en America/Lima.
 * Es la utilidad global para cualquier registro visible al usuario.
 */
export function getLimaDate(value: Date | string | number = new Date()): string {
  return getLimaTimestamp(value);
}

/** `dd/mm/yyyy HH:mm` en America/Lima (sin segundos). */
export function formatLimaDateTime(
  value: Date | string | number
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  const p = getPeruParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");

  return `${pad(p.day)}/${pad(p.month)}/${p.year} ${pad(p.hour)}:${pad(
    p.minute
  )}`;
}

export function formatPeruDate(date: Date | string): string {
  return new Date(date).toLocaleString("es-PE", {
    timeZone: PERU_TIME_ZONE,
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Partes numéricas de una fecha ya convertida a America/Lima. */
export function getPeruParts(date: Date | string | number) {
  const d = new Date(date);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: PERU_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);

  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
    second: read("second"),
  };
}

/** "Viernes 26 de junio de 2026" en hora Lima. */
export function formatPeruDateLong(date: Date | string): string {
  return new Date(date).toLocaleDateString("es-PE", {
    timeZone: PERU_TIME_ZONE,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** "26/06/2026" en hora Lima. */
export function formatPeruDateShort(date: Date | string): string {
  return new Date(date).toLocaleDateString("es-PE", {
    timeZone: PERU_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** "20:30" en hora Lima. */
export function formatPeruTime(date: Date | string): string {
  return new Date(date).toLocaleTimeString("es-PE", {
    timeZone: PERU_TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** "junio de 2026" en hora Lima (sin depender de la TZ del servidor). */
export function formatPeruMonthYear(date: Date | string): string {
  return new Date(date).toLocaleDateString("es-PE", {
    timeZone: PERU_TIME_ZONE,
    month: "long",
    year: "numeric",
  });
}

/** "06" del día en hora Lima. */
export function getPeruDay(date: Date | string): number {
  return getPeruParts(date).day;
}

/** Convierte un ISO a un valor de <input type="datetime-local"> en hora Lima. */
export function toPeruDateTimeLocal(value?: string | Date | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const p = getPeruParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}T${String(
    p.hour
  ).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`;
}

/** Convierte un ISO a un valor de <input type="date"> en hora Lima. */
export function toPeruDateInput(value?: string | Date | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const p = getPeruParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/**
 * Interpreta fechas de formularios como hora de Lima.
 * "2026-12-31T20:00" (sin zona) → 2026-12-31T20:00:00-05:00.
 * Fechas con "Z" o desfase explícito se respetan tal cual.
 */
export function parsePeruDateTime(value: unknown): Date | null {
  if (value === null || value === undefined || value === "") return null;
  const raw = String(value).trim();

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const date = new Date(`${raw}T00:00:00${PERU_UTC_OFFSET}`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(raw)) {
    const date = new Date(`${raw}${PERU_UTC_OFFSET}`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Inicio del día (00:00:00.000) en America/Lima para un filtro de fecha. */
export function parsePeruDayStart(value: unknown): Date | null {
  return parsePeruDateTime(value);
}

/** Fin del día (23:59:59.999) en America/Lima para un filtro de fecha. */
export function parsePeruDayEnd(value: unknown): Date | null {
  const start = parsePeruDateTime(value);
  if (!start) return null;
  return new Date(start.getTime() + 24 * 60 * 60 * 1000 - 1);
}
