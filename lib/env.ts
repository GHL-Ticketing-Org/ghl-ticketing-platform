// lib/env.ts
// ============================================================
// CONFIGURACIÓN CENTRAL DE VARIABLES DE ENTORNO
//
// Objetivo: una única fuente de verdad para leer y validar las
// variables de entorno. Si falta algo, el error dice QUÉ falta,
// DÓNDE se configura y QUÉ se rompe; nunca un 500 genérico.
//
// Uso en código de servidor:
//   import { getGmailConfig } from "@/lib/env";
//   const { user, pass } = getGmailConfig();
//
// Verificación manual (no imprime secretos):
//   npm run config:check
// ============================================================

export type EnvGroup =
  | "Base de datos"
  | "Autenticación"
  | "Google Sheets"
  | "Correo (Gmail)"
  | "Supabase Storage"
  | "Seguridad / Crons"
  | "WhatsApp"
  | "Integraciones opcionales"
  | "Entorno";

/** always = obligatoria en cualquier entorno; production = obligatoria en producción. */
export type EnvRequirement = "always" | "production" | "optional";

export interface EnvVarSpec {
  name: string;
  group: EnvGroup;
  requirement: EnvRequirement;
  /** Qué contiene la variable, en una línea. */
  description: string;
  /** Dónde se obtiene / configura. */
  howTo: string;
  /** Qué deja de funcionar si falta. */
  impact: string;
  /** Nunca imprimir el valor en logs ni reportes. */
  secret?: boolean;
  /** Validador de formato: devuelve el problema o null si es correcto. */
  validate?: (value: string) => string | null;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function isPostgresUrl(value: string): boolean {
  return /^postgres(ql)?:\/\//i.test(value);
}

function validateEmail(value: string): string | null {
  return EMAIL_REGEX.test(value)
    ? null
    : "No parece un correo válido (ejemplo: cuenta@gmail.com).";
}

function validateMinLength(min: number) {
  return (value: string): string | null =>
    value.length >= min ? null : `Debe tener al menos ${min} caracteres.`;
}

function validatePositiveInt(value: string): string | null {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0
    ? null
    : "Debe ser un número entero mayor que 0 (milisegundos).";
}

/**
 * Valida el JSON de la Service Account de Google.
 * Devuelve el problema y, si es válido, deja el correo disponible en
 * `parseServiceAccount` para mensajes accionables.
 */
export function validateServiceAccountJson(value: string): {
  error: string | null;
  clientEmail?: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return {
      error:
        'No es un JSON válido. Debe ser el contenido completo del archivo .json de la Service Account (con \\n escapados en "private_key").',
    };
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { error: "El JSON debe ser un objeto con las credenciales de la Service Account." };
  }

  const candidate = parsed as Record<string, unknown>;

  if (candidate.type !== "service_account") {
    return {
      error:
        'El campo "type" debe ser "service_account". ¿Descargaste la clave correcta en Google Cloud?',
    };
  }
  if (typeof candidate.client_email !== "string" || validateEmail(candidate.client_email) !== null) {
    return { error: 'Falta un "client_email" válido en el JSON.' };
  }
  if (typeof candidate.private_key !== "string" || !candidate.private_key.includes("PRIVATE KEY")) {
    return {
      error:
        'Falta "private_key" o no contiene una clave PEM. Vuelve a descargar el JSON desde Google Cloud.',
    };
  }

  return { error: null, clientEmail: candidate.client_email };
}

function validateServiceAccount(value: string): string | null {
  return validateServiceAccountJson(value).error;
}

function validateGoogleSheetId(value: string): string | null {
  // Los IDs de Google Sheets son cadenas largas con letras, números, "-" y "_".
  return /^[A-Za-z0-9_-]{20,}$/.test(value)
    ? null
    : "No parece un ID de Google Sheet. Copia el valor entre /d/ y /edit de la URL del Sheet.";
}

