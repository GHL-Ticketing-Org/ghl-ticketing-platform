// app/api/admin/export/excel/route.ts
// ============================================================
// EXPORTACIÓN A EXCEL POR EVENTO — GERENCIA Y CONTABILIDAD
// Paleta GHL: Azul (#0F4C81), Dorado (#C5A059), Gris (#F4F6F8), Azul Oscuro (#0A1F2E)
// Estructura de 3 Hojas: Resumen, Órdenes, Tickets
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import ExcelJS from "exceljs";
import { auth } from "@/auth";
import {
  formatCapacityIncrease,
  formatPeruTs,
  getLatestCapacityIncrease,
} from "@/lib/google-sheets";
import { getPaymentSummary, roundMoney } from "@/lib/payment-summary";
import { parsePeruDayEnd, parsePeruDayStart } from "@/lib/dates";
import {
  formatSecurityScanRequirement,
  resolveDoorValidation,
} from "@/lib/payment-summary";
import { getCategoryLabel } from "@/lib/category-labels";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  // 1. Verificación de Seguridad (SUPERADMIN o COORDINATOR)
  const session = await auth();
  // @ts-ignore
  const role = session?.user?.role;
  if (!session || (role !== "SUPERADMIN" && role !== "COORDINATOR")) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get("eventId");
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");

  if (!eventId) {
    return NextResponse.json(
      { error: "Debe especificar el ID del evento (eventId)." },
      { status: 400 }
    );
  }

  try {
    // 2. Consulta de Datos del Evento, Zonas, Órdenes y Tickets
    const event = await prisma.event.findUnique({
      where: { id: eventId },
      include: {
        zones: { orderBy: { order: "asc" } },
        products: { include: { catalogItem: true } },
      },
    });

    if (!event) {
      return NextResponse.json({ error: "Evento no encontrado." }, { status: 404 });
    }

    const lastCapacityIncrease = await getLatestCapacityIncrease(eventId);

    const orderWhere: any = { eventId };
    if (startDate || endDate) {
      orderWhere.createdAt = {};
      const start = parsePeruDayStart(startDate);
      const end = parsePeruDayEnd(endDate);
      if (start) orderWhere.createdAt.gte = start;
      if (end) orderWhere.createdAt.lte = end;
    }

    const orders = await prisma.order.findMany({
      where: orderWhere,
      include: {
        items: {
          include: {
            zone: true,
            product: { include: { catalogItem: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const tickets = await prisma.ticket.findMany({
      where: { order: orderWhere },
      include: {
        zone: true,
        order: true,
      },
      orderBy: { createdAt: "desc" },
    });

    const capacityLogs = await prisma.eventCapacityLog.findMany({
      where: { eventId },
      orderBy: { createdAt: "desc" },
    });

    const capacityAdminIds = Array.from(
      new Set(
        capacityLogs
          .map((log) => log.adminId)
          .filter((id): id is string => Boolean(id))
      )
    );
    const capacityAdmins = capacityAdminIds.length
      ? await prisma.user.findMany({
          where: { id: { in: capacityAdminIds } },
          select: { id: true, name: true, email: true },
        })
      : [];
    const capacityAdminNameById = new Map(
      capacityAdmins.map((admin) => [admin.id, admin.name || admin.email])
    );

    const scanLogs = await prisma.scanLog.findMany({
      where: { ticket: { order: { eventId } } },
      include: {
        scannedBy: { select: { name: true, email: true } },
        ticket: { select: { code: true, zone: { select: { name: true } } } },
      },
      orderBy: { createdAt: "desc" },
      take: 2000,
    });

    const isFreeEntry = event.accessModel === "FREE_ENTRY";

    // Tickets agrupados por orden para saber quién validó en puerta.
    const ticketsByOrder = tickets.reduce((acc, ticket) => {
      if (!acc[ticket.orderId]) acc[ticket.orderId] = [];
      acc[ticket.orderId].push(ticket);
      return acc;
    }, {} as Record<string, typeof tickets>);

    // 3. Cálculos de Negocio
    // Solo sumamos dinero REALMENTE cobrado (amountPaid), nunca el total
    // teórico de una orden que aún tiene saldo pendiente.
    const paidOrders = orders.filter((o) => o.status === "PAID");
    const excludedStatuses = ["CANCELLED", "REFUNDED", "FAILED", "EXPIRED"];
    const activeOrders = orders.filter((o) => !excludedStatuses.includes(o.status));
    // Órdenes con QRs emitidos (pagadas o con adelanto confirmado).
    const issuedOrders = activeOrders.filter(
      (o) => o.status === "PAID" || o.status === "PENDING_BALANCE"
    );

    const paymentSummaries = new Map(
      orders.map((o) => [o.id, getPaymentSummary(o)])
    );
    const totalRecaudado = roundMoney(
      activeOrders.reduce(
        (sum, o) => sum + (paymentSummaries.get(o.id)?.amountPaid ?? 0),
        0
      )
    );
    const saldoPendienteTotal = roundMoney(
      activeOrders.reduce(
        (sum, o) => sum + (paymentSummaries.get(o.id)?.pendingBalance ?? 0),
        0
      )
    );
    const deudoresCount = activeOrders.filter(
      (o) => (paymentSummaries.get(o.id)?.pendingBalance ?? 0) > 0.009
    ).length;

    const ticketsVendidos = tickets.length;
    const asistentesEscaneados = tickets.filter((t) => t.status === "USED").length;
    const tasaAsistencia =
      ticketsVendidos > 0 ? ((asistentesEscaneados / ticketsVendidos) * 100).toFixed(1) : "0.0";

    // 4. Construcción del Libro de Excel con ExcelJS
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "GHL Lago Titicaca - Sistema de Ticketing";
    workbook.created = new Date();

    // ── HOJA 1: RESUMEN ──────────────────────────────────────────
    const wsResumen = workbook.addWorksheet("Resumen");
    wsResumen.views = [{ showGridLines: true }];

    // Banner Principal
    wsResumen.mergeCells("B2:F2");
    const cellTitle = wsResumen.getCell("B2");
    cellTitle.value = "HOTEL GHL LAGO TITICACA — RESUMEN EJECUTIVO DE EVENTO";
    cellTitle.font = { bold: true, size: 14, color: { argb: "FFFFFFFF" } };
    cellTitle.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    cellTitle.alignment = { horizontal: "center", vertical: "middle" };
    wsResumen.getRow(2).height = 36;

    // Subtítulo con Evento y Fecha
    wsResumen.mergeCells("B3:F3");
    const cellSub = wsResumen.getCell("B3");
    cellSub.value = `${event.title} • Modelo: ${event.accessModel} • Fecha: ${formatPeruTs(event.startsAt)}`;
    cellSub.font = { bold: true, size: 10, color: { argb: "FF0A1F2E" } };
    cellSub.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC5A059" } };
    cellSub.alignment = { horizontal: "center", vertical: "middle" };
    wsResumen.getRow(3).height = 22;

    // Encabezado de KPIs
    wsResumen.getCell("B5").value = "Indicador Clave (KPI)";
    wsResumen.getCell("C5").value = "Valor Registrado";
    wsResumen.getRow(5).font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    wsResumen.getRow(5).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0A1F2E" } };
    wsResumen.getRow(5).height = 24;

    const resumenKpis: [string, any, string?][] = [
      ["Monto Total Cobrado (S/)", totalRecaudado, '"S/ "#,##0.00'],
      ["Saldo Pendiente por Cobrar (S/)", saldoPendienteTotal, '"S/ "#,##0.00'],
      ["Clientes con Saldo Pendiente (Deudores)", deudoresCount, "#,##0"],
      ["Tickets Emitidos / Vendidos", ticketsVendidos, "#,##0"],
      ["Asistentes Registrados (Escaneados)", asistentesEscaneados, "#,##0"],
      ["Tasa de Asistencia Efectiva", `${tasaAsistencia}%`],
      [
        "Regla de Escaneo en Puerta",
        event.requireSecurityScan
          ? "Requerido (Seguridad)"
          : "No requerido (solo Mozo)",
      ],
      ["Aforo Máximo Autorizado", event.maxCapacity, "#,##0"],
      [
        "Última Ampliación de Aforo",
        formatCapacityIncrease(lastCapacityIncrease) || "Sin ampliaciones",
      ],
      ["Total de Órdenes Pagadas", paidOrders.length, "#,##0"],
      ["Total de Órdenes Pendientes", orders.length - paidOrders.length, "#,##0"],
    ];

    resumenKpis.forEach((kpi, idx) => {
      const rowNum = 6 + idx;
      wsResumen.getCell(`B${rowNum}`).value = kpi[0];
      wsResumen.getCell(`C${rowNum}`).value = kpi[1];
      if (kpi[2] && typeof kpi[1] === "number") {
        wsResumen.getCell(`C${rowNum}`).numFmt = kpi[2];
      }

      wsResumen.getCell(`B${rowNum}`).font = { bold: true, size: 10, color: { argb: "FF0A1F2E" } };
      wsResumen.getCell(`C${rowNum}`).font = { bold: true, size: 11, color: { argb: "FF0F4C81" } };
      wsResumen.getRow(rowNum).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: idx % 2 === 0 ? "FFF4F6F8" : "FFFFFFFF" },
      };
      wsResumen.getRow(rowNum).height = 22;
    });

    // Desglose por Zonas o Productos
    const desgloseStartRow = 6 + resumenKpis.length + 2;
    wsResumen.mergeCells(`B${desgloseStartRow}:F${desgloseStartRow}`);
    const cellDesglose = wsResumen.getCell(`B${desgloseStartRow}`);
    cellDesglose.value = isFreeEntry ? "DESGLOSE DE PRODUCTOS Y CONSUMOS" : "DESGLOSE POR ZONA Y AFORO";
    cellDesglose.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
    cellDesglose.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    cellDesglose.alignment = { horizontal: "center", vertical: "middle" };
    wsResumen.getRow(desgloseStartRow).height = 26;

    if (isFreeEntry) {
      // Tabla Productos
      const pHeaderRow = desgloseStartRow + 1;
      wsResumen.getCell(`B${pHeaderRow}`).value = "Producto";
      wsResumen.getCell(`C${pHeaderRow}`).value = "Categoría";
      wsResumen.getCell(`D${pHeaderRow}`).value = "Precio Base (S/)";
      wsResumen.getCell(`E${pHeaderRow}`).value = "Cantidad Vendida";
      wsResumen.getCell(`F${pHeaderRow}`).value = "Total Recaudado (S/)";
      wsResumen.getRow(pHeaderRow).font = { bold: true, color: { argb: "FFFFFFFF" } };
      wsResumen.getRow(pHeaderRow).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0A1F2E" } };

      event.products.forEach((prod, pIdx) => {
        const pRow = pHeaderRow + 1 + pIdx;
        const nombre = prod.catalogItem?.name || "Producto";
        const cat = getCategoryLabel(prod.catalogItem?.category);
        const precio = Number(prod.customPrice);

        // Calcular cantidad vendida (órdenes con QRs emitidos)
        let cantVendida = 0;
        issuedOrders.forEach((o) => {
          o.items.forEach((it) => {
            if (it.productId === prod.id) cantVendida += it.quantity;
          });
        });

        const totalProd = cantVendida * precio;

        wsResumen.getCell(`B${pRow}`).value = nombre;
        wsResumen.getCell(`C${pRow}`).value = cat;
        wsResumen.getCell(`D${pRow}`).value = precio;
        wsResumen.getCell(`E${pRow}`).value = cantVendida;
        wsResumen.getCell(`F${pRow}`).value = totalProd;

        wsResumen.getCell(`D${pRow}`).numFmt = '"S/ "#,##0.00';
        wsResumen.getCell(`F${pRow}`).numFmt = '"S/ "#,##0.00';
        wsResumen.getRow(pRow).height = 20;
      });
    } else {
      // Tabla Zonas
      const zHeaderRow = desgloseStartRow + 1;
      wsResumen.getCell(`B${zHeaderRow}`).value = "Zona";
      wsResumen.getCell(`C${zHeaderRow}`).value = "Precio (S/)";
      wsResumen.getCell(`D${zHeaderRow}`).value = "Capacidad";
      wsResumen.getCell(`E${zHeaderRow}`).value = "Tickets Vendidos";
      wsResumen.getCell(`F${zHeaderRow}`).value = "Recaudación Total (S/)";
      wsResumen.getRow(zHeaderRow).font = { bold: true, color: { argb: "FFFFFFFF" } };
      wsResumen.getRow(zHeaderRow).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0A1F2E" } };

      event.zones.forEach((zone, zIdx) => {
        const zRow = zHeaderRow + 1 + zIdx;
        const precio = Number(zone.price);
        const vendidos = zone.soldCount;
        const totalZona = vendidos * precio;

        wsResumen.getCell(`B${zRow}`).value = zone.name;
        wsResumen.getCell(`C${zRow}`).value = precio;
        wsResumen.getCell(`D${zRow}`).value = zone.capacity;
        wsResumen.getCell(`E${zRow}`).value = vendidos;
        wsResumen.getCell(`F${zRow}`).value = totalZona;

        wsResumen.getCell(`C${zRow}`).numFmt = '"S/ "#,##0.00';
        wsResumen.getCell(`F${zRow}`).numFmt = '"S/ "#,##0.00';
        wsResumen.getRow(zRow).height = 20;
      });
    }

    wsResumen.columns = [
      { width: 4 },
      { width: 38 },
      { width: 22 },
      { width: 18 },
      { width: 20 },
      { width: 24 },
    ];

    // ── HOJA 2: ÓRDENES ──────────────────────────────────────────
    // Columnas: Código, Comprador, Email, Total, Monto Pagado,
    // Saldo Pendiente, Tipo de Pago, Detalle, Estado, Fecha
    const wsOrdenes = workbook.addWorksheet("Órdenes");
    wsOrdenes.columns = [
      { header: "Código", key: "code", width: 22 },
      { header: "Comprador", key: "buyerName", width: 30 },
      { header: "Email", key: "buyerEmail", width: 32 },
      { header: "Total", key: "total", width: 18 },
      { header: "Monto Pagado", key: "amountPaid", width: 18 },
      { header: "Saldo Pendiente", key: "pendingBalance", width: 18 },
      { header: "Tipo de Pago", key: "paymentLabel", width: 22 },
      { header: "Detalle", key: "detail", width: 42 },
      { header: "Estado", key: "status", width: 24 },
      { header: "Fecha", key: "date", width: 24 },
      { header: "Requiere Escaneo Seguridad", key: "requiresScan", width: 26 },
      { header: "Validado en Puerta", key: "doorValidation", width: 22 },
    ];

    // Estilo Encabezado Órdenes (Azul GHL)
    wsOrdenes.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    wsOrdenes.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    wsOrdenes.getRow(1).alignment = { horizontal: "center", vertical: "middle" };
    wsOrdenes.getRow(1).height = 30;

    orders.forEach((o, idx) => {
      const payment = paymentSummaries.get(o.id) ?? getPaymentSummary(o);

      // Detalle de compra para Contabilidad (ej: "2x Menú Adulto, 1x Cerveza")
      const itemsList = o.items.map((it) => {
        const desc =
          it.zone?.name ||
          it.product?.catalogItem?.name ||
          (it.type === "TICKET" ? "Ticket Entrada" : "Consumo");
        return `${it.quantity}x ${desc}`;
      });
      const detalleStr = itemsList.length > 0 ? itemsList.join(", ") : "-";

      const estadoLabel =
        o.status === "PAID"
          ? "PAGADO"
          : o.status === "PENDING_BALANCE"
          ? "DEUDOR / SALDO PENDIENTE"
          : "PENDIENTE";

      const row = wsOrdenes.addRow({
        code: o.code,
        buyerName: o.buyerName,
        buyerEmail: o.buyerEmail,
        total: payment.total,
        amountPaid: payment.amountPaid,
        pendingBalance: payment.pendingBalance,
        paymentLabel: payment.paymentLabel,
        detail: detalleStr,
        status: estadoLabel,
        date: formatPeruTs(o.paidAt ?? o.createdAt),
        requiresScan: formatSecurityScanRequirement(event.requireSecurityScan),
        doorValidation: resolveDoorValidation(
          (ticketsByOrder[o.id] ?? []).map((ticket) => ticket.scanType)
        ),
      });

      // Formato moneda para Total / Monto Pagado / Saldo Pendiente (D, E, F)
      row.getCell(4).numFmt = '"S/ "#,##0.00';
      row.getCell(5).numFmt = '"S/ "#,##0.00';
      row.getCell(6).numFmt = '"S/ "#,##0.00';
      row.height = 20;

      // Color alternado Gris GHL
      if (idx % 2 === 0) {
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F6F8" } };
      }
    });

    // ── HOJA 3: TICKETS ──────────────────────────────────────────
    // Columnas exactas: Código, Comprador, Acompañante, Zona, Estado, Fecha de Escaneo
    const wsTickets = workbook.addWorksheet("Tickets");
    wsTickets.columns = [
      { header: "Código", key: "code", width: 26 },
      { header: "Comprador", key: "buyerName", width: 28 },
      { header: "Acompañante", key: "ownerName", width: 28 },
      { header: "Zona", key: "zone", width: 26 },
      { header: "Estado", key: "status", width: 16 },
      { header: "Fecha de Escaneo", key: "scannedAt", width: 24 },
      { header: "Requiere Escaneo Seguridad", key: "requiresScan", width: 26 },
      { header: "Validado en Puerta", key: "doorValidation", width: 22 },
    ];

    // Estilo Encabezado Tickets (Azul GHL)
    wsTickets.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    wsTickets.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    wsTickets.getRow(1).alignment = { horizontal: "center", vertical: "middle" };
    wsTickets.getRow(1).height = 30;

    tickets.forEach((tkt, idx) => {
      // Fix Kermés: si el evento es FREE_ENTRY, Zona = "Consumo" (nunca "General")
      const zonaNombre = isFreeEntry ? "Consumo" : (tkt.zone?.name || "General");

      const row = wsTickets.addRow({
        code: tkt.code,
        buyerName: tkt.order.buyerName,
        ownerName: tkt.ownerName || tkt.order.buyerName,
        zone: zonaNombre,
        status: tkt.status === "USED" ? "USADO" : tkt.status === "VALID" ? "VÁLIDO" : tkt.status,
        scannedAt: tkt.scannedAt ? formatPeruTs(tkt.scannedAt) : "-",
        requiresScan: formatSecurityScanRequirement(event.requireSecurityScan),
        doorValidation: resolveDoorValidation([tkt.scanType]),
      });

      row.height = 20;
      if (idx % 2 === 0) {
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F6F8" } };
      }
    });

    // ── HOJA 4: AMPLIACIONES DE AFORO ────────────────────────────
    const wsAforo = workbook.addWorksheet("Ampliaciones de Aforo");
    wsAforo.columns = [
      { header: "Evento", key: "evento", width: 38 },
      { header: "Entradas Añadidas", key: "added", width: 20 },
      { header: "Fecha y Hora Exacta (Lima)", key: "createdAtLima", width: 28 },
      { header: "Admin", key: "admin", width: 28 },
    ];
    wsAforo.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    wsAforo.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    wsAforo.getRow(1).alignment = { horizontal: "center", vertical: "middle" };
    wsAforo.getRow(1).height = 28;

    capacityLogs.forEach((log, idx) => {
      const row = wsAforo.addRow({
        evento: event.title,
        added: log.addedCapacity,
        createdAtLima: log.createdAtLima ?? formatPeruTs(log.createdAt),
        admin:
          (log.adminId ? capacityAdminNameById.get(log.adminId) : "") ||
          "Sistema",
      });
      row.height = 20;
      if (idx % 2 === 0) {
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F6F8" } };
      }
    });

    // ── HOJA 5: REGISTRO DE ESCÁNER ─────────────────────────────
    const wsEscaneos = workbook.addWorksheet("Escaneos");
    wsEscaneos.columns = [
      { header: "Ticket", key: "ticket", width: 26 },
      { header: "Evento", key: "evento", width: 34 },
      { header: "Zona", key: "zona", width: 24 },
      { header: "Escaneado por", key: "scannedBy", width: 28 },
      { header: "Fecha y Hora Exacta (Lima)", key: "createdAtLima", width: 28 },
      { header: "Resultado", key: "result", width: 20 },
    ];
    wsEscaneos.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
    wsEscaneos.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    wsEscaneos.getRow(1).alignment = { horizontal: "center", vertical: "middle" };
    wsEscaneos.getRow(1).height = 28;

    scanLogs.forEach((log, idx) => {
      const row = wsEscaneos.addRow({
        ticket: log.ticket?.code ?? "—",
        evento: event.title,
        zona: log.ticket?.zone?.name ?? "—",
        scannedBy:
          log.scannedBy?.name || log.scannedBy?.email || "Personal",
        createdAtLima: log.createdAtLima ?? formatPeruTs(log.createdAt),
        result: log.result,
      });
      row.height = 20;
      if (idx % 2 === 0) {
        row.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF4F6F8" } };
      }
    });

    // 5. Generar Buffer y Respuesta HTTP
    const buffer = await workbook.xlsx.writeBuffer();
    const cleanSlug = event.slug || "evento";

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="Reporte-GHL-${cleanSlug}-${Date.now()}.xlsx"`,
      },
    });
  } catch (error: any) {
    console.error("[export/excel] Error generando Excel:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
