// lib/google-sheets.ts
// ============================================================
// GHL LAGO TITICACA — DATA WAREHOUSE & EXECUTIVE BI DASHBOARD
// Google Sheets API v4 — Sincronización en Tiempo Real & Réplica Total
// Paleta Oficial GHL: Azul (#0F4C81), Dorado (#C5A059), Gris (#F4F6F8), Azul Oscuro (#0A1F2E), Blanco (#FFFFFF)
// ============================================================

import { google, sheets_v4 } from "googleapis";
import { prisma } from "@/lib/prisma";
import { getLimaTimestamp } from "@/lib/dates";
import { getPaymentSummary } from "@/lib/payment-summary";
import {
  formatSecurityScanRequirement,
  resolveDoorValidation,
} from "@/lib/payment-summary";
import { getGoogleSheetsConfig } from "@/lib/env";
import {
  getSheetsErrorStatus,
  isRetryableSheetsError,
  toSheetsError,
} from "@/lib/google-sheets-errors";

// --- UTILIDAD DE FECHA Y HORA EXACTA LIMA (GMT-5: DD/MM/YYYY HH:MM:SS) ---
// Delegado en la utilidad global para que Sheets, PDFs, correos y
// auditoría compartan exactamente el mismo formato de America/Lima.
export function formatPeruTs(date?: Date | string | null): string {
  if (!date) return "";
  const d = new Date(date);
  if (isNaN(d.getTime())) return "";
  return getLimaTimestamp(d);
}

// --- PALETA DE COLORES GHL (FORMATO RGB SHEETS 0..1) ---
export const GHL_COLORS = {
  BLUE_NAVY: { red: 15 / 255, green: 76 / 255, blue: 129 / 255 },       // #0F4C81
  GOLD: { red: 197 / 255, green: 160 / 255, blue: 89 / 255 },          // #C5A059
  LIGHT_GRAY: { red: 244 / 255, green: 246 / 255, blue: 248 / 255 },   // #F4F6F8
  WHITE: { red: 1, green: 1, blue: 1 },                                 // #FFFFFF
  DARK_BLUE: { red: 10 / 255, green: 31 / 255, blue: 46 / 255 },       // #0A1F2E
  BORDER_GRAY: { red: 215 / 255, green: 220 / 255, blue: 228 / 255 }, // #D7DCE4
  TEXT_MUTED: { red: 100 / 255, green: 110 / 255, blue: 125 / 255 },
};

// --- CONFIGURACIÓN DE PESTAÑAS (DATA WAREHOUSE GHL) ---
export const SHEET_TABS = {
  DASHBOARD: {
    name: "DASHBOARD",
    index: 0,
    headers: [],
  },
  EVENTOS: {
    name: "EVENTOS",
    index: 1,
    headers: [
      "ID",
      "Título",
      "Tipo",
      "Modelo Acceso",
      "Fecha Inicio",
      "Fecha Fin",
      "Aforo",
      "Estado",
      "Requiere Escaneo Seguridad",
      "Última Ampliación de Aforo",
    ],
  },
  ORDENES: {
    name: "ÓRDENES",
    index: 2,
    headers: [
      "Código",
      "Evento",
      "Comprador",
      "Email",
      "Teléfono",
      "DNI",
      "Total",
      "Estado",
      "Fecha Compra",
      "Fecha Pago",
      "Fecha Validación Contable",
      "Tipo de Pago",
      "Monto Pagado",
      "Saldo Pendiente",
      "Fecha de Adelanto",
      "Requiere Escaneo Seguridad",
      "Validado en Puerta",
      "Tipo de Cliente",
      "Código de Colaborador",
      "Código de Descuento",
      "Descuento Aplicado",
    ],
  },
  TICKETS: {
    name: "TICKETS",
    index: 3,
    headers: [
      "Código",
      "Orden",
      "Evento",
      "Zona",
      "Comprador",
      "Acompañante",
      "Estado",
      "Fecha Creación",
      "Fecha Escaneo",
      "Escaneado Por",
      "Requiere Escaneo Seguridad",
      "Validado en Puerta",
    ],
  },
  CONSUMOS: {
    name: "CONSUMOS",
    index: 4,
    headers: [
      "Orden",
      "Evento",
      "Producto",
      "Cantidad",
      "Precio",
      "Estado de Entrega",
      "Fecha Entrega",
    ],
  },
  AUDITORIA: {
    name: "AUDITORÍA",
    index: 5,
    headers: [
      "ID Entidad",
      "Acción",
      "Entidad",
      "Actor (Staff)",
      "Valor Anterior",
      "Valor Nuevo",
      "Fecha y Hora (Lima)",
      "IP",
      "Resultado",
    ],
  },
  USUARIOS: {
    name: "USUARIOS",
    index: 6,
    headers: ["ID", "Nombre", "Email", "Rol", "Fecha Registro"],
  },
  AMPLIACIONES_AFORO: {
    name: "AMPLIACIONES DE AFORO",
    index: 7,
    headers: [
      "Evento",
      "Entradas Añadidas",
      "Fecha y Hora Exacta (Lima)",
      "Admin",
    ],
  },
  ESCANEOS: {
    name: "ESCANEOS",
    index: 8,
    headers: [
      "Ticket",
      "Evento",
      "Zona",
      "Escaneado por",
      "Fecha y Hora Exacta (Lima)",
      "Resultado",
      "Tipo de Escaneo",
      "Cliente",
      "Ítems Entregados",
      "Producto",
      "Cantidad Entregada",
      "Cantidad Pendiente",
    ],
  },
  RESERVAS: {
    name: "RESERVAS",
    index: 9,
    headers: [
      "Código de Orden",
      "Fecha y Hora (Lima)",
      "Cliente",
      "Total",
      "Estado",
      "Ítems",
      "Método de Pago",
    ],
  },
} as const;

export type TabKey = keyof typeof SHEET_TABS;

// --- MODELOS DE DATOS TIPADOS ---
export interface EventoRow {
  id: string;
  titulo: string;
  tipo: string;
  modeloAcceso?: string;
  fechaInicio: string;
  fechaFin: string;
  aforo: number;
  estado: string;
  requiereEscaneoSeguridad?: boolean;
  /** Etiqueta ya formateada, ej. "+50 (26/11/2026 09:30:00)". */
  ultimaAmpliacionAforo?: string;
}

export interface CapacityIncreaseInfo {
  addedCapacity: number;
  createdAt: Date;
}

/** Formato único para reportes: cantidad + fecha/hora exacta de Lima. */
export function formatCapacityIncrease(
  info: CapacityIncreaseInfo | null | undefined
): string {
  if (!info) return "";
  return `+${info.addedCapacity} (${formatPeruTs(info.createdAt)})`;
}

/** Último aumento de aforo registrado para un evento. */
export async function getLatestCapacityIncrease(
  eventId: string
): Promise<CapacityIncreaseInfo | null> {
  return prisma.eventCapacityLog.findFirst({
    where: { eventId },
    orderBy: { createdAt: "desc" },
    select: { addedCapacity: true, createdAt: true },
  });
}

export interface OrdenRow {
  codigo: string;
  evento: string;
  comprador: string;
  email: string;
  telefono?: string;
  dni?: string;
  total: number;
  estado: string;
  fechaCompra: string;
  fechaPago?: string;
  fechaValidacionContable?: string;
  tipoPago?: string;
  montoPagado?: number;
  saldoPendiente?: number;
  fechaAdelanto?: string;
  requiereEscaneoSeguridad?: boolean;
  validadoEnPuerta?: string;
  /** "Colaborador" | "Público General" */
  tipoCliente?: string;
  /** Código de colaborador usado en la orden. */
  codigoColaborador?: string;
  /** Código de descuento usado en la orden. */
  codigoDescuento?: string;
  /** Monto descontado del pedido. */
  descuentoAplicado?: number;
}

export interface TicketRow {
  codigo: string;
  orden: string;
  evento: string;
  zona: string;
  comprador: string;
  acompanante: string;
  estado: string;
  fechaCreacion: string;
  fechaEscaneo?: string;
  escaneadoPor?: string;
  requiereEscaneoSeguridad?: boolean;
  validadoEnPuerta?: string;
}

export interface ConsumoRow {
  orden: string;
  evento: string;
  producto: string;
  cantidad: number;
  precio: number;
  estadoEntrega: string;
  fechaEntrega?: string;
}

export interface AuditoriaRow {
  /** ID de la entidad afectada (Order, Event, Ticket, OrderItem, User...). */
  entityId: string;
  accion: string;
  entidad: string;
  /** Nombre real del staff autenticado (nunca un genérico). */
  actor: string;
  /** Estado/datos previos. Se serializa si es objeto. */
  valorAnterior?: unknown;
  /** Estado/datos nuevos. Se serializa si es objeto. */
  valorNuevo?: unknown;
  /** Fecha y hora en zona Lima. Si falta se usa el momento actual. */
  fechaHora?: string;
  ip?: string | null;
  /** Resultado de la operación: OK, ERROR, DENEGADO, etc. */
  resultado?: string;
}

export interface UsuarioRow {
  id: string;
  nombre: string;
  email: string;
  rol: string;
  fechaRegistro: string;
}

export interface CapacityLogRow {
  evento: string;
  addedCapacity: number;
  createdAtLima: string;
  admin: string;
}