function validateSupabaseUrl(value: string): string | null {
  if (!isValidUrl(value)) return "Debe ser una URL completa (https://<ref>.supabase.co).";
  if (!value.startsWith("https://")) return "Debe usar HTTPS.";
  if (!/\.supabase\.co\/?$/i.test(value)) {
    return "Debe ser la Project URL de Supabase, terminada en .supabase.co (sin /rest/v1).";
  }
  return null;
}

function validateGmailAppPassword(value: string): string | null {
  const compact = value.replace(/\s+/g, "");
  if (compact.length !== 16) {
    return "La contraseña de aplicación de Gmail tiene 16 caracteres (puedes pegarla con o sin espacios).";
  }
  return null;
}

/** Especificación completa. Los nombres siguen el estándar en inglés. */
export const ENV_VARS: readonly EnvVarSpec[] = [
  // ── Base de datos ─────────────────────────────────────────
  {
    name: "DATABASE_URL",
    group: "Base de datos",
    requirement: "always",
    description:
      "Conexión PostgreSQL de Supabase (Transaction pooler, puerto 6543, ?pgbouncer=true).",
    howTo:
      "Supabase → Project Settings → Database → Connection pooling → Transaction. URL-encodea la contraseña si tiene @, # o %.",
    impact:
      "Prisma no puede conectar: login, /admin, checkout, tickets y escáner devuelven 500.",
    secret: true,
    validate: (value) =>
      isPostgresUrl(value)
        ? null
        : "Debe empezar con postgresql:// (o postgres://).",
  },
  {
    name: "DIRECT_URL",
    group: "Base de datos",
    requirement: "production",
    description:
      "Conexión directa/session de Supabase (puerto 5432). Solo se usa para migraciones y db push.",
    howTo:
      "Supabase → Project Settings → Database → Connection string → Session/Direct.",
    impact:
      "prisma migrate deploy / db push y el seed no pueden aplicarse contra la base nueva.",
    secret: true,
    validate: (value) =>
      isPostgresUrl(value) ? null : "Debe empezar con postgresql:// (o postgres://).",
  },

  // ── Autenticación ─────────────────────────────────────────
  {
    name: "AUTH_SECRET",
    group: "Autenticación",
    requirement: "optional",
    description:
      "Secreto de firma de sesiones (Auth.js v5). Se acepta NEXTAUTH_SECRET como alias.",
    howTo: "Genera uno con: npx auth secret (o openssl rand -base64 32).",
    impact: "Las sesiones no se pueden firmar: login roto en todo el panel.",
    secret: true,
    validate: validateMinLength(16),
  },
  {
    name: "NEXTAUTH_SECRET",
    group: "Autenticación",
    requirement: "optional",
    description:
      "Alias legado de AUTH_SECRET. El código usa AUTH_SECRET ?? NEXTAUTH_SECRET.",
    howTo: "Puedes mantener el valor existente si aún no migras a AUTH_SECRET.",
    impact: "Sin efecto si AUTH_SECRET está definido.",
    secret: true,
    validate: validateMinLength(16),
  },
  {
    name: "NEXTAUTH_URL",
    group: "Autenticación",
    requirement: "production",
    description: "URL pública canónica de la aplicación.",
    howTo: "En Vercel: dominio de producción del proyecto (https://...).",
    impact: "Redirecciones de login y enlaces absolutos pueden apuntar al host equivocado.",
    validate: (value) =>
      isValidUrl(value) ? null : "Debe ser una URL completa (https://...).",
  },
  {
    name: "NEXT_PUBLIC_APP_URL",
    group: "Autenticación",
    requirement: "production",
    description:
      "URL pública usada en correos, WhatsApp y enlaces de acceso. Se inlinea en build.",
    howTo: "En Vercel: dominio de producción. Cambiarla exige redeploy.",
    impact: "Los enlaces de tickets/correos pueden apuntar a localhost o al dominio viejo.",
    validate: (value) =>
      isValidUrl(value) ? null : "Debe ser una URL completa (https://...).",
  },
  {
    name: "QR_SECRET",
    group: "Autenticación",
    requirement: "production",
    description: "Secreto de firma de los códigos QR (eventId + zoneId).",
    howTo: "Valor aleatorio largo; no lo cambies con tickets ya emitidos.",
    impact: "Riesgo de QR falsificables o invalidación de los QR ya emitidos.",
    secret: true,
    validate: validateMinLength(16),
  },
  {
    name: "TICKET_ACCESS_SECRET",
    group: "Autenticación",
    requirement: "optional",
    description:
      "Secreto de los enlaces de acceso a tickets. Si falta se usa QR_SECRET.",
    howTo: "Opcional; solo si quieres separar la firma de accesos de la de QR.",
    impact: "Sin efecto: hay fallback a QR_SECRET.",
    secret: true,
    validate: validateMinLength(16),
  },

  // ── Google Sheets ─────────────────────────────────────────
  {
    name: "GOOGLE_SHEET_ID",
    group: "Google Sheets",
    requirement: "production",
    description: "ID del spreadsheet del Data Warehouse.",
    howTo:
      "En la URL del Sheet: docs.google.com/spreadsheets/d/<ESTE_VALOR>/edit.",
    impact:
      "Ventas, confirmaciones y escaneos no se replican; el dashboard BI queda vacío.",
    validate: validateGoogleSheetId,
  },
  {
    name: "GOOGLE_SERVICE_ACCOUNT_JSON",
    group: "Google Sheets",
    requirement: "production",
    description:
      "JSON completo de la Service Account de Google Cloud (una sola línea o multilínea).",
    howTo:
      "Google Cloud → IAM → Service Accounts → tu cuenta → Keys → Add key → JSON.",
    impact:
      "No se puede autenticar con Google Sheets; la sincronización falla con 401/403.",
    secret: true,
    validate: validateServiceAccount,
  },

  // ── Correo ────────────────────────────────────────────────
  {
    name: "GMAIL_USER",
    group: "Correo (Gmail)",
    requirement: "production",
    description: "Cuenta de Gmail que envía los correos (remitente).",
    howTo: "Correo corporativo con verificación en dos pasos habilitada.",
    impact: "No salen tickets, OTP, recordatorios ni reportes por correo.",
    validate: validateEmail,
  },
  {
    name: "GMAIL_APP_PASSWORD",
    group: "Correo (Gmail)",
    requirement: "production",
    description:
      "Contraseña de aplicación de Gmail (16 caracteres), NO la contraseña normal.",
    howTo:
      "Cuenta Google → Seguridad → Verificación en 2 pasos → Contraseñas de aplicaciones.",
    impact: "El SMTP rechaza el login: los correos fallan con 535/534.",
    secret: true,
    validate: validateGmailAppPassword,
  },
  {
    name: "CONTACT_EMAIL",
    group: "Correo (Gmail)",
    requirement: "optional",
    description:
      "Buzón que recibe el formulario de contacto. Si falta se usa GMAIL_USER.",
    howTo: "Opcional.",
    impact: "Sin efecto: hay fallback a GMAIL_USER.",
    validate: validateEmail,
  },
  {
    name: "ACCOUNTING_EMAIL",
    group: "Correo (Gmail)",
    requirement: "optional",
    description:
      "Buzón de contabilidad que recibe los vouchers de pago desde el panel.",
    howTo: "Opcional; si falta se usa ghlpuno.ti@gmail.com (valor histórico).",
    impact: "Sin efecto: hay fallback al buzón histórico.",
    validate: validateEmail,
  },

  // ── Supabase Storage ──────────────────────────────────────
  {
    name: "NEXT_PUBLIC_SUPABASE_URL",
    group: "Supabase Storage",
    requirement: "production",
    description:
      "Project URL de Supabase para imágenes/videos (buckets eventos-images, venues, galeria-feed).",
    howTo: "Supabase → Project Settings → API → Project URL. Se inlinea en build.",
    impact:
      "Subidas de imágenes fallan y las URLs de Storage quedan rotas (catálogo, galería, venues).",
    validate: validateSupabaseUrl,
  },
  {
    name: "SUPABASE_SERVICE_ROLE_KEY",
    group: "Supabase Storage",
    requirement: "production",
    description:
      "service_role key (bypassa RLS). Solo se usa en el servidor para Storage.",
    howTo: "Supabase → Project Settings → API → service_role (nunca exponerla).",
    impact: "Las subidas/borrados de archivos fallan con 401/403.",
    secret: true,
    validate: validateMinLength(20),
  },

  // ── Seguridad / crons ─────────────────────────────────────
  {
    name: "CRON_SECRET",
    group: "Seguridad / Crons",
    requirement: "production",
    description:
      "Bearer token que protege las rutas /api/cron/* (Vercel Cron).",
    howTo: "Valor aleatorio; el mismo debe estar configurado en el cron.",
    impact: "Los crons devuelven 401: no se expiran órdenes ni se reintentan correos/Sheets.",
    secret: true,
    validate: validateMinLength(16),
  },
  {
    name: "INTERNAL_SECRET",
    group: "Seguridad / Crons",
    requirement: "production",
    description:
      "Secreto para llamadas internas (x-internal-secret) a la sincronización de Sheets.",
    howTo: "Valor aleatorio distinto de CRON_SECRET.",
    impact: "Las llamadas internas de sincronización reciben 401.",
    secret: true,
    validate: validateMinLength(16),
  },

  // ── WhatsApp ──────────────────────────────────────────────
  {
    name: "NEXT_PUBLIC_WHATSAPP_EJECUTIVO",
    group: "WhatsApp",
    requirement: "optional",
    description: "Número de WhatsApp ejecutivo mostrado en el sitio (solo dígitos).",
    howTo: "Ejemplo Perú: 51962835818.",
    impact: "El botón de WhatsApp usa el número por defecto del código.",
    validate: (value) =>
      /^\d{8,15}$/.test(value)
        ? null
        : "Debe contener solo dígitos, con código de país (ej. 51962835818).",
  },
  {
    name: "WHATSAPP_BOT_URL",
    group: "WhatsApp",
    requirement: "optional",
    description: "URL del microservicio Baileys (Render).",
    howTo: "Render → servicio whatsapp-bot → URL pública.",
    impact: "Los envíos proactivos de WhatsApp se omiten o usan el valor por defecto.",
    validate: (value) =>
      isValidUrl(value) ? null : "Debe ser una URL completa (https://...).",
  },
  {
    name: "WHATSAPP_BOT_TOKEN",
    group: "WhatsApp",
    requirement: "optional",
    description: "Token compartido con el microservicio para autorizar envíos.",
    howTo: "El mismo valor en Vercel y en Render.",
    impact: "El bot rechaza los envíos con 401.",
    secret: true,
  },
  {
    name: "WHATSAPP_ENABLED",
    group: "WhatsApp",
    requirement: "optional",
    description: 'Interruptor global de WhatsApp. Usa "false" para desactivarlo.',
    howTo: 'Opcional ("true" por defecto).',
    impact: "Sin efecto si no se define.",
    validate: (value) =>
      ["true", "false"].includes(value.toLowerCase())
        ? null
        : 'Solo se acepta "true" o "false".',
  },
  {
    name: "WHATSAPP_BOT_TIMEOUT_MS",
    group: "WhatsApp",
    requirement: "optional",
    description: "Timeout de llamadas al bot en milisegundos.",
    howTo: "Opcional (60000 por defecto).",
    impact: "Sin efecto si no se define.",
    validate: validatePositiveInt,
  },

  // ── Integraciones opcionales ──────────────────────────────
  {
    name: "SERPAPI_KEY",
    group: "Integraciones opcionales",
    requirement: "optional",
    description: "API key de SerpAPI para reseñas de Google.",
    howTo: "serpapi.com → Dashboard → API Key.",
    impact: "El módulo de reseñas de Google no carga datos.",
    secret: true,
  },
  {
    name: "GOOGLE_PLACE_ID",
    group: "Integraciones opcionales",
    requirement: "optional",
    description:
      "Place ID de Google Maps del negocio para importar reseñas con SerpAPI.",
    howTo:
      "Google Maps → ficha del negocio → Place ID (por defecto se usa el del hotel).",
    impact:
      "Sin definir se usa el Place ID del hotel incluido en el código.",
  },

  // Entorno
  {
    name: "E2E_TEST",
    group: "Entorno",
    requirement: "optional",
    description:
      'Con "1" desactiva correos y Sheets para pruebas E2E. NUNCA debe estar en producción.',
    howTo: "Solo en el runner de pruebas.",
    impact: "En producción silenciaría correos y sincronización sin avisar.",
    validate: (value) =>
      value === "1" ? null : 'Solo se acepta "1" (o eliminar la variable).',
  },
] as const;

