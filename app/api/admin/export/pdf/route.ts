// app/api/admin/export/pdf/route.ts
// ============================================================
// INFORME EJECUTIVO DE GERENCIA EN PDF POR EVENTO
// Paleta GHL: Azul (#0F4C81), Dorado (#C5A059), Gris (#F4F6F8), Azul Oscuro (#0A1F2E)
// Librería: jsPDF + jspdf-autotable (Sin emojis)
// ============================================================

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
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
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";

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
    const lastCapacityLabel =
      formatCapacityIncrease(lastCapacityIncrease) || "Sin ampliaciones";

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

    // Tickets agrupados por orden para reportar quién validó en puerta.
    const ticketsByOrder = tickets.reduce((acc, ticket) => {
      if (!acc[ticket.orderId]) acc[ticket.orderId] = [];
      acc[ticket.orderId].push(ticket);
      return acc;
    }, {} as Record<string, typeof tickets>);

    // 3. Cálculos de Negocio
    // Recaudación = dinero REALMENTE cobrado (amountPaid), no el total teórico.
    const paidOrders = orders.filter((o) => o.status === "PAID");
    const excludedStatuses = ["CANCELLED", "REFUNDED", "FAILED", "EXPIRED"];
    const activeOrders = orders.filter((o) => !excludedStatuses.includes(o.status));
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

    const baseImponible = totalRecaudado / 1.18;
    const igv18 = totalRecaudado - baseImponible;

    const ticketsVendidos = tickets.length;
    const asistentesEscaneados = tickets.filter((t) => t.status === "USED").length;
    const tasaAsistencia =
      ticketsVendidos > 0 ? ((asistentesEscaneados / ticketsVendidos) * 100).toFixed(1) : "0.0";

    // 4. Inicializar jsPDF
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();

    // 5. Encabezado Institucional GHL
    const bannerHeight = 35;

    // Banner superior Azul GHL (#0F4C81)
    doc.setFillColor(15, 76, 129);
    doc.rect(0, 0, pageWidth, bannerHeight, "F");

    // Franja Dorada GHL (#C5A059)
    doc.setFillColor(197, 160, 89);
    doc.rect(0, bannerHeight, pageWidth, 2, "F");

    // ── LOGO INSTITUCIONAL DIBUJADO CON CÓDIGO (NATIVO JSPDF) ──────
    // 1. Recuadro blanco redondeado para "GHL"
    const boxX = 14;
    const boxY = 9.5;
    const boxW = 26;
    const boxH = 16;
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(boxX, boxY, boxW, boxH, 2, 2, "F");

    // 2. Texto "GHL" en Helvetica Bold 24pt, color Azul GHL (#0F4C81)
    doc.setFont("helvetica", "bold");
    doc.setFontSize(24);
    doc.setTextColor(15, 76, 129);
    doc.text("GHL", boxX + boxW / 2, 21.5, { align: "center" });

    // 3. Textos al lado del bloque "GHL" (x = 44mm)
    const textStartX = boxX + boxW + 4;

    // "TITICACA" en Dorado (#C5A059), tamaño 10pt, con espaciado entre letras
    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(197, 160, 89);
    doc.text("T I T I C A C A", textStartX, 15);

    // "HOTEL LAGO TITICACA" en letras pequeñas y blancas
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    doc.text("HOTEL LAGO TITICACA", textStartX, 20.5);

    // Subtítulo de control y auditoría
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(244, 246, 248);
    doc.text("INFORME EJECUTIVO DE GERENCIA", textStartX, 25);

    // Recuadro de Metadatos Oficiales a la derecha (Evita cualquier superposición)
    const badgeW = 54;
    const badgeH = 21;
    const badgeX = pageWidth - 14 - badgeW;
    const badgeY = 7;

    doc.setFillColor(10, 31, 46); // Azul Oscuro GHL
    doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 1.5, 1.5, "F");

    const badgeCenterX = badgeX + badgeW / 2;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(197, 160, 89);
    doc.text("DOCUMENTO OFICIAL", badgeCenterX, 12.5, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.8);
    doc.setTextColor(255, 255, 255);
    doc.text(`Emision: ${formatPeruTs(new Date())}`, badgeCenterX, 18, { align: "center" });

    doc.setFontSize(6.5);
    doc.setTextColor(244, 246, 248);
    doc.text("GERENCIA & CONTABILIDAD", badgeCenterX, 23, { align: "center" });

    // 6. Ficha Resumen del Evento
    let currentY = 44;

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12.5);
    doc.setTextColor(10, 31, 46); // Azul Oscuro GHL
    const titleLines = doc.splitTextToSize(event.title.toUpperCase(), pageWidth - 28);
    doc.text(titleLines, 14, currentY);

    currentY += (titleLines.length * 5) + 1.5;
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(70, 80, 95);

    const modeloTexto = isFreeEntry
      ? "Kermes / Feria Gastronomica (Entrada Libre con Vouchers de Consumo)"
      : "Concierto / Almuerzo Show (Entradas por Zonas y Asientos)";
    doc.text(`Modelo Operativo: ${modeloTexto}`, 14, currentY);

    currentY += 4.5;
    doc.text(
      `Escaneo de Seguridad en Puerta: ${
        event.requireSecurityScan
          ? "Requerido (Seguridad valida; Mozo controla consumos)"
          : "No requerido (el Mozo es el único filtro)"
      }`,
      14,
      currentY
    );

    currentY += 4.5;
    doc.text(
      `Fecha de Inicio: ${formatPeruTs(event.startsAt)}   |   Aforo Autorizado: ${event.maxCapacity.toLocaleString(
        "es-PE"
      )} personas`,
      14,
      currentY
    );

    currentY += 4.5;
    doc.text(`Última Ampliación de Aforo: ${lastCapacityLabel}`, 14, currentY);

    currentY += 6;

    // 7. TABLA 1: RESUMEN FINANCIERO Y OPERATIVO (KPIs)
    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14 },
      head: [
        [
          "INDICADOR FINANCIERO",
          "VALOR (S/)",
          "INDICADOR OPERATIVO",
          "REGISTRO",
        ],
      ],
      body: [
        [
          "Monto Total Cobrado (Real)",
          `S/ ${totalRecaudado.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          "Tickets / Vouchers Vendidos",
          `${ticketsVendidos.toLocaleString("es-PE")}`,
        ],
        [
          "Saldo Pendiente por Cobrar en Puerta",
          `S/ ${saldoPendienteTotal.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          "Clientes con Saldo Pendiente (Deudores)",
          `${deudoresCount.toLocaleString("es-PE")}`,
        ],
        [
          "Base Imponible (Sin IGV)",
          `S/ ${baseImponible.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          "Asistentes Registrados (Escaneados)",
          `${asistentesEscaneados.toLocaleString("es-PE")}`,
        ],
        [
          "IGV Estimado (18% SUNAT)",
          `S/ ${igv18.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          "Tasa de Asistencia Efectiva",
          `${tasaAsistencia}%`,
        ],
        [
          "Ordenes de Compra Pagadas",
          `${paidOrders.length.toLocaleString("es-PE")}`,
          "Aforo Total Permitido",
          `${event.maxCapacity.toLocaleString("es-PE")} personas`,
        ],
        [
          "Ampliaciones de Aforo Registradas",
          lastCapacityIncrease ? "Sí" : "No",
          "Última Ampliación de Aforo",
          lastCapacityLabel,
        ],
      ],
      theme: "grid",
      headStyles: {
        fillColor: [15, 76, 129], // Azul GHL
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 8.5,
        halign: "center",
      },
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 2.2,
      },
      columnStyles: {
        0: { fontStyle: "bold", textColor: [10, 31, 46], cellWidth: 50 },
        1: { textColor: [15, 76, 129], fontStyle: "bold", halign: "right", cellWidth: 41 },
        2: { fontStyle: "bold", textColor: [10, 31, 46], cellWidth: 50 },
        3: { textColor: [10, 31, 46], halign: "center", cellWidth: 41 },
      },
      alternateRowStyles: {
        fillColor: [244, 246, 248], // Gris GHL
      },
    });

    // @ts-ignore
    currentY = (doc as any).lastAutoTable.finalY + 7;

    // 8. TABLA 2: DESGLOSE (POR ZONA O POR PRODUCTOS)
    if (isFreeEntry) {
      // TABLA PARA KERMÉS: PRODUCTOS DEL CATÁLOGO
      const bodyProductos: any[] = [];
      let totalUnidadesVendidas = 0;
      let totalVentaProductos = 0;

      event.products.forEach((prod) => {
        const nombre = prod.catalogItem?.name || "Producto";
        const cat = getCategoryLabel(prod.catalogItem?.category);
        const precio = Number(prod.customPrice);

        let cant = 0;
        issuedOrders.forEach((o) => {
          o.items.forEach((it) => {
            if (it.productId === prod.id) cant += it.quantity;
          });
        });

        const subtotal = cant * precio;
        totalUnidadesVendidas += cant;
        totalVentaProductos += subtotal;

        bodyProductos.push([
          nombre,
          cat,
          `S/ ${precio.toFixed(2)}`,
          cant.toLocaleString("es-PE"),
          `S/ ${subtotal.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        ]);
      });

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(15, 76, 129);
      doc.text("DESGLOSE DE PRODUCTOS Y CONSUMOS (MODELO KERMES)", 14, currentY);
      currentY += 2.5;

      autoTable(doc, {
        startY: currentY,
        margin: { left: 14, right: 14 },
        head: [
          [
            "PRODUCTO / CONSUMO",
            "CATEGORIA",
            "PRECIO UNITARIO",
            "CANTIDAD VENDIDA",
            "TOTAL RECAUDADO",
          ],
        ],
        body: bodyProductos.length > 0 ? bodyProductos : [["Sin consumos registrados", "-", "-", "-", "-"]],
        foot: [
          [
            "TOTAL GENERAL",
            "",
            "",
            totalUnidadesVendidas.toLocaleString("es-PE"),
            `S/ ${totalVentaProductos.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          ],
        ],
        theme: "grid",
        headStyles: {
          fillColor: [10, 31, 46], // Azul Oscuro GHL
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 8,
          halign: "center",
        },
        footStyles: {
          fillColor: [10, 31, 46],
          textColor: [197, 160, 89], // Dorado GHL
          fontStyle: "bold",
          fontSize: 8.5,
        },
        styles: {
          font: "helvetica",
          fontSize: 7.5,
          cellPadding: 2,
        },
        columnStyles: {
          0: { cellWidth: 60, fontStyle: "bold" },
          1: { cellWidth: 32, halign: "center" },
          2: { cellWidth: 30, halign: "right" },
          3: { cellWidth: 30, halign: "center" },
          4: { cellWidth: 30, halign: "right", fontStyle: "bold" },
        },
        alternateRowStyles: {
          fillColor: [244, 246, 248],
        },
      });
    } else {
      // TABLA PARA CONCIERTO: ZONAS Y AFORO
      const bodyZonas: any[] = [];
      let totalCapacidadZonas = 0;
      let totalVendidosZonas = 0;
      let totalRecaudacionZonas = 0;

      event.zones.forEach((z) => {
        const precio = Number(z.price);
        const subtotal = z.soldCount * precio;
        const ocupacion = z.capacity > 0 ? ((z.soldCount / z.capacity) * 100).toFixed(1) : "0.0";

        totalCapacidadZonas += z.capacity;
        totalVendidosZonas += z.soldCount;
        totalRecaudacionZonas += subtotal;

        bodyZonas.push([
          z.name,
          `S/ ${precio.toFixed(2)}`,
          z.capacity.toLocaleString("es-PE"),
          z.soldCount.toLocaleString("es-PE"),
          `S/ ${subtotal.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          `${ocupacion}%`,
        ]);
      });

      const ocupacionTotal =
        totalCapacidadZonas > 0
          ? ((totalVendidosZonas / totalCapacidadZonas) * 100).toFixed(1)
          : "0.0";

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(15, 76, 129);
      doc.text("DESGLOSE POR ZONA Y CONTROL DE AFORO", 14, currentY);
      currentY += 2.5;

      autoTable(doc, {
        startY: currentY,
        margin: { left: 14, right: 14 },
        head: [
          [
            "ZONA",
            "PRECIO UNITARIO",
            "CAPACIDAD",
            "TICKETS VENDIDOS",
            "TOTAL RECAUDADO",
            "OCUPACION",
          ],
        ],
        body: bodyZonas.length > 0 ? bodyZonas : [["Sin zonas configuradas", "-", "-", "-", "-", "-"]],
        foot: [
          [
            "TOTAL GENERAL",
            "",
            totalCapacidadZonas.toLocaleString("es-PE"),
            totalVendidosZonas.toLocaleString("es-PE"),
            `S/ ${totalRecaudacionZonas.toLocaleString("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            `${ocupacionTotal}%`,
          ],
        ],
        theme: "grid",
        headStyles: {
          fillColor: [10, 31, 46], // Azul Oscuro GHL
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 8,
          halign: "center",
        },
        footStyles: {
          fillColor: [10, 31, 46],
          textColor: [197, 160, 89], // Dorado GHL
          fontStyle: "bold",
          fontSize: 8.5,
        },
        styles: {
          font: "helvetica",
          fontSize: 7.5,
          cellPadding: 2,
        },
        columnStyles: {
          0: { cellWidth: 46, fontStyle: "bold" },
          1: { cellWidth: 26, halign: "right" },
          2: { cellWidth: 26, halign: "center" },
          3: { cellWidth: 28, halign: "center" },
          4: { cellWidth: 32, halign: "right", fontStyle: "bold" },
          5: { cellWidth: 24, halign: "center" },
        },
        alternateRowStyles: {
          fillColor: [244, 246, 248],
        },
      });
    }

    // @ts-ignore
    currentY = (doc as any).lastAutoTable.finalY + 7;

    // 9. TABLA 3: MUESTRA DE ÓRDENES PARA AUDITORÍA CONTABLE
    // Incluye órdenes con saldo pendiente para identificar "deudores".
    const sampleOrders = activeOrders.slice(0, 10);
    if (sampleOrders.length > 0) {
      // Si queda poco espacio para la tabla, saltar página
      if (currentY > pageHeight - 65) {
        doc.addPage();
        currentY = 20;
      }

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(15, 76, 129);
      doc.text("ULTIMAS ORDENES REGISTRADAS (AUDITORIA CONTABLE)", 14, currentY);
      currentY += 2.5;

      const bodyOrdenes = sampleOrders.map((o) => {
        const payment = paymentSummaries.get(o.id) ?? getPaymentSummary(o);
        return [
          o.code,
          o.buyerName,
          payment.paymentLabel,
          `S/ ${payment.total.toFixed(2)}`,
          `S/ ${payment.amountPaid.toFixed(2)}`,
          `S/ ${payment.pendingBalance.toFixed(2)}`,
          payment.pendingBalance > 0.009 ? "DEUDOR" : "PAGADO",
          formatSecurityScanRequirement(event.requireSecurityScan),
          resolveDoorValidation(
            (ticketsByOrder[o.id] ?? []).map((ticket) => ticket.scanType)
          ),
          formatPeruTs(o.paidAt ?? o.createdAt),
        ];
      });

      autoTable(doc, {
        startY: currentY,
        margin: { left: 14, right: 14 },
        head: [
          [
            "CODIGO",
            "COMPRADOR",
            "TIPO PAGO",
            "TOTAL",
            "PAGADO",
            "SALDO",
            "ESTADO",
            "REQ. ESCANEO",
            "VALIDADO PUERTA",
            "FECHA",
          ],
        ],
        body: bodyOrdenes,
        theme: "grid",
        headStyles: {
          fillColor: [15, 76, 129],
          textColor: [255, 255, 255],
          fontStyle: "bold",
          fontSize: 6.2,
          halign: "center",
        },
        styles: {
          font: "helvetica",
          fontSize: 6,
          cellPadding: 1.4,
        },
        columnStyles: {
          0: { cellWidth: 22, fontStyle: "bold" },
          1: { cellWidth: 28 },
          2: { cellWidth: 20 },
          3: { cellWidth: 14, halign: "right" },
          4: { cellWidth: 14, halign: "right", fontStyle: "bold" },
          5: { cellWidth: 14, halign: "right" },
          6: { cellWidth: 14, halign: "center", fontStyle: "bold" },
          7: { cellWidth: 13, halign: "center" },
          8: { cellWidth: 19, halign: "center" },
          9: { cellWidth: 23, halign: "center" },
        },
        alternateRowStyles: {
          fillColor: [244, 246, 248],
        },
      });

      // @ts-ignore
      currentY = (doc as any).lastAutoTable.finalY + 12;
    } else {
      currentY += 8;
    }

    // 10. REGISTRO DE AMPLIACIONES DE AFORO (EventCapacityLog)
    if (currentY > pageHeight - 60) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(15, 76, 129);
    doc.text("REGISTRO DE AMPLIACIONES DE AFORO", 14, currentY);
    currentY += 2.5;

    const capacityBody = capacityLogs.map((log) => [
      event.title,
      `+${log.addedCapacity}`,
      log.createdAtLima ?? formatPeruTs(log.createdAt),
      (log.adminId ? capacityAdminNameById.get(log.adminId) : "") || "Sistema",
    ]);

    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14 },
      head: [
        ["Evento", "Entradas Añadidas", "Fecha y Hora Exacta (Lima)", "Admin"],
      ],
      body:
        capacityBody.length > 0
          ? capacityBody
          : [["Sin ampliaciones registradas", "-", "-", "-"]],
      theme: "grid",
      headStyles: {
        fillColor: [10, 31, 46],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7.5,
        halign: "center",
      },
      styles: {
        font: "helvetica",
        fontSize: 7,
        cellPadding: 1.8,
      },
      columnStyles: {
        0: { cellWidth: 62, fontStyle: "bold" },
        1: { cellWidth: 30, halign: "center", fontStyle: "bold" },
        2: { cellWidth: 52, halign: "center" },
        3: { cellWidth: 36, halign: "center" },
      },
      alternateRowStyles: {
        fillColor: [244, 246, 248],
      },
    });

    // @ts-ignore
    currentY = (doc as any).lastAutoTable.finalY + 8;

    // 11. REGISTRO DE ESCÁNER (ScanLog)
    if (currentY > pageHeight - 60) {
      doc.addPage();
      currentY = 20;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(10);
    doc.setTextColor(15, 76, 129);
    doc.text("REGISTRO DE ESCANER DEL PERSONAL", 14, currentY);
    currentY += 2.5;

    const scanBody = scanLogs.map((log) => [
      log.ticket?.code ?? "—",
      log.ticket?.zone?.name ?? "—",
      log.scannedBy?.name || log.scannedBy?.email || "Personal",
      log.createdAtLima ?? formatPeruTs(log.createdAt),
      log.result,
    ]);

    autoTable(doc, {
      startY: currentY,
      margin: { left: 14, right: 14 },
      head: [
        [
          "Ticket",
          "Zona",
          "Escaneado por",
          "Fecha y Hora Exacta (Lima)",
          "Resultado",
        ],
      ],
      body:
        scanBody.length > 0
          ? scanBody
          : [["Sin escaneos registrados", "-", "-", "-", "-"]],
      theme: "grid",
      headStyles: {
        fillColor: [10, 31, 46],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        fontSize: 7,
        halign: "center",
      },
      styles: {
        font: "helvetica",
        fontSize: 6.5,
        cellPadding: 1.5,
      },
      columnStyles: {
        0: { cellWidth: 34, fontStyle: "bold" },
        1: { cellWidth: 30 },
        2: { cellWidth: 38, fontStyle: "bold" },
        3: { cellWidth: 44, halign: "center" },
        4: { cellWidth: 34, halign: "center", fontStyle: "bold" },
      },
      alternateRowStyles: {
        fillColor: [244, 246, 248],
      },
    });

    // @ts-ignore
    currentY = (doc as any).lastAutoTable.finalY + 10;

    // 12. BLOQUE DE FIRMAS DE VALIDACIÓN
    if (currentY > pageHeight - 35) {
      doc.addPage();
      currentY = 25;
    }

    const col1X = 35;
    const col2X = pageWidth - 65;

    doc.setDrawColor(180, 190, 200);
    doc.setLineWidth(0.4);
    doc.line(col1X - 20, currentY, col1X + 25, currentY);
    doc.line(col2X - 25, currentY, col2X + 20, currentY);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(10, 31, 46);
    doc.text("Gerencia de Administracion y Finanzas", col1X + 2.5, currentY + 4, { align: "center" });
    doc.text("Coordinador General de Eventos", col2X - 2.5, currentY + 4, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(120, 130, 140);
    doc.text("Hotel GHL Lago Titicaca", col1X + 2.5, currentY + 7.5, { align: "center" });
    doc.text("Hotel GHL Lago Titicaca", col2X - 2.5, currentY + 7.5, { align: "center" });

    // 11. PIE DE PÁGINA INSTITUCIONAL EN TODAS LAS PÁGINAS
    const totalPages = doc.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);

      // Franja inferior dorada
      doc.setFillColor(197, 160, 89);
      doc.rect(14, pageHeight - 12, pageWidth - 28, 0.4, "F");

      doc.setFont("helvetica", "normal");
      doc.setFontSize(6.5);
      doc.setTextColor(100, 110, 120);
      doc.text(
        "Documento confidencial oficial de liquidacion contable — Sistema de Ticketing GHL Lago Titicaca",
        14,
        pageHeight - 8
      );
      doc.text(`Pagina ${i} de ${totalPages}`, pageWidth - 14, pageHeight - 8, {
        align: "right",
      });
    }

    // 12. Generación del Buffer de salida
    const pdfBuffer = Buffer.from(doc.output("arraybuffer"));
    const cleanSlug = event.slug || "evento";

    return new NextResponse(pdfBuffer, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="Informe-Gerencial-GHL-${cleanSlug}-${Date.now()}.pdf"`,
      },
    });
  } catch (error: any) {
    console.error("[export/pdf] Error generando PDF:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