export interface ScanLogRow {
  ticketCode: string | null;
  eventTitle: string | null;
  zoneName: string | null;
  scannedByName: string;
  createdAtLima: string;
  result: string;
  scanType?: "SECURITY" | "WAITER" | null;
  clientName?: string | null;
  itemsSummary?: string | null;
  /** Detalle por entrega: producto, cantidad de esta entrega y saldo pendiente. */
  productName?: string | null;
  quantityDelivered?: number | null;
  quantityPending?: number | null;
}

export interface SheetRowPayload {
  code: string;
  date: string;
  name: string;
  email: string;
  phone?: string;
  document?: string;
  event: string;
  items: string;
  total: number;
  status: string;
  scannedBy?: string;
  scannedAt?: string;
}

// --- AUTENTICACIÓN GOOGLE SHEETS ---
// La autenticación es perezosa (lazy): así el build no falla si la
// variable no está presente en el entorno de compilación, y el error
// aparece solo cuando se usa Sheets, con un mensaje accionable.
type SheetsAuth = InstanceType<typeof google.auth.GoogleAuth>;

let cachedSheetsAuth: SheetsAuth | null = null;

function buildAuth(): SheetsAuth {
  const { credentials } = getGoogleSheetsConfig();
  const scopes = ["https://www.googleapis.com/auth/spreadsheets"];

  // google-auth-library v11 deprecó `credentials` en GoogleAuth:
  // construimos el cliente JWT explícitamente y lo pasamos como authClient.
  const jwt = new google.auth.JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes,
  });

  return new google.auth.GoogleAuth({ authClient: jwt, scopes });
}

function getAuth(): SheetsAuth {
  if (!cachedSheetsAuth) {
    cachedSheetsAuth = buildAuth();
  }
  return cachedSheetsAuth;
}

export async function getSheetsClient(): Promise<sheets_v4.Sheets> {
  return google.sheets({ version: "v4", auth: getAuth() });
}

export function getSpreadsheetId(): string {
  return getGoogleSheetsConfig().spreadsheetId;
}

// --- REINTENTOS CON BACKOFF EXPONENCIAL --------------------------------
// Google Sheets devuelve 429 (rateLimitExceeded) y 5xx de forma
// transitoria. Reintentamos solo esos casos; los errores de validación
// (400/403/404) se propagan de inmediato con un mensaje accionable.
const SHEETS_MAX_ATTEMPTS = 4;
const SHEETS_BASE_RETRY_DELAY_MS = 300;

function sheetsErrorContext(tabName?: string) {
  let spreadsheetId: string | undefined;
  let clientEmail: string | undefined;
  try {
    const resolved = getGoogleSheetsConfig();
    spreadsheetId = resolved.spreadsheetId;
    clientEmail = resolved.clientEmail;
  } catch {
    // Si falta configuración, el error original ya es suficientemente claro.
  }
  return { spreadsheetId, clientEmail, tabName };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withSheetsRetry<T>(
  operation: () => Promise<T>,
  label: string,
  tabName?: string
): Promise<T> {
  let attempt = 0;

  for (;;) {
    try {
      return await operation();
    } catch (error) {
      attempt += 1;

      if (attempt >= SHEETS_MAX_ATTEMPTS || !isRetryableSheetsError(error)) {
        throw toSheetsError(error, sheetsErrorContext(tabName));
      }

      const delay =
        SHEETS_BASE_RETRY_DELAY_MS * 2 ** (attempt - 1) +
        Math.floor(Math.random() * 150);

      console.warn(
        `[google-sheets] ${label} falló (intento ${attempt}/${SHEETS_MAX_ATTEMPTS}). Reintentando en ${delay} ms.`
      );

      await sleep(delay);
    }
  }
}

// --- CREACIÓN Y FORMATEO COMPLETO DE PESTAÑAS (DATA WAREHOUSE) ---
export async function ensureSheetTabs(): Promise<{
  sheetIds: Record<string, number>;
}> {
  try {
    return await ensureSheetTabsInternal();
  } catch (error) {
    throw toSheetsError(error, sheetsErrorContext());
  }
}

async function ensureSheetTabsInternal(): Promise<{
  sheetIds: Record<string, number>;
}> {
  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  const metaRes = await sheets.spreadsheets.get({ spreadsheetId });
  const existingSheets = metaRes.data.sheets || [];
  const existingMap = new Map<string, number>();

  for (const s of existingSheets) {
    if (s.properties?.title && s.properties.sheetId != null) {
      existingMap.set(s.properties.title, s.properties.sheetId);
    }
  }

  // Identificar pestañas a crear
  const tabsList = Object.values(SHEET_TABS);
  const requests: sheets_v4.Schema$Request[] = [];

  for (const tab of tabsList) {
    if (!existingMap.has(tab.name)) {
      requests.push({
        addSheet: {
          properties: {
            title: tab.name,
            index: tab.index,
            gridProperties: {
              frozenRowCount: tab.name === "DASHBOARD" ? 0 : 1,
            },
          },
        },
      });
    }
  }

  if (requests.length > 0) {
    const batchRes = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests },
    });

    batchRes.data.replies?.forEach((reply) => {
      const addedProps = reply.addSheet?.properties;
      if (addedProps?.title && addedProps.sheetId != null) {
        existingMap.set(addedProps.title, addedProps.sheetId);
      }
    });
  }

  // Escribir encabezados en todas las tablas operativas
  const headerUpdates: sheets_v4.Schema$ValueRange[] = [];
  for (const tab of tabsList) {
    if (tab.headers && tab.headers.length > 0) {
      headerUpdates.push({
        range: `'${tab.name}'!A1`,
        values: [[...tab.headers]],
      });
    }
  }

  if (headerUpdates.length > 0) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: headerUpdates,
      },
    });
  }

  // Aplicar formato visual profesional con la paleta GHL
  await applyStylingToTabs(sheets, spreadsheetId, existingMap);

  const result: Record<string, number> = {};
  existingMap.forEach((v, k) => {
    result[k] = v;
  });
  return { sheetIds: result };
}

// --- CACHÉ DE PESTAÑAS -------------------------------------------------
// ensureSheetTabs() hace 3 llamadas a la API (metadata + headers +
// estilos). No debe ejecutarse en cada venta/escaneo. Se cachea la
// promesa resuelta por instancia de servidor durante 24 h; si falla, se
// limpia el caché para que el siguiente intento lo repare.
const SHEET_TABS_CACHE_TTL_MS = 24 * 60 * 60 * 1000;

interface SheetTabsCache {
  promise: Promise<{ sheetIds: Record<string, number> }>;
  createdAt: number;
}

const globalForSheetTabs = globalThis as unknown as {
  __ghlSheetTabsCache?: SheetTabsCache;
};

export function invalidateSheetTabsCache(): void {
  globalForSheetTabs.__ghlSheetTabsCache = undefined;
}

export async function ensureSheetTabsCached(): Promise<{
  sheetIds: Record<string, number>;
}> {
  const cached = globalForSheetTabs.__ghlSheetTabsCache;

  if (cached && Date.now() - cached.createdAt < SHEET_TABS_CACHE_TTL_MS) {
    return cached.promise;
  }

  const promise = ensureSheetTabs().catch((error) => {
    globalForSheetTabs.__ghlSheetTabsCache = undefined;
    throw error;
  });

  globalForSheetTabs.__ghlSheetTabsCache = {
    promise,
    createdAt: Date.now(),
  };

  return promise;
}

// --- APLICAR ESTILO VISUAL GHL A LAS TABLAS (AZUL #0F4C81, BLANCO, GRIS #F4F6F8) ---
async function applyStylingToTabs(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  sheetMap: Map<string, number>
): Promise<void> {
  const formatRequests: sheets_v4.Schema$Request[] = [];
  const dataTabs: TabKey[] = [
    "EVENTOS",
    "ORDENES",
    "TICKETS",
    "CONSUMOS",
    "AUDITORIA",
    "USUARIOS",
    "AMPLIACIONES_AFORO",
    "ESCANEOS",
    "RESERVAS",
  ];

  for (const key of dataTabs) {
    const tabDef = SHEET_TABS[key];
    const sheetId = sheetMap.get(tabDef.name);
    if (sheetId === undefined) continue;

    const colCount = tabDef.headers.length;

    // 1. Congelar la primera fila
    formatRequests.push({
      updateSheetProperties: {
        properties: {
          sheetId,
          gridProperties: { frozenRowCount: 1 },
        },
        fields: "gridProperties.frozenRowCount",
      },
    });

    // 2. Encabezado: Fondo Azul GHL (#0F4C81), Texto Blanco, Negrita, Centrado
    formatRequests.push({
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: colCount,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: GHL_COLORS.BLUE_NAVY,
            textFormat: {
              bold: true,
              foregroundColor: GHL_COLORS.WHITE,
              fontSize: 10,
            },
            horizontalAlignment: "CENTER",
            verticalAlignment: "MIDDLE",
          },
        },
        fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
      },
    });

    // 3. Altura de encabezado (36px)
    formatRequests.push({
      updateDimensionProperties: {
        range: {
          sheetId,
          dimension: "ROWS",
          startIndex: 0,
          endIndex: 1,
        },
        properties: { pixelSize: 36 },
        fields: "pixelSize",
      },
    });

    // 4. Auto-resize de columnas
    formatRequests.push({
      autoResizeDimensions: {
        dimensions: {
          sheetId,
          dimension: "COLUMNS",
          startIndex: 0,
          endIndex: colCount,
        },
      },
    });

    // 5. ESCANEOS: forzar la fecha/hora en formato 24 h (dd/mm/yyyy HH:mm:ss)
    if (key === "ESCANEOS") {
      formatRequests.push({
        repeatCell: {
          range: {
            sheetId,
            startRowIndex: 1,
            startColumnIndex: 4,
            endColumnIndex: 5,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: {
                type: "DATE_TIME",
                pattern: "dd/mm/yyyy HH:mm:ss",
              },
            },
          },
          fields: "userEnteredFormat.numberFormat",
        },
      });
    }
  }

  if (formatRequests.length > 0) {
    try {
      await sheets.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: { requests: formatRequests },
      });
    } catch (err: any) {
      console.warn("[google-sheets] Formato de tablas aplicado con advertencias:", err.message);
    }
  }
}