/** Variables que el código ya no lee. Se avisa si siguen configuradas. */
export const UNUSED_ENV_VARS = [
  "RESEND_API_KEY",
  "RESEND_FROM_EMAIL",
  "SMTP_HOST",
  "SMTP_PORT",
  "SMTP_USER",
  "SMTP_PASS",
  "SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "DATABASE_URL_STAGING",
  "DIRECT_URL_STAGING",
  "SHOPIFY_STORE_DOMAIN",
  "SHOPIFY_STOREFRONT_ACCESS_TOKEN",
] as const;

// ============================================================
// ERRORES
// ============================================================

export class EnvError extends Error {
  readonly envName: string;
  readonly hint?: string;

  constructor(envName: string, message: string, hint?: string) {
    super(`[env] ${message}`);
    this.name = "EnvError";
    this.envName = envName;
    this.hint = hint;
  }
}

// ============================================================
// LECTURA
// ============================================================

export function readEnv(name: string): string | undefined {
  const value = process.env[name];
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

/** Devuelve la variable o lanza un error accionable (sin imprimir el valor). */
export function requireEnv(name: string): string {
  const spec = ENV_VARS.find((item) => item.name === name);
  const value = readEnv(name);

  if (!value) {
    throw new EnvError(
      name,
      `Falta la variable de entorno ${name}.`,
      spec
        ? `${spec.description} ${spec.howTo} Sin ella: ${spec.impact}`
        : undefined
    );
  }

  if (spec?.validate) {
    const problem = spec.validate(value);
    if (problem) {
      throw new EnvError(
        name,
        `La variable ${name} no es válida: ${problem}`,
        spec.howTo
      );
    }
  }

  return value;
}

export function getAuthSecret(): string {
  const secret = readEnv("AUTH_SECRET") ?? readEnv("NEXTAUTH_SECRET");
  if (!secret) {
    throw new EnvError(
      "AUTH_SECRET",
      "Falta AUTH_SECRET (o su alias NEXTAUTH_SECRET).",
      "Genera uno con: npx auth secret. Sin él, las sesiones no se pueden firmar."
    );
  }
  return secret;
}

export function getQrSecret(): string {
  return requireEnv("QR_SECRET");
}

/** Credenciales SMTP. Lanza EnvError claro si falta algo. */
export function getGmailConfig(): { user: string; pass: string } {
  return {
    user: requireEnv("GMAIL_USER"),
    pass: requireEnv("GMAIL_APP_PASSWORD"),
  };
}

export interface GoogleSheetsConfig {
  spreadsheetId: string;
  credentials: {
    type: string;
    client_email: string;
    private_key: string;
    [key: string]: unknown;
  };
  clientEmail: string;
}

/** Configuración de Google Sheets ya validada (JSON parseado). */
export function getGoogleSheetsConfig(): GoogleSheetsConfig {
  const spreadsheetId = requireEnv("GOOGLE_SHEET_ID");
  const rawJson = requireEnv("GOOGLE_SERVICE_ACCOUNT_JSON");
  const { error, clientEmail } = validateServiceAccountJson(rawJson);

  if (error || !clientEmail) {
    throw new EnvError(
      "GOOGLE_SERVICE_ACCOUNT_JSON",
      `GOOGLE_SERVICE_ACCOUNT_JSON no es válido: ${error ?? "falta client_email"}`,
      "Descarga de nuevo la clave JSON de la Service Account en Google Cloud."
    );
  }

  return {
    spreadsheetId,
    credentials: JSON.parse(rawJson),
    clientEmail,
  };
}

/** URL y service_role de Supabase Storage. */
export function getSupabaseStorageConfig(): {
  url: string;
  serviceRoleKey: string;
} {
  return {
    url: requireEnv("NEXT_PUBLIC_SUPABASE_URL"),
    serviceRoleKey: requireEnv("SUPABASE_SERVICE_ROLE_KEY"),
  };
}

export const getGoogleSheetId = (): string => requireEnv("GOOGLE_SHEET_ID");

// ============================================================
// VALIDACIÓN COMPLETA
// ============================================================

export type EnvIssueSeverity = "missing" | "invalid" | "warning";

export interface EnvIssue {
  name: string;
  severity: EnvIssueSeverity;
  group: EnvGroup;
  message: string;
  hint?: string;
}

export interface EnvReport {
  ok: boolean;
  checked: number;
  issues: EnvIssue[];
  /** Datos derivados útiles para diagnóstico (nunca secretos). */
  details: string[];
}

const PLACEHOLDER_REGEX =
  /^(\.\.\.|xxx+|changeme|cambiar|todo|placeholder|\[sensitive\]|<[^>]*>)$/i;

function describeTarget(rawValue: string | undefined): string | null {
  if (!rawValue) return null;

  if (rawValue.startsWith("postgres")) {
    try {
      const url = new URL(rawValue);
      return `host=${url.hostname} db=${url.pathname.replace(/^\//, "") || "postgres"}${
        url.search.includes("pgbouncer=true") ? " pgbouncer=true" : ""
      }`;
    } catch {
      return null;
    }
  }

  if (
    rawValue.length < 200 &&
    !rawValue.includes("\n") &&
    rawValue.includes("@") &&
    rawValue.includes(".iam.gserviceaccount.com")
  ) {
    return `service account=${rawValue}`;
  }

  return null;
}

export interface ValidateEnvOptions {
  /** "cli" exige también las variables de producción. "runtime" usa NODE_ENV. */
  mode?: "cli" | "runtime";
  /** Sobrescribe el entorno (útil en tests). */
  env?: NodeJS.ProcessEnv;
}

export function validateEnvironment(options: ValidateEnvOptions = {}): EnvReport {
  const env = options.env ?? process.env;
  const isProduction =
    options.mode === "cli" ? true : env.NODE_ENV === "production";

  const issues: EnvIssue[] = [];
  const details: string[] = [];
  let checked = 0;

  for (const spec of ENV_VARS) {
    if (spec.requirement === "optional") continue;

    const requiredNow =
      spec.requirement === "always" ||
      (spec.requirement === "production" && isProduction);
    if (!requiredNow) continue;

    checked += 1;
    const rawValue = env[spec.name]?.trim();
    const value = rawValue && rawValue.length > 0 ? rawValue : undefined;

    if (!value) {
      issues.push({
        name: spec.name,
        severity: "missing",
        group: spec.group,
        message: spec.description,
        hint: `${spec.howTo} Sin ella: ${spec.impact}`,
      });
      continue;
    }

    if (PLACEHOLDER_REGEX.test(value)) {
      issues.push({
        name: spec.name,
        severity: "invalid",
        group: spec.group,
        message: "Tiene un valor de ejemplo/placeholder, no una credencial real.",
        hint: spec.howTo,
      });
      continue;
    }

    const problem = spec.validate?.(value) ?? null;
    if (problem) {
      issues.push({
        name: spec.name,
        severity: "invalid",
        group: spec.group,
        message: problem,
        hint: spec.howTo,
      });
      continue;
    }

    const target = describeTarget(value);
    if (target) details.push(`${spec.name}: ${target}`);
  }

  // Regla especial: Auth.js acepta AUTH_SECRET o NEXTAUTH_SECRET.
  checked += 1;
  const authSecretValue =
    env.AUTH_SECRET?.trim() || env.NEXTAUTH_SECRET?.trim() || "";
  if (!authSecretValue) {
    if (isProduction) {
      issues.push({
        name: "AUTH_SECRET",
        severity: "missing",
        group: "Autenticación",
        message: "Falta AUTH_SECRET (o su alias NEXTAUTH_SECRET).",
        hint: "Genera uno con: npx auth secret. Sin él, las sesiones no se pueden firmar.",
      });
    }
  } else if (authSecretValue.length < 16) {
    issues.push({
      name: env.AUTH_SECRET?.trim() ? "AUTH_SECRET" : "NEXTAUTH_SECRET",
      severity: "invalid",
      group: "Autenticación",
      message: "El secreto de sesiones debe tener al menos 16 caracteres.",
      hint: "Genera uno con: npx auth secret (o openssl rand -base64 32).",
    });
  }

  // Advertencias de variables ya no usadas.
  for (const name of UNUSED_ENV_VARS) {
    if (env[name]?.trim()) {
      issues.push({
        name,
        severity: "warning",
        group: "Entorno",
        message: "El código ya no lee esta variable; puedes eliminarla para evitar confusión.",
      });
    }
  }

  // E2E_TEST en producción desactivaría correos y Sheets silenciosamente.
  if (isProduction && env.E2E_TEST?.trim() === "1") {
    issues.push({
      name: "E2E_TEST",
      severity: "warning",
      group: "Entorno",
      message:
        "E2E_TEST=1 en producción: los correos y la sincronización con Sheets quedan desactivados.",
      hint: "Elimina E2E_TEST del entorno de producción.",
    });
  }

  if (env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim()) {
    const serviceAccount = validateServiceAccountJson(
      env.GOOGLE_SERVICE_ACCOUNT_JSON.trim()
    );
    if (serviceAccount.clientEmail) {
      details.push(`Service Account: ${serviceAccount.clientEmail}`);
    }
  }

  if (env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
    try {
      const ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL.trim()).hostname.split(".")[0];
      if (ref) details.push(`Supabase project ref: ${ref}`);
    } catch {
      // El validador de formato ya reporta el problema.
    }
  }

  return {
    ok: issues.every((issue) => issue.severity === "warning"),
    checked,
    issues,
    details,
  };
}

