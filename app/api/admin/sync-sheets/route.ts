// app/api/admin/sync-sheets/route.ts
// ============================================================
// SINCRONIZACIÓN ADMINISTRATIVA CON GOOGLE SHEETS
// Soporta sincronización individual o Full Data Warehouse Sync
// Solo acepta llamadas autenticadas con x-internal-secret o rol SUPERADMIN
// ============================================================

import { NextResponse } from "next/server";
import {
  syncOrden,
  ensureSheetTabs,
  formatPeruTs,
  syncDatabaseToSheetsFull,
} from "@/lib/google-sheets";
import { auth } from "@/auth";

export async function POST(req: Request) {
  // 1. Validar autorización (secret interno o sesión SUPERADMIN)
  const internalSecret = req.headers.get("x-internal-secret");
  const isAuthorizedSecret =
    internalSecret && internalSecret === process.env.INTERNAL_SECRET;

  if (!isAuthorizedSecret) {
    const session = await auth();
    // @ts-ignore
    const userRole = session?.user?.role;
    if (userRole !== "SUPERADMIN" && userRole !== "COORDINATOR") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { full, code, date, name, email, phone, document, event, total, status } = body;

    // A. Sincronización completa de toda la base de datos
    if (full === true) {
      const stats = await syncDatabaseToSheetsFull();
      return NextResponse.json({ success: true, mode: "FULL_SYNC", stats });
    }

    // B. Sincronización individual de orden
    if (!code) {
      return NextResponse.json(
        { error: "Falta el campo 'code' o envía { full: true } para réplica completa." },
        { status: 400 }
      );
    }

    await ensureSheetTabs();

    await syncOrden({
      codigo: code,
      evento: event ?? "",
      comprador: name ?? "",
      email: email ?? "",
      telefono: phone,
      dni: document,
      total: Number(total ?? 0),
      estado: status ?? "PENDIENTE",
      fechaCompra: date ?? formatPeruTs(),
    });

    return NextResponse.json({ success: true, mode: "ORDER_SYNC", code });
  } catch (error: any) {
    console.error("[sync-sheets] Error Google Sheets:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
