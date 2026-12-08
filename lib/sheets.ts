// lib/sheets.ts
// ============================================================
// SERVICIO DE SINCRONIZACIÓN CON GOOGLE SHEETS Y COLA DE REINTENTOS
// ============================================================

import { prisma } from "@/lib/prisma";
import { google } from "googleapis";

function buildAuth() {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON no configurado");
  }

  let credentials: {
    type?: string;
    client_email?: string;
    private_key?: string;
    private_key_id?: string;
    project_id?: string;
  };
  try {
    credentials = JSON.parse(raw);
  } catch {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON no es un JSON válido");
  }

  return new google.auth.GoogleAuth({
    credentials,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
}

const auth = buildAuth();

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

/**
 * Escribe o actualiza directamente en Google Sheets
 */
export async function appendOrUpdateSheet(payload: SheetRowPayload): Promise<boolean> {
  const spreadsheetId = process.env.GOOGLE_SHEET_ID;
  if (!spreadsheetId) {
    throw new Error("Variable de entorno GOOGLE_SHEET_ID no configurada.");
  }

  const sheets = google.sheets({ version: "v4", auth });

  // 1. Leer columna A para ver si ya existe la fila
  const readRes = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: "Sheet1!A:A",
  });

  const rows = readRes.data.values || [];
  const existingRowIndex = rows.findIndex((row) => row[0] === payload.code);

  const values = [
    [
      payload.code || "",
      payload.date || "",
      payload.name || "",
      payload.email || "",
      payload.phone ? `'${payload.phone}` : "",
      payload.document ? `'${payload.document}` : "",
      payload.event || "",
      payload.items || "",
      payload.total || 0,
      payload.status || "PENDIENTE",
      payload.scannedBy || "",
      payload.scannedAt || "",
    ],
  ];

  if (existingRowIndex !== -1) {
    const rowNumber = existingRowIndex + 1;
    await sheets.spreadsheets.values.update({
      spreadsheetId,
      range: `Sheet1!A${rowNumber}:L${rowNumber}`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values },
    });
  } else {
    await sheets.spreadsheets.values.append({
      spreadsheetId,
      range: "Sheet1!A:L",
      valueInputOption: "USER_ENTERED",
      requestBody: { values },
    });
  }

  return true;
}

/**
 * Encola un registro en SheetSyncQueue e intenta procesarlo de inmediato
 */
export async function queueSheetSync(orderId: string, payload: SheetRowPayload) {
  // Crear o actualizar en cola
  const queueEntry = await prisma.sheetSyncQueue.create({
    data: {
      orderId,
      payload: payload as any,
      status: "PENDING",
      retries: 0,
    },
  });

  // Intento de disparo inmediato en segundo plano
  try {
    await appendOrUpdateSheet(payload);
    await prisma.sheetSyncQueue.update({
      where: { id: queueEntry.id },
      data: { status: "SYNCED", lastError: null },
    });
    return { success: true, status: "SYNCED" };
  } catch (err: any) {
    console.error(`[queueSheetSync] Error en intento inicial para orden ${payload.code}:`, err.message);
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