/** Reporte legible: nunca imprime valores secretos. */
export function formatEnvReport(report: EnvReport): string {
  const lines: string[] = [];
  const icons: Record<EnvIssueSeverity, string> = {
    missing: "✖",
    invalid: "✖",
    warning: "⚠",
  };

  lines.push(
    `Verificación de variables de entorno — ${report.checked} obligatorias revisadas`
  );

  if (report.details.length > 0) {
    for (const detail of report.details) lines.push(`  · ${detail}`);
  }

  if (report.issues.length === 0) {
    lines.push("✔ Todas las variables obligatorias están presentes y con formato válido.");
    return lines.join("\n");
  }

  let currentGroup: string | null = null;
  for (const issue of report.issues) {
    if (issue.group !== currentGroup) {
      currentGroup = issue.group;
      lines.push("");
      lines.push(`── ${currentGroup} ──`);
    }
    lines.push(`${icons[issue.severity]} ${issue.name}: ${issue.message}`);
    if (issue.hint) lines.push(`   → ${issue.hint}`);
  }

  const fatal = report.issues.filter((issue) => issue.severity !== "warning");
  lines.push("");
  lines.push(
    fatal.length > 0
      ? `${fatal.length} variable(s) obligatoria(s) con problemas. Corrige y vuelve a ejecutar.`
      : "Sin errores bloqueantes (solo advertencias)."
  );

  return lines.join("\n");
}

/** Reporte en JSON (para CI). No incluye valores. */
export function jsonEnvReport(report: EnvReport): string {
  return JSON.stringify(
    {
      ok: report.ok,
      checked: report.checked,
      details: report.details,
      issues: report.issues.map((issue) => ({
        name: issue.name,
        severity: issue.severity,
        group: issue.group,
        message: issue.message,
        hint: issue.hint,
      })),
    },
    null,
    2
  );
}
