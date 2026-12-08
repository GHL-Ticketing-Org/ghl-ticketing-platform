// app/api/admin/export/cierre-caja/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import ExcelJS from "exceljs";
import { auth } from "@/auth";
import { parsePeruDayEnd, parsePeruDayStart } from "@/lib/dates";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const session = await auth();
  // @ts-ignore
  const role = session?.user?.role;
  if (!session || (role !== "SUPERADMIN" && role !== "COORDINATOR")) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get("eventId");
  const dateFrom = searchParams.get("dateFrom");
  const dateTo = searchParams.get("dateTo");

  try {
    const where: any = { status: "PAID" };
    if (eventId) where.eventId = eventId;
    if (dateFrom || dateTo) {
      where.paidAt = {};
      const start = parsePeruDayStart(dateFrom);
      const end = parsePeruDayEnd(dateTo);
      if (start) where.paidAt.gte = start;
      if (end) where.paidAt.lte = end;
    }

    const [orders, zones, event] = await Promise.all([
      prisma.order.findMany({
        where,
        include: {
          items: { include: { zone: true, product: { include: { catalogItem: true } } } },
          event: true,
          tickets: true,
        },
        orderBy: { paidAt: "desc" },
      }),
      prisma.eventZone.findMany({
        where: eventId ? { eventId } : {},
        include: { event: true },
      }),
      eventId ? prisma.event.findUnique({ where: { id: eventId } }) : null,
    ]);

    const totalVentas = orders.reduce((sum, o) => sum + Number(o.total), 0);
    // En Perú: Total = Base + IGV(18%) => Base = Total / 1.18, IGV = Total - Base
    const baseImponible = totalVentas / 1.18;
    const totalIgv = totalVentas - baseImponible;

    const totalAforoCapacidad = zones.reduce((sum, z) => sum + z.capacity, 0);
    const totalAforoSoldCount = zones.reduce((sum, z) => sum + z.soldCount, 0);
    const porcentajeOcupacion =
      totalAforoCapacidad > 0 ? ((totalAforoSoldCount / totalAforoCapacidad) * 100).toFixed(1) : "0";

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "GHL Lago Titicaca - Ticketing";
    workbook.created = new Date();

    // ── HOJA 1: RESUMEN DE CIERRE DE CAJA ────────────────────────
    const wsResumen = workbook.addWorksheet("Cierre de Caja");
    wsResumen.views = [{ showGridLines: true }];

    // Título
    wsResumen.mergeCells("B2:E2");
    const titleCell = wsResumen.getCell("B2");
    titleCell.value = "CIERRE DE CAJA Y LIQUIDACIÓN FISCAL";
    titleCell.font = { bold: true, size: 16, color: { argb: "FFFFFFFF" } };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    wsResumen.getRow(2).height = 40;

    // Subtítulo
    wsResumen.mergeCells("B3:E3");
    const subCell = wsResumen.getCell("B3");
    subCell.value = `Generado el: ${new Date().toLocaleString("es-PE", { timeZone: "America/Lima" })} ${
      event ? `• Evento: ${event.title}` : "• Consolidado General"
    }`;
    subCell.font = { italic: true, size: 10, color: { argb: "FF555555" } };
    subCell.alignment = { horizontal: "center", vertical: "middle" };
    wsResumen.getRow(3).height = 20;

    // Métricas Financieras (KPI Cards)
    const kpis = [
      ["VENTAS TOTALES (CON IGV)", totalVentas, "FFC5A059"],
      ["BASE IMPONIBLE (SUBTOTAL)", baseImponible, "FF0F4C81"],
      ["DESGLOSE IGV (18%)", totalIgv, "FF2563EB"],
      ["ÓRDENES COBRADAS", orders.length, "FF10B981"],
    ];

    wsResumen.getCell("B5").value = "Concepto Financiero";
    wsResumen.getCell("C5").value = "Monto (PEN)";
    wsResumen.getRow(5).font = { bold: true, color: { argb: "FFFFFFFF" } };
    wsResumen.getRow(5).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0A1F2E" } };

    kpis.forEach((kpi, idx) => {
      const r = 6 + idx;
      wsResumen.getCell(`B${r}`).value = kpi[0];
      wsResumen.getCell(`C${r}`).value = kpi[1];
      if (typeof kpi[1] === "number" && idx < 3) {
        wsResumen.getCell(`C${r}`).numFmt = '"S/ "#,##0.00';
      }
      wsResumen.getCell(`B${r}`).font = { bold: true };
      wsResumen.getCell(`C${r}`).font = { bold: true, size: 12 };
      wsResumen.getRow(r).height = 24;
    });

    // Control de Aforo
    const aforoRow = 12;
    wsResumen.getCell(`B${aforoRow}`).value = "Control de Aforo y Capacidad";
    wsResumen.getCell(`C${aforoRow}`).value = "Datos";
    wsResumen.getRow(aforoRow).font = { bold: true, color: { argb: "FFFFFFFF" } };
    wsResumen.getRow(aforoRow).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0A1F2E" },
    };

    wsResumen.getCell(`B${aforoRow + 1}`).value = "Capacidad Total Autorizada";
    wsResumen.getCell(`C${aforoRow + 1}`).value = totalAforoCapacidad;

    wsResumen.getCell(`B${aforoRow + 2}`).value = "Tickets Vendidos / Ocupados";
    wsResumen.getCell(`C${aforoRow + 2}`).value = totalAforoSoldCount;

    wsResumen.getCell(`B${aforoRow + 3}`).value = "Porcentaje de Ocupación";
    wsResumen.getCell(`C${aforoRow + 3}`).value = `${porcentajeOcupacion}%`;
    wsResumen.getCell(`C${aforoRow + 3}`).font = { bold: true, color: { argb: "FF10B981" } };

    // Desglose por Zonas
    const zonaStart = aforoRow + 5;
    wsResumen.getCell(`B${zonaStart}`).value = "Zona";
    wsResumen.getCell(`C${zonaStart}`).value = "Capacidad";
    wsResumen.getCell(`D${zonaStart}`).value = "Vendidos";
    wsResumen.getCell(`E${zonaStart}`).value = "Ocupación %";
    wsResumen.getRow(zonaStart).font = { bold: true };

    zones.forEach((z, i) => {
      const zr = zonaStart + 1 + i;
      const pct = z.capacity > 0 ? ((z.soldCount / z.capacity) * 100).toFixed(1) : "0";
      wsResumen.getCell(`B${zr}`).value = `${z.name} (${z.event?.title || ""})`;
      wsResumen.getCell(`C${zr}`).value = z.capacity;
      wsResumen.getCell(`D${zr}`).value = z.soldCount;
      wsResumen.getCell(`E${zr}`).value = `${pct}%`;
    });

    wsResumen.columns = [{ width: 5 }, { width: 35 }, { width: 22 }, { width: 20 }, { width: 20 }];

    // ── HOJA 2: DETALLE DE ÓRDENES PAGADAS ───────────────────────
    const wsOrdenes = workbook.addWorksheet("Detalle Órdenes");
    wsOrdenes.columns = [
      { header: "Código", key: "code", width: 18 },
      { header: "Fecha Pago", key: "paidAt", width: 20 },
      { header: "Cliente", key: "buyerName", width: 25 },
      { header: "DNI / RUC", key: "buyerDocument", width: 16 },
      { header: "Email", key: "buyerEmail", width: 28 },
      { header: "Evento", key: "event", width: 25 },
      { header: "Base (Subtotal)", key: "base", width: 18 },
      { header: "IGV (18%)", key: "igv", width: 16 },
      { header: "Total Cobrado", key: "total", width: 18 },
      { header: "Validado Por", key: "confirmedById", width: 18 },
    ];

    wsOrdenes.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    wsOrdenes.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    wsOrdenes.getRow(1).height = 28;

    orders.forEach((o) => {
      const tot = Number(o.total);
      const base = tot / 1.18;
      const igv = tot - base;

      const r = wsOrdenes.addRow({
        code: o.code,
        paidAt: o.paidAt
          ? new Date(o.paidAt).toLocaleString("es-PE", { timeZone: "America/Lima" })
          : "-",
        buyerName: o.buyerName,
        buyerDocument: o.buyerDocument || "-",
        buyerEmail: o.buyerEmail,
        event: o.event.title,
        base,
        igv,
        total: tot,
        confirmedById: o.confirmedById ? "Coordinador" : "Online",
      });

      r.getCell(7).numFmt = '"S/ "#,##0.00';
      r.getCell(8).numFmt = '"S/ "#,##0.00';
      r.getCell(9).numFmt = '"S/ "#,##0.00';
    });

    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="cierre-de-caja-${Date.now()}.xlsx"`,
      },
    });
  } catch (error: any) {
    console.error("[cierre-caja] Error generando reporte:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