// --- CREAR / ACTUALIZAR EL DASHBOARD EJECUTIVO BI PREMIUM ---
export async function renderExecutiveDashboard(): Promise<void> {
  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  const { sheetIds } = await ensureSheetTabsCached();
  const dashboardSheetId = sheetIds["DASHBOARD"];

  if (dashboardSheetId === undefined) return;

  // Obtener eventos actuales de la base de datos
  const dbEvents = await prisma.event.findMany({
    select: { id: true, title: true, type: true, accessModel: true, status: true, maxCapacity: true },
    orderBy: { startsAt: "asc" },
  });

  // Obtener los últimos 5 movimientos reales (Feed en Vivo)
  const recentOrders = await prisma.order.findMany({
    take: 5,
    orderBy: { createdAt: "desc" },
    include: { event: true },
  });

  // 1. Estructura de celdas y fórmulas en DASHBOARD
  const values: any[][] = [];

  // Fila 1: Banner Principal
  values.push(["GHL LAGO TITICACA — EXECUTIVE BI & REVENUE DASHBOARD", "", "", "", "", "", "", ""]);
  // Fila 2: Subtítulo
  values.push(["Centro de Control Financiero y Accesos en Tiempo Real • Sincronizado con Supabase PostgreSQL", "", "", "", "", "", "", ""]);
  // Fila 3: Espaciador
  values.push(["", "", "", "", "", "", "", ""]);

  // Fila 4: Encabezados de Tarjetas KPI
  values.push([
    "VENTAS TOTALES (S/)",
    "VENTAS MES ACTUAL",
    "TICKETS VENDIDOS",
    "TICKETS ESCANEADOS",
    "ÓRDENES PAGADAS",
    "ÓRDENES PENDIENTES",
    "TASA ASISTENCIA",
    "MES ACTUAL VS ANT.",
  ]);

  // Fila 5: Fórmulas dinámicas
  // NOTA: En TICKETS la columna G es "Estado", en ÓRDENES la columna G es "Total" y H es "Estado"
  values.push([
    '=IFERROR(SUMIF(\'ÓRDENES\'!H:H, "PAGADO", \'ÓRDENES\'!G:G), 0)',
    '=IFERROR(SUMIF(\'ÓRDENES\'!H:H, "PAGADO", \'ÓRDENES\'!G:G), 0)',
    "=IFERROR(COUNTA('TICKETS'!A2:A), 0)",
    '=IFERROR(COUNTIF(\'TICKETS\'!G:G, "USED"), 0)',
    '=IFERROR(COUNTIF(\'ÓRDENES\'!H:H, "PAGADO"), 0)',
    '=IFERROR(COUNTIF(\'ÓRDENES\'!H:H, "PENDIENTE"), 0)',
    '=IFERROR(COUNTIF(\'TICKETS\'!G:G, "USED")/COUNTA(\'TICKETS\'!A2:A), 0)',
    "100.0% (Lanzamiento)",
  ]);

  // Fila 6: Espaciador
  values.push(["", "", "", "", "", "", "", ""]);
  // Fila 7: Espaciador
  values.push(["", "", "", "", "", "", "", ""]);

  // Fila 8: Título de Sección Consolidado
  values.push(["CONSOLIDADO POR EVENTO & MODELO DE ACCESO", "", "", "", "", "", ""]);
  // Fila 9: Encabezados de Tabla de Eventos
  values.push([
    "ID Evento",
    "Evento",
    "Tipo",
    "Modelo Acceso",
    "Aforo",
    "Tickets Vendidos",
    "Ventas Totales (S/)",
  ]);

  // Filas 10+: Filas de cada evento con fórmulas automáticas
  if (dbEvents.length > 0) {
    dbEvents.forEach((ev, idx) => {
      const rowNum = 10 + idx;
      values.push([
        ev.id,
        ev.title,
        ev.type,
        ev.accessModel,
        ev.maxCapacity,
        `=IFERROR(COUNTIF('TICKETS'!C:C, B${rowNum}), 0)`,
        `=IFERROR(SUMIFS('ÓRDENES'!G:G, 'ÓRDENES'!B:B, B${rowNum}, 'ÓRDENES'!H:H, "PAGADO"), 0)`,
      ]);
    });
  } else {
    values.push(["-", "Sin eventos registrados", "-", "-", 0, 0, 0]);
  }

  // Filas de separación hacia el Feed en vivo
  const tableEndRow = 10 + Math.max(dbEvents.length, 1);
  values.push(["", "", "", "", "", "", ""]);
  values.push(["", "", "", "", "", "", ""]);

  // Título Sección Feed en Vivo
  values.push(["ÚLTIMOS MOVIMIENTOS EN VIVO (FEED TIEMPO REAL)", "", "", "", "", "", ""]);
  // Encabezados de Feed
  values.push([
    "Tipo Movimiento",
    "Código / Ref",
    "Evento",
    "Comprador / Titular",
    "Total (S/)",
    "Estado",
    "Fecha y Hora Exacta",
  ]);

  // Filas del Feed en vivo
  if (recentOrders.length > 0) {
    recentOrders.forEach((o) => {
      const totalNum = typeof o.total === "object" ? (o.total as any).toNumber() : Number(o.total);
      values.push([
        o.status === "PAID" ? "PAGO CONFIRMADO" : "ORDEN CREADA",
        o.code,
        o.event?.title || "Evento",
        o.buyerName,
        totalNum,
        o.status === "PAID" ? "PAGADO" : "PENDIENTE",
        formatPeruTs(o.paidAt ?? o.createdAt),
      ]);
    });
  } else {
    values.push(["INFO", "-", "Sin movimientos recientes", "-", 0, "-", "-"]);
  }

  // Escribir datos
  const totalRows = values.length;
  try {
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `'DASHBOARD'!A1:H${totalRows}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values },
    });
  } catch (error) {
    throw toSheetsError(error, sheetsErrorContext(SHEET_TABS.DASHBOARD.name));
  }

  // 2. Dar formato visual Premium al Dashboard
  const dashRequests: sheets_v4.Schema$Request[] = [];

  // Merge A1:H1 (Título)
  dashRequests.push({
    mergeCells: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 0,
        endRowIndex: 1,
        startColumnIndex: 0,
        endColumnIndex: 8,
      },
      mergeType: "MERGE_ALL",
    },
  });

  // Merge A2:H2 (Subtítulo)
  dashRequests.push({
    mergeCells: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 1,
        endRowIndex: 2,
        startColumnIndex: 0,
        endColumnIndex: 8,
      },
      mergeType: "MERGE_ALL",
    },
  });

  // Merge A8:G8 (Título Sección Eventos)
  dashRequests.push({
    mergeCells: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 7,
        endRowIndex: 8,
        startColumnIndex: 0,
        endColumnIndex: 7,
      },
      mergeType: "MERGE_ALL",
    },
  });

  // Merge Fila Título Feed en Vivo (Row index = tableEndRow + 2)
  const feedTitleRowIdx = tableEndRow + 2;
  dashRequests.push({
    mergeCells: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: feedTitleRowIdx,
        endRowIndex: feedTitleRowIdx + 1,
        startColumnIndex: 0,
        endColumnIndex: 7,
      },
      mergeType: "MERGE_ALL",
    },
  });

  // Formato Banner A1 (Fondo Azul Oscuro, Texto Dorado)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 0,
        endRowIndex: 1,
        startColumnIndex: 0,
        endColumnIndex: 8,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: GHL_COLORS.DARK_BLUE,
          textFormat: {
            bold: true,
            fontSize: 14,
            foregroundColor: GHL_COLORS.GOLD,
          },
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
        },
      },
      fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
    },
  });

  // Formato Subtítulo A2 (Fondo Azul GHL, Texto Blanco)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 1,
        endRowIndex: 2,
        startColumnIndex: 0,
        endColumnIndex: 8,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: GHL_COLORS.BLUE_NAVY,
          textFormat: {
            bold: false,
            fontSize: 9,
            foregroundColor: GHL_COLORS.WHITE,
          },
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
        },
      },
      fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
    },
  });

  // Formato Tarjetas KPI (Fila 4: Encabezados Azul GHL)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 3,
        endRowIndex: 4,
        startColumnIndex: 0,
        endColumnIndex: 8,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: GHL_COLORS.BLUE_NAVY,
          textFormat: {
            bold: true,
            fontSize: 9,
            foregroundColor: GHL_COLORS.WHITE,
          },
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
        },
      },
      fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
    },
  });

  // Formato Tarjetas KPI (Fila 5: Valores Grandes Fondo Gris GHL)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 4,
        endRowIndex: 5,
        startColumnIndex: 0,
        endColumnIndex: 8,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: GHL_COLORS.LIGHT_GRAY,
          textFormat: {
            bold: true,
            fontSize: 16,
            foregroundColor: GHL_COLORS.BLUE_NAVY,
          },
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
        },
      },
      fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
    },
  });

  // Formato Moneda para Ventas Totales y Ventas Mes Actual (A5:B5)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 4,
        endRowIndex: 5,
        startColumnIndex: 0,
        endColumnIndex: 2,
      },
      cell: {
        userEnteredFormat: {
          numberFormat: {
            type: "CURRENCY",
            pattern: '"S/" #,##0.00',
          },
        },
      },
      fields: "userEnteredFormat.numberFormat",
    },
  });

  // Formato Números Enteros para C5:F5 (Tickets Vendidos, Escaneados, Órdenes Pagadas, Órdenes Pendientes)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 4,
        endRowIndex: 5,
        startColumnIndex: 2,
        endColumnIndex: 6,
      },
      cell: {
        userEnteredFormat: {
          numberFormat: {
            type: "NUMBER",
            pattern: "#,##0",
          },
        },
      },
      fields: "userEnteredFormat.numberFormat",
    },
  });

  // Formato Porcentaje para Tasa Asistencia (G5)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 4,
        endRowIndex: 5,
        startColumnIndex: 6,
        endColumnIndex: 7,
      },
      cell: {
        userEnteredFormat: {
          numberFormat: {
            type: "PERCENT",
            pattern: "0.0%",
          },
        },
      },
      fields: "userEnteredFormat.numberFormat",
    },
  });

  // Formato Banner Sección Eventos (Fila 8 Dorado GHL)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 7,
        endRowIndex: 8,
        startColumnIndex: 0,
        endColumnIndex: 7,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: GHL_COLORS.GOLD,
          textFormat: {
            bold: true,
            fontSize: 11,
            foregroundColor: GHL_COLORS.DARK_BLUE,
          },
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
        },
      },
      fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
    },
  });

  // Formato Encabezados Tabla Eventos (Fila 9 Azul GHL)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 8,
        endRowIndex: 9,
        startColumnIndex: 0,
        endColumnIndex: 7,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: GHL_COLORS.BLUE_NAVY,
          textFormat: {
            bold: true,
            fontSize: 10,
            foregroundColor: GHL_COLORS.WHITE,
          },
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
        },
      },
      fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
    },
  });

  // Formato Moneda columna G de Eventos (Ventas Totales S/)
  const eventRowsCount = Math.max(dbEvents.length, 1);
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: 9,
        endRowIndex: 9 + eventRowsCount,
        startColumnIndex: 6,
        endColumnIndex: 7,
      },
      cell: {
        userEnteredFormat: {
          numberFormat: {
            type: "CURRENCY",
            pattern: '"S/" #,##0.00',
          },
        },
      },
      fields: "userEnteredFormat.numberFormat",
    },
  });

  // Formato Banner Feed en Vivo (Fondo Azul GHL, Texto Blanco)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: feedTitleRowIdx,
        endRowIndex: feedTitleRowIdx + 1,
        startColumnIndex: 0,
        endColumnIndex: 7,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: GHL_COLORS.BLUE_NAVY,
          textFormat: {
            bold: true,
            fontSize: 11,
            foregroundColor: GHL_COLORS.WHITE,
          },
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
        },
      },
      fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
    },
  });

  // Formato Encabezados Feed en Vivo (Fondo Dorado GHL, Texto Azul Oscuro)
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: feedTitleRowIdx + 1,
        endRowIndex: feedTitleRowIdx + 2,
        startColumnIndex: 0,
        endColumnIndex: 7,
      },
      cell: {
        userEnteredFormat: {
          backgroundColor: GHL_COLORS.GOLD,
          textFormat: {
            bold: true,
            fontSize: 9,
            foregroundColor: GHL_COLORS.DARK_BLUE,
          },
          horizontalAlignment: "CENTER",
          verticalAlignment: "MIDDLE",
        },
      },
      fields: "userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment)",
    },
  });

  // Formato Moneda para Feed columna E
  dashRequests.push({
    repeatCell: {
      range: {
        sheetId: dashboardSheetId,
        startRowIndex: feedTitleRowIdx + 2,
        endRowIndex: feedTitleRowIdx + 2 + Math.max(recentOrders.length, 1),
        startColumnIndex: 4,
        endColumnIndex: 5,
      },
      cell: {
        userEnteredFormat: {
          numberFormat: {
            type: "CURRENCY",
            pattern: '"S/" #,##0.00',
          },
        },
      },
      fields: "userEnteredFormat.numberFormat",
    },
  });

  // Ajustar anchos de columnas del Dashboard
  const colWidths = [180, 280, 130, 140, 110, 140, 170, 150];
  colWidths.forEach((width, idx) => {
    dashRequests.push({
      updateDimensionProperties: {
        range: {
          sheetId: dashboardSheetId,
          dimension: "COLUMNS",
          startIndex: idx,
          endIndex: idx + 1,
        },
        properties: { pixelSize: width },
        fields: "pixelSize",
      },
    });
  });

  // 3. Gráficos de BI (Ventas por Evento y Tickets por Evento)
  if (dbEvents.length > 0) {
    const freshMeta = await sheets.spreadsheets.get({ spreadsheetId });
    const dashSheet = freshMeta.data.sheets?.find(
      (s) => s.properties?.sheetId === dashboardSheetId
    );
    const existingCharts = dashSheet?.charts || [];

    // Eliminar gráficos previos para regenerarlos sin solapamiento
    for (const c of existingCharts) {
      if (c.chartId != null) {
        dashRequests.push({
          deleteEmbeddedObject: { objectId: c.chartId },
        });
      }
    }

    const chartsStartRow = feedTitleRowIdx + 3 + Math.max(recentOrders.length, 1);

    // Gráfico 1: Ventas Totales por Evento (S/) — Columnas Azul GHL
    dashRequests.push({
      addChart: {
        chart: {
          spec: {
            title: "Ventas Totales por Evento (S/)",
            titleTextFormat: {
              bold: true,
              fontSize: 12,
              foregroundColor: GHL_COLORS.BLUE_NAVY,
            },
            backgroundColor: GHL_COLORS.WHITE,
            basicChart: {
              chartType: "COLUMN",
              legendPosition: "NO_LEGEND",
              axis: [
                { position: "BOTTOM_AXIS", title: "Evento" },
                { position: "LEFT_AXIS", title: "Total Ventas (S/)" },
              ],
              domains: [
                {
                  domain: {
                    sourceRange: {
                      sources: [
                        {
                          sheetId: dashboardSheetId,
                          startRowIndex: 9,
                          endRowIndex: 9 + dbEvents.length,
                          startColumnIndex: 1,
                          endColumnIndex: 2,
                        },
                      ],
                    },
                  },
                },
              ],
              series: [
                {
                  series: {
                    sourceRange: {
                      sources: [
                        {
                          sheetId: dashboardSheetId,
                          startRowIndex: 9,
                          endRowIndex: 9 + dbEvents.length,
                          startColumnIndex: 6,
                          endColumnIndex: 7,
                        },
                      ],
                    },
                  },
                  targetAxis: "LEFT_AXIS",
                  color: GHL_COLORS.BLUE_NAVY,
                },
              ],
              headerCount: 0,
            },
          },
          position: {
            overlayPosition: {
              anchorCell: {
                sheetId: dashboardSheetId,
                rowIndex: chartsStartRow,
                columnIndex: 0,
              },
              widthPixels: 560,
              heightPixels: 330,
            },
          },
        },
      },
    });

    // Gráfico 2: Tickets Vendidos por Evento — Barras/Columnas Dorado GHL
    dashRequests.push({
      addChart: {
        chart: {
          spec: {
            title: "Distribución de Tickets Vendidos por Evento",
            titleTextFormat: {
              bold: true,
              fontSize: 12,
              foregroundColor: GHL_COLORS.DARK_BLUE,
            },
            backgroundColor: GHL_COLORS.WHITE,
            basicChart: {
              chartType: "COLUMN",
              legendPosition: "NO_LEGEND",
              axis: [
                { position: "BOTTOM_AXIS", title: "Evento" },
                { position: "LEFT_AXIS", title: "Cantidad Tickets" },
              ],
              domains: [
                {
                  domain: {
                    sourceRange: {
                      sources: [
                        {
                          sheetId: dashboardSheetId,
                          startRowIndex: 9,
                          endRowIndex: 9 + dbEvents.length,
                          startColumnIndex: 1,
                          endColumnIndex: 2,
                        },
                      ],
                    },
                  },
                },
              ],
              series: [
                {
                  series: {
                    sourceRange: {
                      sources: [
                        {
                          sheetId: dashboardSheetId,
                          startRowIndex: 9,
                          endRowIndex: 9 + dbEvents.length,
                          startColumnIndex: 5,
                          endColumnIndex: 6,
                        },
                      ],
                    },
                  },
                  targetAxis: "LEFT_AXIS",
                  color: GHL_COLORS.GOLD,
                },
              ],
              headerCount: 0,
            },
          },
          position: {
            overlayPosition: {
              anchorCell: {
                sheetId: dashboardSheetId,
                rowIndex: chartsStartRow,
                columnIndex: 4,
              },
              widthPixels: 560,
              heightPixels: 330,
            },
          },
        },
      },
    });
  }

  try {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: dashRequests },
    });
  } catch (err: any) {
    console.warn("[google-sheets] Formato del Dashboard aplicado con advertencias:", err.message);
  }
}

// --- UTILIDADES DE FILAS EN TIEMPO REAL (UPSERT / BATCH) ---
type SheetCell = string | number | null | undefined;

export interface SheetUpsertEntry {
  tabKey: TabKey;
  row: SheetCell[];
  /** Clave lógica para actualizar una fila existente. Por defecto, columna A. */
  key?: string;
  /** Índices 0-based que forman la clave (ej. CONSUMOS: [0, 2]). */
  keyColumns?: number[];
  /** true para auditoría/eventos que siempre deben añadir una fila nueva. */
  alwaysAppend?: boolean;
}

function getColumnLetter(colIndex1Based: number): string {
  let temp = colIndex1Based;
  let letter = "";
  while (temp > 0) {
    const rem = (temp - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    temp = Math.floor((temp - 1) / 26);
  }
  return letter;
}

function normalizeSheetCell(cell: SheetCell): string | number {
  if (cell === null || cell === undefined) return "";
  if (typeof cell === "object") return JSON.stringify(cell);
  return cell;
}

function buildRowKey(
  row: Array<string | number>,
  keyColumns: number[]
): string {
  return keyColumns.map((index) => String(row[index] ?? "").trim()).join("|");
}

function serializeAuditValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/**
 * Escribe varias filas (evento, orden, tickets, consumos y auditoría) en
 * UNA sola llamada `values.batchUpdate`. Antes lee las claves existentes
 * con un único `batchGet` para decidir update vs append.
 */
export async function upsertRowsBatch(
  entries: SheetUpsertEntry[]
): Promise<void> {
  if (entries.length === 0) return;

  await ensureSheetTabsCached();

  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  const groups = new Map<TabKey, SheetUpsertEntry[]>();
  for (const entry of entries) {
    const list = groups.get(entry.tabKey) ?? [];
    list.push(entry);
    groups.set(entry.tabKey, list);
  }

  interface TabState {
    keyColumns: number[];
    existing: Map<string, number>;
    nextRow: number;
  }

  const tabStates = new Map<TabKey, TabState>();
  const readRanges: string[] = [];
  const readTabKeys: TabKey[] = [];

  for (const [tabKey, tabEntries] of groups) {
    const keyColumns = tabEntries[0]?.keyColumns ?? [0];
    const endCol = getColumnLetter(Math.max(...keyColumns) + 1);
    readRanges.push(`'${SHEET_TABS[tabKey].name}'!A:${endCol}`);
    readTabKeys.push(tabKey);
    tabStates.set(tabKey, {
      keyColumns,
      existing: new Map(),
      nextRow: 2,
    });
  }

  const readResponse = await withSheetsRetry(
    () =>
      sheets.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges: readRanges,
      }),
    "batchGet de claves"
  );

  readTabKeys.forEach((tabKey, index) => {
    const state = tabStates.get(tabKey);
    if (!state) return;

    const rows = readResponse.data.valueRanges?.[index]?.values ?? [];

    rows.forEach((row, rowIndex) => {
      const key = buildRowKey(row as Array<string | number>, state.keyColumns);
      if (key && !state.existing.has(key)) {
        state.existing.set(key, rowIndex + 1);
      }
    });

    state.nextRow = Math.max(rows.length + 1, 2);
  });

  const rangesByKey = new Map<string, sheets_v4.Schema$ValueRange>();

  for (const entry of entries) {
    const state = tabStates.get(entry.tabKey);
    if (!state) continue;

    const cleanRow = entry.row.map(normalizeSheetCell);
    const key = entry.key ?? buildRowKey(cleanRow, state.keyColumns);
    const endCol = getColumnLetter(
      Math.max(cleanRow.length, SHEET_TABS[entry.tabKey].headers.length)
    );

    let rowNumber: number;

    if (!entry.alwaysAppend && key && state.existing.has(key)) {
      rowNumber = state.existing.get(key)!;
    } else {
      rowNumber = state.nextRow;
      state.nextRow += 1;
      if (key) state.existing.set(key, rowNumber);
    }

    const range = `'${SHEET_TABS[entry.tabKey].name}'!A${rowNumber}:${endCol}${rowNumber}`;
    rangesByKey.set(range, { range, values: [cleanRow] });
  }

  const data = Array.from(rangesByKey.values());
  if (data.length === 0) return;

  try {
    await withSheetsRetry(
      () =>
        sheets.spreadsheets.values.batchUpdate({
          spreadsheetId,
          requestBody: {
            valueInputOption: "USER_ENTERED",
            data,
          },
        }),
      "batchUpdate de filas",
      SHEET_TABS[entries[0]?.tabKey]?.name
    );
  } catch (error) {
    // Si la pestaña desapareció o cambió su estructura, forzamos que el
    // siguiente intento vuelva a crearla/verificarla.
    const status =
      getSheetsErrorStatus(error) ??
      getSheetsErrorStatus((error as { cause?: unknown })?.cause);
    if (status === 400 || status === 404) {
      invalidateSheetTabsCache();
    }
    throw error;
  }
}

async function upsertRow(
  tabKey: TabKey,
  row: SheetCell[],
  options?: { key?: string; keyColumns?: number[] }
): Promise<void> {
  await upsertRowsBatch([{ tabKey, row, ...options }]);
}

// --- CONSTRUCTORES DE FILAS (fuente única para sync individual y batch) ---
function buildEventoRow(data: EventoRow, ultimaAmpliacion: string) {
  return [
    data.id,
    data.titulo,
    data.tipo,
    data.modeloAcceso ?? "TICKETED",
    data.fechaInicio,
    data.fechaFin,
    data.aforo,
    data.estado,
    formatSecurityScanRequirement(data.requiereEscaneoSeguridad),
    ultimaAmpliacion,
  ];
}

function buildOrdenRow(data: OrdenRow) {
  const montoPagado =
    data.montoPagado ?? (data.estado === "PAGADO" ? data.total : 0);
  const saldoPendiente =
    data.saldoPendiente ?? Math.max(data.total - montoPagado, 0);

  return [
    data.codigo,
    data.evento,
    data.comprador,
    data.email,
    data.telefono ? `'${data.telefono}` : "",
    data.dni ? `'${data.dni}` : "",
    data.total,
    data.estado,
    data.fechaCompra,
    data.fechaPago ?? "",
    data.fechaValidacionContable ?? "",
    data.tipoPago ?? "Pago Total",
    montoPagado,
    saldoPendiente,
    data.fechaAdelanto ?? "",
    formatSecurityScanRequirement(data.requiereEscaneoSeguridad),
    data.validadoEnPuerta ?? "Pendiente",
    data.tipoCliente ?? "Público General",
    data.codigoColaborador ?? "",
    data.codigoDescuento ?? "",
    data.descuentoAplicado ?? 0,
  ];
}

