// lib/google-sheets-errors.ts
// ============================================================
// Traducción de errores de Google Sheets a mensajes accionables.
// Un 403 casi siempre significa que el Sheet no está compartido con
// la Service Account; un 404, que GOOGLE_SHEET_ID no existe o la
// pestaña fue borrada. Centralizarlo evita mensajes genéricos.
// ============================================================

export function getSheetsErrorStatus(error: unknown): number | null {
  const candidate = error as {
    code?: number | string;
    status?: number;
    response?: { status?: number };
  };

  const raw =
    candidate?.response?.status ??
    candidate?.status ??
    (typeof candidate?.code === "number"
      ? candidate.code
      : Number(candidate?.code));

  return Number.isFinite(raw) ? Number(raw) : null;
}

export function getSheetsErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error ?? "");
  }
}

export function isSheetsPermissionError(error: unknown): boolean {
  if (getSheetsErrorStatus(error) === 403) return true;

  const message = getSheetsErrorMessage(error).toLowerCase();
  return (
    message.includes("permission_denied") ||
    message.includes("permission denied") ||
    message.includes("caller does not have permission") ||
    message.includes("the caller does not have permission") ||
    message.includes("insufficient permissions")
  );
}

export function isSheetsNotFoundError(error: unknown): boolean {
  if (getSheetsErrorStatus(error) === 404) return true;

  const message = getSheetsErrorMessage(error).toLowerCase();
  return (
    message.includes("requested entity was not found") ||
    message.includes("not found") ||
    message.includes("unable to parse range")
  );
}

/**
 * Devuelve un mensaje claro y accionable para errores de configuración
 * de Sheets, o `null` si el error no es de ese tipo (se propaga original).
 */
export function describeSheetsError(
  error: unknown,
  context: { spreadsheetId?: string; clientEmail?: string; tabName?: string } = {}
): string | null {
  const sheetRef = context.spreadsheetId
    ? `el Sheet ${context.spreadsheetId}`
    : "el Google Sheet configurado";

  if (isSheetsPermissionError(error)) {
    const account = context.clientEmail
      ? `Comparte ${sheetRef} con la Service Account ${context.clientEmail} con permiso de Editor.`
      : "Comparte el Sheet con el correo de la Service Account (client_email de GOOGLE_SERVICE_ACCOUNT_JSON) con permiso de Editor.";

    return `Google Sheets rechazó el acceso (403 PERMISSION_DENIED). ${account} Luego verifica que GOOGLE_SHEET_ID sea el ID correcto y vuelve a sincronizar.`;
  }

  if (isSheetsNotFoundError(error)) {
    return `No se encontró ${sheetRef}${
      context.tabName ? ` o la pestaña "${context.tabName}"` : ""
    } (404). Revisa GOOGLE_SHEET_ID: es el valor entre /d/ y /edit en la URL del Sheet.`;
  }

  return null;
}

/** Error listo para lanzar, con el mensaje accionable si aplica. */
export function toSheetsError(
  error: unknown,
  context: { spreadsheetId?: string; clientEmail?: string; tabName?: string } = {}
): Error {
  const friendly = describeSheetsError(error, context);
  if (friendly) {
    const wrapped = new Error(friendly);
    (wrapped as Error & { cause?: unknown }).cause = error;
    return wrapped;
  }
  return error instanceof Error ? error : new Error(getSheetsErrorMessage(error));
}

export function isRetryableSheetsError(error: unknown): boolean {
  const status = getSheetsErrorStatus(error);
  if (status !== null && [408, 429, 500, 502, 503, 504].includes(status)) {
    return true;
  }

  const message = getSheetsErrorMessage(error).toLowerCase();

  return [
    "rate limit",
    "ratelimit",
    "quota",
    "backend error",
    "backenderror",
    "internal error",
    "internalerror",
    "timeout",
    "timed out",
    "deadline exceeded",
    "temporarily unavailable",
    "service unavailable",
  ].some((pattern) => message.includes(pattern));
}
