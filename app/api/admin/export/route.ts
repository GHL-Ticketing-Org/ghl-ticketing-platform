// app/api/admin/export/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import ExcelJS from "exceljs";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import {
  formatSecurityScanRequirement,
  resolveDoorValidation,
} from "@/lib/payment-summary";
import { parsePeruDayEnd, parsePeruDayStart } from "@/lib/dates";

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  try {
    await requireRole("SUPERADMIN", "COORDINATOR");
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "No autorizado. Se requiere rol SUPERADMIN o COORDINATOR." },
        { status: 403 }
      );
    }
    throw error;
  }

  const { searchParams } = new URL(req.url);
  const eventId = searchParams.get("eventId");
  const startDate = searchParams.get("startDate");
  const endDate = searchParams.get("endDate");

  if (!eventId) {
    return NextResponse.json({ error: "Falta el ID del evento." }, { status: 400 });
  }

  try {
    const dateFilter: any = {};
    const start = parsePeruDayStart(startDate);
    const end = parsePeruDayEnd(endDate);
    if (start) dateFilter.gte = start;
    if (end) dateFilter.lte = end;

    const whereClause: any = { eventId };
    if (startDate || endDate) whereClause.createdAt = dateFilter;

    // 1. Consulta sin el include problemático de scannedBy
    const orders = await prisma.order.findMany({
      where: whereClause,
      include: {
        items: { include: { zone: true, product: { include: { catalogItem: true } } } },
        event: true,
        tickets: true, // <-- Solo los tickets, sin la relación anidada
      },
      orderBy: { createdAt: "desc" },
    });

    // Crear libro de Excel
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet("Reporte de Ventas");

    // Definir columnas
    worksheet.columns = [
      { header: "Código Orden", key: "code", width: 20 },
      { header: "Fecha Compra", key: "date", width: 20 },
      { header: "Cliente", key: "name", width: 25 },
      { header: "Email", key: "email", width: 30 },
      { header: "Teléfono", key: "phone", width: 15 },
      { header: "DNI", key: "document", width: 15 },
      { header: "Evento", key: "event", width: 25 },
      { header: "Detalle (Zonas/Productos)", key: "items", width: 40 },
      { header: "Total (S/)", key: "total", width: 15 },
      { header: "Estado Pago", key: "status", width: 15 },
      { header: "Escaneado por", key: "scannedBy", width: 20 },
      { header: "Fecha Escaneo", key: "scannedAt", width: 20 },
      { header: "Requiere Escaneo Seguridad", key: "requiresScan", width: 26 },
      { header: "Validado en Puerta", key: "doorValidation", width: 22 },
    ];

    // Estilo de cabeceras (Azul Titicaca)
    worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    worksheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F4C81" } };
    worksheet.getRow(1).alignment = { vertical: "middle", horizontal: "center" };
    worksheet.getRow(1).height = 30;

    // Agregar datos
    orders.forEach((order) => {
      const itemsDetail = order.items
        .map((item) => `${item.quantity}x ${item.zone ? item.zone.name : item.product?.catalogItem.name}`)
        .join(" | ");

      // Tomamos el primer ticket
      const firstTicket = order.tickets[0];

      const row = worksheet.addRow({
        code: order.code,
        date: new Date(order.createdAt).toLocaleString("es-PE", { timeZone: "America/Lima" }),
        name: order.buyerName,
        email: order.buyerEmail,
        phone: order.buyerPhone,
        document: order.buyerDocument || "",
        event: order.event.title,
        items: itemsDetail,
        total: Number(order.total),
        status: order.status === "PAID" ? "Pagado" : "Pendiente",
        // Como no tenemos la relación, mostramos el ID o "Staff"
        scannedBy: firstTicket?.scannedById ? "Staff" : "No escaneado", 
        scannedAt: firstTicket?.scannedAt ? new Date(firstTicket.scannedAt).toLocaleString("es-PE", { timeZone: "America/Lima" }) : "-",
        requiresScan: formatSecurityScanRequirement(order.event.requireSecurityScan),
        doorValidation: resolveDoorValidation(order.tickets.map((ticket) => ticket.scanType)),
      });

      // Formato de moneda
      row.getCell(9).numFmt = '"S/ "#,##0.00';
      
      // Bordes y alineación
      row.eachCell((cell) => {
        cell.border = {
          top: { style: "thin", color: { argb: "FFE0E0E0" } },
          left: { style: "thin", color: { argb: "FFE0E0E0" } },
          bottom: { style: "thin", color: { argb: "FFE0E0E0" } },
          right: { style: "thin", color: { argb: "FFE0E0E0" } },
        };
        cell.alignment = { vertical: "middle" };
      });
    });

    // Generar buffer
    const buffer = await workbook.xlsx.writeBuffer();

    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="reporte-${orders[0]?.event?.slug || "evento"}-${Date.now()}.xlsx"`,
      },
    });
  } catch (error: any) {
    console.error("Error al exportar:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}