function buildTicketRow(data: TicketRow) {
  return [
    data.codigo,
    data.orden,
    data.evento,
    data.zona,
    data.comprador,
    data.acompanante,
    data.estado,
    data.fechaCreacion,
    data.fechaEscaneo ?? "",
    data.escaneadoPor ?? "",
    formatSecurityScanRequirement(data.requiereEscaneoSeguridad),
    data.validadoEnPuerta ?? "Pendiente",
  ];
}

function buildConsumoRow(data: ConsumoRow) {
  return [
    data.orden,
    data.evento,
    data.producto,
    data.cantidad,
    data.precio,
    data.estadoEntrega,
    data.fechaEntrega ?? "",
  ];
}

function buildAuditoriaRow(data: AuditoriaRow) {
  return [
    data.entityId,
    data.accion,
    data.entidad,
    data.actor,
    serializeAuditValue(data.valorAnterior),
    serializeAuditValue(data.valorNuevo),
    data.fechaHora || formatPeruTs(new Date()),
    data.ip || "",
    data.resultado || "OK",
  ];
}

// --- API PÚBLICA DE SINCRONIZACIÓN EN TIEMPO REAL ---

export async function syncEvento(data: EventoRow): Promise<void> {
  // Si el llamador no envía la etiqueta, la resolvemos aquí para no
  // borrar la columna de auditoría en actualizaciones normales.
  const ultimaAmpliacion =
    data.ultimaAmpliacionAforo !== undefined
      ? data.ultimaAmpliacionAforo
      : formatCapacityIncrease(await getLatestCapacityIncrease(data.id));

  await upsertRow("EVENTOS", buildEventoRow(data, ultimaAmpliacion));
  renderExecutiveDashboard().catch(() => {});
}

export async function syncOrden(data: OrdenRow): Promise<void> {
  await upsertRow("ORDENES", buildOrdenRow(data));
  renderExecutiveDashboard().catch(() => {});
}

export async function syncTicket(data: TicketRow): Promise<void> {
  await upsertRow("TICKETS", buildTicketRow(data));
  renderExecutiveDashboard().catch(() => {});
}

export async function syncConsumo(data: ConsumoRow): Promise<void> {
  // La clave lógica es Orden + Producto: una orden puede tener varios
  // productos y cada uno debe conservar su propia fila.
  await upsertRow("CONSUMOS", buildConsumoRow(data), {
    key: `${data.orden}|${data.producto}`,
    keyColumns: [0, 2],
  });
}

export async function syncAuditoria(data: AuditoriaRow): Promise<void> {
  await upsertRowsBatch([
    {
      tabKey: "AUDITORIA",
      row: buildAuditoriaRow(data),
      alwaysAppend: true,
    },
  ]);
}

/** Registra una ampliación de aforo en la pestaña de auditoría contable. */
export async function syncCapacityLog(data: CapacityLogRow): Promise<void> {
  if (process.env.E2E_TEST === "1") return;

  await ensureSheetTabsCached();
  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  await withSheetsRetry(
    () =>
      sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `'${SHEET_TABS.AMPLIACIONES_AFORO.name}'!A:D`,
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: [
            [
              data.evento,
              data.addedCapacity,
              data.createdAtLima,
              data.admin,
            ],
          ],
        },
      }),
    "append de ampliación de aforo"
  );
}

/** Traduce el resultado técnico a un estado legible para Sheets. */
function formatScanResultStatus(result: string): string {
  const normalized = String(result || "").toUpperCase();
  if (normalized === "SUCCESS" || normalized === "VALID") return "Válido";
  if (normalized === "USED") return "Duplicado";
  if (normalized === "DELIVERED") return "Entregado";
  if (normalized === "DENIED_SECURITY") return "Sin seguridad";
  if (normalized === "CANCELLED") return "Cancelado";
  if (normalized === "NOT_FOUND") return "No encontrado";
  if (normalized === "INVALID") return "Inválido";
  if (normalized === "ERROR") return "Error";
  return result || "—";
}

/** SEGURIDAD / MOZO para la columna "Tipo de Escaneo". */
function formatScanTypeLabel(scanType: "SECURITY" | "WAITER" | null | undefined): string {
  if (scanType === "SECURITY") return "Seguridad";
  if (scanType === "WAITER") return "Mozo";
  return "—";
}

function buildScanLogRow(data: ScanLogRow): (string | number)[] {
  return [
    data.ticketCode || "—",
    data.eventTitle || "—",
    data.zoneName || "—",
    data.scannedByName,
    data.createdAtLima,
    formatScanResultStatus(data.result),
    formatScanTypeLabel(data.scanType),
    data.clientName || "—",
    data.itemsSummary || "—",
    data.productName || "—",
    data.quantityDelivered ?? "—",
    data.quantityPending ?? "—",
  ];
}

/** Registra cada escaneo del personal en la pestaña de auditoría. */
export async function syncScanLog(data: ScanLogRow): Promise<void> {
  if (process.env.E2E_TEST === "1") return;

  await ensureSheetTabsCached();
  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();
  await withSheetsRetry(
    () =>
      sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `'${SHEET_TABS.ESCANEOS.name}'!A:L`,
        valueInputOption: "USER_ENTERED",
        requestBody: {
          values: [buildScanLogRow(data)],
        },
      }),
    "append de escaneo"
  );
}

export async function syncUsuario(data: UsuarioRow): Promise<void> {
  await upsertRow("USUARIOS", [
    data.id,
    data.nombre,
    data.email,
    data.rol,
    data.fechaRegistro,
  ]);
}

// --- ACTUALIZACIÓN DIRECTA DE ESCANEO DE TICKET ---
export async function syncTicketScan(params: {
  ticketCode: string;
  orderCode: string;
  eventTitle: string;
  zoneName: string;
  buyerName?: string;
  ownerName?: string;
  scannedByName: string;
  scannedAt: Date;
  isFreeEntry?: boolean;
  requireSecurityScan?: boolean;
  validatedBy?: "Seguridad" | "Mozo";
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<void> {
  if (process.env.E2E_TEST === "1") {
    await prisma.sheetSyncQueue.create({
      data: {
        orderId: params.orderCode,
        payload: {
          source: "syncTicketScan",
          ticketCode: params.ticketCode,
          orderCode: params.orderCode,
          eventTitle: params.eventTitle,
          zoneName: params.zoneName,
          scannedByName: params.scannedByName,
          scannedAt: params.scannedAt.toISOString(),
        },
        status: "PENDING",
      },
    });
    return;
  }

  const isKermes = params.isFreeEntry || params.zoneName.toLowerCase().includes("consumo");
  const zonaDefinitiva = isKermes ? "Consumo" : (params.zoneName || "General");
  const scannedAtLima = formatPeruTs(params.scannedAt);
  const validatedBy = params.validatedBy ?? "Seguridad";

  // Ticket + auditoría en un solo batchUpdate.
  await upsertRowsBatch([
    {
      tabKey: "TICKETS",
      row: buildTicketRow({
        codigo: params.ticketCode,
        orden: params.orderCode,
        evento: params.eventTitle,
        zona: zonaDefinitiva,
        comprador: params.buyerName || "",
        acompanante: params.ownerName || params.buyerName || "Asistente",
        estado: "USED",
        fechaCreacion: "",
        fechaEscaneo: scannedAtLima,
        escaneadoPor: params.scannedByName,
        requiereEscaneoSeguridad: params.requireSecurityScan,
        validadoEnPuerta: validatedBy,
      }),
    },
    {
      tabKey: "AUDITORIA",
      row: buildAuditoriaRow({
        entityId: params.ticketCode,
        accion: "SCAN_QR_SUCCESS",
        entidad: "Ticket",
        actor: params.scannedByName,
        valorAnterior: { status: "VALID" },
        valorNuevo: {
          status: "USED",
          zona: zonaDefinitiva,
          evento: params.eventTitle,
          validadoPor: validatedBy,
        },
        fechaHora: scannedAtLima,
        ip: params.ipAddress ?? null,
        resultado: "OK",
      }),
      alwaysAppend: true,
    },
  ]);
}

// --- SINCRONIZACIÓN DE ORDEN COMPLETA (ORDEN, TICKETS, CONSUMOS, AUDITORÍA) ---
export interface SyncOrderAuditContext {
  actor?: string | null;
  actorId?: string | null;
  ipAddress?: string | null;
  userAgent?: string | null;
  action?: string;
  before?: unknown;
  after?: unknown;
  result?: string;
}

export async function syncOrderFull(
  order: {
    id: string;
    code: string;
    buyerName: string;
    buyerEmail: string;
    buyerPhone?: string | null;
    buyerDocument?: string | null;
    total: number | { toNumber: () => number };
    createdAt: Date;
    status?: string;
    amountPaid?: number | { toNumber: () => number } | null;
    initialPaymentAmount?: number | { toNumber: () => number } | null;
    paymentType?: string | null;
    paymentPlan?: string | null;
    paidAt?: Date | null;
    paymentValidatedAt?: Date | null;
    accountingValidatedAt?: Date | null;
    isCollaboratorOrder?: boolean;
    appliedCode?: string | null;
    discountCode?: string | null;
    discountAmount?: number | { toNumber: () => number } | null;
    event: {
      id: string;
      title: string;
      type: string;
      accessModel: string;
      startsAt: Date;
      endsAt?: Date | null;
      maxCapacity: number;
      status: string;
      requireSecurityScan?: boolean;
    };
    items: Array<{
      type: string;
      quantity: number;
      unitPrice: number | { toNumber: () => number };
      deliveredQuantity?: number;
      zone?: { name: string } | null;
      product?: { catalogItem?: { name: string } | null } | null;
    }>;
    tickets?: Array<{
      code: string;
      ownerName: string;
      status: string;
      createdAt: Date;
      scannedAt?: Date | null;
      scannedById?: string | null;
      scanType?: string | null;
      zone?: { name: string } | null;
    }>;
  },
  estadoOrden: "PENDIENTE" | "PAGADO",
  audit?: SyncOrderAuditContext
): Promise<void> {
  if (process.env.E2E_TEST === "1") {
    await prisma.sheetSyncQueue.create({
      data: {
        orderId: order.id,
        payload: {
          source: "syncOrderFull",
          code: order.code,
          event: order.event.title,
          total: Number(order.total),
          status: estadoOrden,
          paymentType: order.paymentType ?? order.paymentPlan ?? "FULL",
          amountPaid: Number(order.amountPaid ?? 0),
          tickets: order.tickets?.length ?? 0,
        },
        status: "PENDING",
      },
    });
    return;
  }

  const isFreeEntry = order.event.accessModel === "FREE_ENTRY";
  const fechaCompra = formatPeruTs(order.createdAt);
  const fechaPago =
    estadoOrden === "PAGADO"
      ? formatPeruTs(order.paidAt ?? order.paymentValidatedAt ?? new Date())
      : "";
  const fechaValidacion = formatPeruTs(order.accountingValidatedAt);

  const totalNum =
    typeof order.total === "object" ? order.total.toNumber() : Number(order.total);
  const discountAmountNum =
    order.discountAmount === null || order.discountAmount === undefined
      ? 0
      : typeof order.discountAmount === "object"
      ? order.discountAmount.toNumber()
      : Number(order.discountAmount);

  // Resumen financiero: monto realmente cobrado y saldo por cobrar.
  const payment = getPaymentSummary({
    total: totalNum,
    amountPaid: order.amountPaid,
    initialPaymentAmount: order.initialPaymentAmount,
    paymentType: order.paymentType,
    paymentPlan: order.paymentPlan,
    status: order.status,
  });

  // "Fecha de Adelanto" = momento exacto en que se validó el primer pago.
  // paymentValidatedAt se conserva desde la confirmación del adelanto y no
  // se sobrescribe al cobrar el saldo final (paidAt pasa a ser el pago final).
  const fechaAdelanto = payment.isPartial
    ? formatPeruTs(order.paymentValidatedAt ?? order.paidAt)
    : "";

  // Trazabilidad de acceso: quién validó realmente en puerta.
  const orderDoorValidation = resolveDoorValidation(
    (order.tickets ?? []).map((ticket) => ticket.scanType)
  );

  // Resolver nombres reales del personal que escaneó (nunca mostrar el ID).
  const scannerIds = Array.from(
    new Set(
      (order.tickets ?? [])
        .map((ticket) => ticket.scannedById)
        .filter((id): id is string => Boolean(id))
    )
  );
  const scannerUsers = scannerIds.length
    ? await prisma.user.findMany({
        where: { id: { in: scannerIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const scannerNameById = new Map(
    scannerUsers.map((user) => [user.id, user.name || user.email])
  );

  const ultimaAmpliacion = formatCapacityIncrease(
    await getLatestCapacityIncrease(order.event.id)
  );

  // Construimos TODAS las filas en memoria y las escribimos en un único
  // batchUpdate: evento + orden + tickets + consumos + auditoría.
  const entries: SheetUpsertEntry[] = [
    {
      tabKey: "EVENTOS",
      row: buildEventoRow(
        {
          id: order.event.id,
          titulo: order.event.title,
          tipo: order.event.type,
          modeloAcceso: order.event.accessModel,
          fechaInicio: formatPeruTs(order.event.startsAt),
          fechaFin: formatPeruTs(order.event.endsAt ?? order.event.startsAt),
          aforo: order.event.maxCapacity,
          estado: order.event.status,
          requiereEscaneoSeguridad: order.event.requireSecurityScan,
        },
        ultimaAmpliacion
      ),
    },
    {
      tabKey: "ORDENES",
      row: buildOrdenRow({
        codigo: order.code,
        evento: order.event.title,
        comprador: order.buyerName,
        email: order.buyerEmail,
        telefono: order.buyerPhone ?? undefined,
        dni: order.buyerDocument ?? undefined,
        total: payment.total,
        estado: estadoOrden,
        fechaCompra,
        fechaPago,
        fechaValidacionContable: fechaValidacion,
        tipoPago: payment.paymentLabel,
        montoPagado: payment.amountPaid,
        saldoPendiente: payment.pendingBalance,
        fechaAdelanto,
        requiereEscaneoSeguridad: order.event.requireSecurityScan,
        validadoEnPuerta: orderDoorValidation,
        tipoCliente: order.isCollaboratorOrder
          ? "Colaborador"
          : "Público General",
        codigoColaborador: order.appliedCode ?? "",
        codigoDescuento: order.discountCode ?? "",
        descuentoAplicado: discountAmountNum,
      }),
    },
  ];

  // RESERVAS: toda orden con pago en evento (paymentType EVENT) o evento
  // con accessModel RESERVATION se refleja en su propia pestaña con el
  // detalle completo de ítems y forma de pago. Se actualiza por código de
  // orden, por lo que la misma fila pasa de pendiente a confirmada.
  const isReservationOrder =
    order.event.accessModel === "RESERVATION" ||
    order.paymentType === "EVENT" ||
    order.paymentPlan === "EVENT";

  if (isReservationOrder) {
    const itemSummary =
      order.items
        .map((item) => {
          const itemName =
            item.type === "TICKET"
              ? item.zone?.name ?? "Entrada"
              : item.product?.catalogItem?.name ?? "Producto";
          return `${item.quantity}x ${itemName}`;
        })
        .join(" · ") || "Sin ítems";

    entries.push({
      tabKey: "RESERVAS",
      key: order.code,
      row: [
        order.code,
        fechaCompra,
        order.buyerName,
        payment.total,
        estadoOrden === "PAGADO"
          ? "RESERVA CONFIRMADA"
          : "RESERVA PENDIENTE",
        itemSummary,
        payment.paymentLabel,
      ],
    });
  }

  // Tickets: si es FREE_ENTRY, Zona = "Consumo" (nunca "General").
  for (const ticket of order.tickets ?? []) {
    const zonaDefinitiva = isFreeEntry
      ? "Consumo"
      : (ticket.zone?.name ?? "General");

    entries.push({
      tabKey: "TICKETS",
      row: buildTicketRow({
        codigo: ticket.code,
        orden: order.code,
        evento: order.event.title,
        zona: zonaDefinitiva,
        comprador: order.buyerName,
        acompanante: ticket.ownerName || order.buyerName,
        estado: ticket.status,
        fechaCreacion: formatPeruTs(ticket.createdAt),
        fechaEscaneo: formatPeruTs(ticket.scannedAt),
        escaneadoPor:
          (ticket.scannedById
            ? scannerNameById.get(ticket.scannedById)
            : "") || "",
        requiereEscaneoSeguridad: order.event.requireSecurityScan,
        validadoEnPuerta: resolveDoorValidation([ticket.scanType]),
      }),
    });
  }

  // Consumos: clave lógica Orden + Producto para no sobrescribir filas.
  for (const item of order.items) {
    if (item.type !== "PRODUCT") continue;

    const prodName = item.product?.catalogItem?.name ?? "Producto";
    const precioUnit =
      typeof item.unitPrice === "object"
        ? item.unitPrice.toNumber()
        : Number(item.unitPrice);
    const isDelivered = (item.deliveredQuantity ?? 0) >= item.quantity;

    entries.push({
      tabKey: "CONSUMOS",
      key: `${order.code}|${prodName}`,
      keyColumns: [0, 2],
      row: buildConsumoRow({
        orden: order.code,
        evento: order.event.title,
        producto: prodName,
        cantidad: item.quantity,
        precio: precioUnit,
        estadoEntrega: isDelivered ? "ENTREGADO" : "PENDIENTE",
        fechaEntrega: isDelivered ? formatPeruTs(new Date()) : "",
      }),
    });
  }

  // Auditoría forense: actor real + valores antes/después + IP.
  entries.push({
    tabKey: "AUDITORIA",
    alwaysAppend: true,
    row: buildAuditoriaRow({
      entityId: order.id,
      accion:
        audit?.action ??
        (estadoOrden === "PAGADO"
          ? "ORDER_PAID_CONFIRMED"
          : "ORDER_CREATED_PENDING"),
      entidad: "Order",
      actor: audit?.actor?.trim() || order.buyerName || "Cliente Web",
      valorAnterior: audit?.before ?? null,
      valorNuevo:
        audit?.after ?? {
          code: order.code,
          status: estadoOrden,
          total: payment.total,
          amountPaid: payment.amountPaid,
          pendingBalance: payment.pendingBalance,
          paymentType: payment.paymentLabel,
          items: order.items.length,
        },
      fechaHora: formatPeruTs(new Date()),
      ip: audit?.ipAddress ?? null,
      resultado: audit?.result ?? "OK",
    }),
  });

  await upsertRowsBatch(entries);
  renderExecutiveDashboard().catch(() => {});
}

/**
 * Carga una orden desde PostgreSQL y ejecuta la sincronización unificada
 * (ÓRDENES + TICKETS + CONSUMOS + AUDITORÍA) en un solo batchUpdate.
 * La usan confirmaciones de pago y el flujo de contabilidad.
 */
export async function syncOrderToSheetsById(
  orderId: string,
  estado: "PENDIENTE" | "PAGADO",
  audit?: SyncOrderAuditContext
): Promise<boolean> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: {
      event: true,
      items: {
        include: {
          zone: true,
          product: { include: { catalogItem: true } },
        },
      },
      tickets: { include: { zone: true } },
    },
  });

  if (!order) return false;

  let actor = audit?.actor?.trim() || null;

  if (!actor && order.confirmedById) {
    const confirmedBy = await prisma.user.findUnique({
      where: { id: order.confirmedById },
      select: { name: true, email: true },
    });
    actor = confirmedBy?.name || confirmedBy?.email || null;
  }

  await syncOrderFull(order, estado, {
    ...audit,
    actorId: audit?.actorId ?? order.confirmedById ?? null,
    actor: actor || order.buyerName || "Cliente Web",
  });

  return true;
}

// --- SINCRONIZACIÓN TOTAL DE TODA LA BASE DE DATOS (BATCH ATÓMICO) ---
export async function syncDatabaseToSheetsFull(): Promise<{
  eventsCount: number;
  ordersCount: number;
  ticketsCount: number;
  consumosCount: number;
  usersCount: number;
}> {
  console.log("[google-sheets] Iniciando Full Data Warehouse Batch Sync...");
  const sheets = await getSheetsClient();
  const spreadsheetId = getSpreadsheetId();

  // 1. Asegurar pestañas y encabezados (forzado para reparar estructura)
  invalidateSheetTabsCache();
  await ensureSheetTabs();

  // 2. Traer todos los eventos y su última ampliación de aforo
  const allEvents = await prisma.event.findMany({
    orderBy: { startsAt: "asc" },
  });
  const eventTitleById = new Map(allEvents.map((ev) => [ev.id, ev.title]));

  const capacityLogs = await prisma.eventCapacityLog.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      eventId: true,
      addedCapacity: true,
      createdAt: true,
      createdAtLima: true,
      adminId: true,
    },
  });
  const latestCapacityByEvent = new Map<string, CapacityIncreaseInfo>();
  for (const log of capacityLogs) {
    if (!latestCapacityByEvent.has(log.eventId)) {
      latestCapacityByEvent.set(log.eventId, {
        addedCapacity: log.addedCapacity,
        createdAt: log.createdAt,
      });
    }
  }

  const eventRows = allEvents.map((ev) => [
    ev.id,
    ev.title,
    ev.type,
    ev.accessModel,
    formatPeruTs(ev.startsAt),
    formatPeruTs(ev.endsAt ?? ev.startsAt),
    ev.maxCapacity,
    ev.status,
    formatSecurityScanRequirement(ev.requireSecurityScan),
    formatCapacityIncrease(latestCapacityByEvent.get(ev.id)),
  ]);

  // 3. Traer todos los usuarios
  const allUsers = await prisma.user.findMany({
    include: { role: true },
    orderBy: { createdAt: "asc" },
  });

  const userRows = allUsers.map((u) => [
    u.id,
    u.name || "Usuario",
    u.email,
    u.role?.name || "CONSUMER",
    formatPeruTs(u.createdAt),
  ]);

  const userNameById = new Map(
    allUsers.map((u) => [u.id, u.name || u.email])
  );

  // 3b. Registro de ampliaciones de aforo (EventCapacityLog)
  const capacityRows = capacityLogs.map((log) => [
    eventTitleById.get(log.eventId) ?? log.eventId,
    log.addedCapacity,
    log.createdAtLima ?? formatPeruTs(log.createdAt),
    (log.adminId ? userNameById.get(log.adminId) : "") || "Sistema",
  ]);

  // 3c. Registro de escáneres (ScanLog) con nombre y hora de Lima
  const allScanLogs = await prisma.scanLog.findMany({
    orderBy: { createdAt: "desc" },
    take: 5000,
    include: {
      scannedBy: { select: { name: true, email: true } },
      ticket: {
        select: {
          code: true,
          ownerName: true,
          zone: { select: { name: true } },
          order: { select: { event: { select: { title: true } } } },
        },
      },
    },
  });

  const scanRows = allScanLogs.map((log) => [
    log.ticket?.code ?? "—",
    log.ticket?.order.event.title ?? "—",
    log.ticket?.zone?.name ?? "—",
    log.scannedBy?.name || log.scannedBy?.email || "Personal",
    log.createdAtLima ?? formatPeruTs(log.createdAt),
    formatScanResultStatus(log.result),
    formatScanTypeLabel(log.scanType),
    log.clientName || log.ticket?.ownerName || "—",
    log.itemsSummary || "—",
    "—",
    "—",
    "—",
  ]);

  // 4. Traer todas las órdenes con relaciones
  const allOrders = await prisma.order.findMany({
    include: {
      event: true,
      items: {
        include: {
          zone: true,
          product: { include: { catalogItem: true } },
        },
      },
      tickets: {
        include: {
          zone: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const orderRows: any[][] = [];
  const ticketRows: any[][] = [];
  const consumoRows: any[][] = [];

  for (const ord of allOrders) {
    const isFreeEntry = ord.event.accessModel === "FREE_ENTRY";
    const estadoStr = ord.status === "PAID" ? "PAGADO" : "PENDIENTE";
    const payment = getPaymentSummary(ord);
    const fechaAdelanto = payment.isPartial
      ? formatPeruTs(ord.paymentValidatedAt ?? ord.paidAt)
      : "";
    const doorValidation = resolveDoorValidation(
      ord.tickets.map((tkt) => tkt.scanType)
    );

    orderRows.push([
      ord.code,
      ord.event.title,
      ord.buyerName,
      ord.buyerEmail,
      ord.buyerPhone ? `'${ord.buyerPhone}` : "",
      ord.buyerDocument ? `'${ord.buyerDocument}` : "",
      payment.total,
      estadoStr,
      formatPeruTs(ord.createdAt),
      formatPeruTs(ord.paidAt ?? ord.paymentValidatedAt),
      formatPeruTs(ord.accountingValidatedAt),
      payment.paymentLabel,
      payment.amountPaid,
      payment.pendingBalance,
      fechaAdelanto,
      formatSecurityScanRequirement(ord.event.requireSecurityScan),
      doorValidation,
      ord.isCollaboratorOrder ? "Colaborador" : "Público General",
      ord.appliedCode ?? "",
      ord.discountCode ?? "",
      Number(ord.discountAmount ?? 0),
    ]);

    for (const tkt of ord.tickets) {
      // Fix Kermés: si el evento es FREE_ENTRY, Zona = "Consumo" (nunca "General")
      const zonaDefinitiva = isFreeEntry ? "Consumo" : (tkt.zone?.name ?? "General");

      ticketRows.push([
        tkt.code,
        ord.code,
        ord.event.title,
        zonaDefinitiva,
        ord.buyerName,
        tkt.ownerName || ord.buyerName,
        tkt.status,
        formatPeruTs(tkt.createdAt),
        formatPeruTs(tkt.scannedAt),
        (tkt.scannedById ? userNameById.get(tkt.scannedById) : "") || "",
        formatSecurityScanRequirement(ord.event.requireSecurityScan),
        resolveDoorValidation([tkt.scanType]),
      ]);
    }

    for (const item of ord.items) {
      if (item.type === "PRODUCT") {
        const prodName = item.product?.catalogItem?.name ?? "Producto";
        const precioUnit =
          typeof item.unitPrice === "object"
            ? item.unitPrice.toNumber()
            : Number(item.unitPrice);
        const isDelivered = (item.deliveredQuantity ?? 0) >= item.quantity;

        consumoRows.push([
          ord.code,
          ord.event.title,
          prodName,
          item.quantity,
          precioUnit,
          isDelivered ? "ENTREGADO" : "PENDIENTE",
          isDelivered ? formatPeruTs(new Date()) : "",
        ]);
      }
    }
  }

  // 5. Traer auditoría
  const recentAudits = await prisma.auditLog.findMany({
    take: 100,
    orderBy: { createdAt: "desc" },
    include: { actor: true },
  });

  const auditRows = recentAudits.map((a) => [
    a.entityId,
    a.action,
    a.entity,
    a.actor?.name || a.actor?.email || a.actorId || "Sistema",
    serializeAuditValue(a.before),
    serializeAuditValue(a.after),
    formatPeruTs(a.createdAt),
    a.ipAddress || "",
    "OK",
  ]);

  // 6. Limpieza atómica de datos previos y volcado en un solo batch
  const clearRanges = [
    "'EVENTOS'!A2:J",
    "'ÓRDENES'!A2:Q",
    "'TICKETS'!A2:L",
    "'CONSUMOS'!A2:G",
    "'USUARIOS'!A2:E",
    "'AUDITORÍA'!A2:I",
    "'AMPLIACIONES DE AFORO'!A2:D",
    "'ESCANEOS'!A2:I",
  ];

  await sheets.spreadsheets.values.batchClear({
    spreadsheetId,
    requestBody: { ranges: clearRanges },
  });

  const updateData: sheets_v4.Schema$ValueRange[] = [];
  if (eventRows.length > 0) {
    updateData.push({ range: "'EVENTOS'!A2", values: eventRows });
  }
  if (userRows.length > 0) {
    updateData.push({ range: "'USUARIOS'!A2", values: userRows });
  }
  if (orderRows.length > 0) {
    updateData.push({ range: "'ÓRDENES'!A2", values: orderRows });
  }
  if (ticketRows.length > 0) {
    updateData.push({ range: "'TICKETS'!A2", values: ticketRows });
  }
  if (consumoRows.length > 0) {
    updateData.push({ range: "'CONSUMOS'!A2", values: consumoRows });
  }
  if (auditRows.length > 0) {
    updateData.push({ range: "'AUDITORÍA'!A2", values: auditRows });
  }
  if (capacityRows.length > 0) {
    updateData.push({ range: "'AMPLIACIONES DE AFORO'!A2", values: capacityRows });
  }
  if (scanRows.length > 0) {
    updateData.push({ range: "'ESCANEOS'!A2", values: scanRows });
  }

  if (updateData.length > 0) {
    await sheets.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: updateData,
      },
    });
  }

  // 7. Renderizar y formatear el Dashboard Ejecutivo
  await renderExecutiveDashboard();

  console.log(
    `[google-sheets] Full Batch Sync Completado: ${eventRows.length} eventos, ${orderRows.length} órdenes, ${ticketRows.length} tickets, ${consumoRows.length} consumos, ${userRows.length} usuarios, ${capacityRows.length} ampliaciones, ${scanRows.length} escaneos.`
  );

  return {
    eventsCount: eventRows.length,
    ordersCount: orderRows.length,
    ticketsCount: ticketRows.length,
    consumosCount: consumoRows.length,
    usersCount: userRows.length,
  };
}

// --- COMPATIBILIDAD RETROACTIVA ---
export async function appendOrUpdateSheet(payload: SheetRowPayload): Promise<boolean> {
  await syncOrden({
    codigo: payload.code,
    evento: payload.event,
    comprador: payload.name,
    email: payload.email,
    telefono: payload.phone,
    dni: payload.document,
    total: payload.total,
    estado: payload.status,
    fechaCompra: payload.date,
    fechaPago: payload.scannedAt,
  });
  return true;
}

export async function queueSheetSync(orderId: string, payload: SheetRowPayload) {
  const queueEntry = await prisma.sheetSyncQueue.create({
    data: {
      orderId,
      payload: payload as any,
      status: "PENDING",
      retries: 0,
    },
  });

  try {
    await appendOrUpdateSheet(payload);
    await prisma.sheetSyncQueue.update({
      where: { id: queueEntry.id },
      data: { status: "SYNCED", lastError: null },
    });
    return { success: true, status: "SYNCED" };
  } catch (err: any) {
    console.error(`[queueSheetSync] Error en intento inicial orden ${payload.code}:`, err.message);
    await prisma.sheetSyncQueue.update({
      where: { id: queueEntry.id },
      data: {
        status: "FAILED",
        retries: 1,
        lastError: err.message || "Error al conectar con Google Sheets",
      },
    });
    return { success: false, status: "FAILED", error: err.message };
  }
}
