// app/api/ticket/[code]/pdf/route.ts
// ============================================================
// DESCARGA DEL TICKET EN PDF (PLAN B PARA COORDINADOR/ADMIN).
//
// Si el envío automático por WhatsApp falló, el staff puede descargar
// un PDF real del ticket y enviarlo manualmente al cliente.
//
// Seguridad: solo SUPERADMIN y COORDINATOR. A diferencia de las rutas
// públicas del ticket, aquí NO se acepta token de enlace: es una ruta
// exclusiva del panel administrativo.
// ============================================================

import fs from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import jsPDF from "jspdf";
import { prisma } from "@/lib/prisma";
import { auth } from "@/auth";
import { generateTicketQrPng } from "@/lib/qr-image";
import { formatPeruDateShort, formatPeruTime } from "@/lib/dates";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export const fetchCache = "force-no-store";

const NO_STORE = {
  "Cache-Control": "private, no-store, no-cache, must-revalidate, max-age=0",
};

const ALLOWED_ROLES = new Set(["SUPERADMIN", "COORDINATOR"]);

// ── Paleta GHL ──────────────────────────────────────────────
const NAVY: [number, number, number] = [11, 25, 56]; // #0B1938
const GOLD: [number, number, number] = [197, 160, 89]; // #C5A059
const BLUE: [number, number, number] = [15, 76, 129]; // #0F4C81
const GRAY: [number, number, number] = [100, 116, 139];
const LIGHT: [number, number, number] = [244, 246, 248];
const BORDER: [number, number, number] = [226, 232, 240];
const WHITE: [number, number, number] = [255, 255, 255];

const PAGE_MARGIN = 18;

async function loadLogoDataUrl(): Promise<string | null> {
  // Rutas literales: Turbopack acota el tracing a public/images.
  try {
    const logo = await fs.readFile(
      path.join(
        process.cwd(),
        "public",
        "images",
        "logo-ghl-transparente.png"
      )
    );
    return `data:image/png;base64,${logo.toString("base64")}`;
  } catch {
    // Se intenta el logotipo original como respaldo.
  }

  try {
    const logo = await fs.readFile(
      path.join(process.cwd(), "public", "images", "logo-ghl.png")
    );
    return `data:image/png;base64,${logo.toString("base64")}`;
  } catch {
    // Sin archivo disponible se usa el logotipo dibujado (sin caja blanca).
  }

  return null;
}

/** Logotipo dibujado con jsPDF (fallback sin dependencia de archivos). */
function drawTextLogo(doc: jsPDF, x: number, centerY: number) {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.setTextColor(...WHITE);
  doc.text("GHL", x, centerY);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...GOLD);
  doc.text("HOTEL LAGO TITICACA", x, centerY + 5);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const session = await auth();
  const role = (session?.user as { role?: string } | undefined)?.role;

  if (!session?.user) {
    return NextResponse.json(
      { error: "Inicia sesión para descargar el ticket." },
      { status: 401, headers: NO_STORE }
    );
  }

  if (!role || !ALLOWED_ROLES.has(role)) {
    return NextResponse.json(
      { error: "No autorizado. Se requiere rol SUPERADMIN o COORDINATOR." },
      { status: 403, headers: NO_STORE }
    );
  }

  const { code } = await params;

  const ticket = await prisma.ticket.findUnique({
    where: { code },
    include: {
      zone: true,
      order: {
        include: {
          event: {
            include: {
              venue: true,
            },
          },
        },
      },
    },
  });

  if (!ticket) {
    return NextResponse.json(
      { error: "Ticket no encontrado." },
      { status: 404, headers: NO_STORE }
    );
  }

  const event = ticket.order.event;
  const eventStart = new Date(event.startsAt);
  const eventDate = formatPeruDateShort(eventStart);
  const eventTime = formatPeruTime(eventStart);
  const venueName = event.venue?.name || "GHL Lago Titicaca";
  const ticketType =
    event.accessModel === "FREE_ENTRY"
      ? "Voucher de Consumo"
      : ticket.zone?.name || "General";
  const holderName = ticket.ownerName || ticket.order.buyerName;

  // QR PNG (con el logo GHL en el centro) -> Base64 para jsPDF.
  const qrPng = await generateTicketQrPng(
    ticket.qrPayload,
    900,
    new URL("/images/logo-ghl.png", request.url).toString()
  );
  const qrDataUrl = `data:image/png;base64,${qrPng.toString("base64")}`;

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  doc.setProperties({
    title: `Ticket ${ticket.code}`,
    subject: `Ticket para ${event.title}`,
    author: "GHL Titicaca",
    creator: "GHL Titicaca",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;
  const centerX = pageWidth / 2;
  const contentRight = pageWidth - PAGE_MARGIN;

  // ── ENCABEZADO NAVY ───────────────────────────────────────
  const headerHeight = 42;
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, headerHeight, "F");
  doc.setFillColor(...GOLD);
  doc.rect(0, headerHeight, pageWidth, 1.4, "F");

  // Logo sobre insignia blanca: el azul del logo resalta sobre el Navy.
  const logoDataUrl = await loadLogoDataUrl();
  if (logoDataUrl) {
    try {
      const props = doc.getImageProperties(logoDataUrl);
      const logoHeight = 26;
      const logoWidth = (props.width / props.height) * logoHeight;
      const padding = 2.5;
      const badgeWidth = logoWidth + padding * 2;
      const badgeHeight = logoHeight + padding * 2;
      const badgeX = PAGE_MARGIN;
      const badgeY = (headerHeight - badgeHeight) / 2;

      // Recuadro blanco redondeado con borde dorado sutil.
      doc.setFillColor(...WHITE);
      doc.setDrawColor(...GOLD);
      doc.setLineWidth(0.4);
      doc.roundedRect(
        badgeX,
        badgeY,
        badgeWidth,
        badgeHeight,
        2.5,
        2.5,
        "FD"
      );

      doc.addImage(
        logoDataUrl,
        "PNG",
        badgeX + padding,
        badgeY + padding,
        logoWidth,
        logoHeight
      );
    } catch {
      drawTextLogo(doc, PAGE_MARGIN, headerHeight / 2);
    }
  } else {
    drawTextLogo(doc, PAGE_MARGIN, headerHeight / 2);
  }

  // Marca a la derecha: TITICACA + TICKET OFICIAL.
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...GOLD);
  doc.text("T I T I C A C A", contentRight, 19, { align: "right" });

  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text("T I C K E T   O F I C I A L", contentRight, 26, {
    align: "right",
  });

  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.5);
  doc.line(contentRight - 34, 29.5, contentRight, 29.5);

  // ── TÍTULO DEL EVENTO ─────────────────────────────────────
  let y = 60;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(25);
  doc.setTextColor(...NAVY);
  const titleLines = doc.splitTextToSize(event.title, contentWidth - 10);
  doc.text(titleLines, centerX, y, { align: "center" });
  y += titleLines.length * 10.5;

  // ── FECHA · HORA · UBICACIÓN ──────────────────────────────
  const infoTop = y + 5;
  const infoHeight = 22;
  doc.setFillColor(...LIGHT);
  doc.roundedRect(
    PAGE_MARGIN,
    infoTop,
    contentWidth,
    infoHeight,
    3,
    3,
    "F"
  );

  const columns = [
    PAGE_MARGIN + contentWidth / 6,
    PAGE_MARGIN + contentWidth / 2,
    PAGE_MARGIN + (contentWidth * 5) / 6,
  ];

  // Separadores verticales.
  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.4);
  doc.line(PAGE_MARGIN + contentWidth / 3, infoTop + 5, PAGE_MARGIN + contentWidth / 3, infoTop + infoHeight - 5);
  doc.line(PAGE_MARGIN + (contentWidth * 2) / 3, infoTop + 5, PAGE_MARGIN + (contentWidth * 2) / 3, infoTop + infoHeight - 5);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...GRAY);
  doc.text("FECHA", columns[0], infoTop + 8, {
    align: "center",
    charSpace: 0.8,
  });
  doc.text("HORA", columns[1], infoTop + 8, {
    align: "center",
    charSpace: 0.8,
  });
  doc.text("UBICACIÓN", columns[2], infoTop + 8, {
    align: "center",
    charSpace: 0.8,
  });

  doc.setFontSize(9.5);
  doc.setTextColor(...NAVY);
  doc.text(eventDate, columns[0], infoTop + 15.5, { align: "center" });
  doc.text(eventTime, columns[1], infoTop + 15.5, { align: "center" });

  const venueLines = doc.splitTextToSize(venueName, contentWidth / 3 - 8);
  if (venueLines.length > 1) {
    doc.setFontSize(8);
    doc.text(venueLines.slice(0, 2), columns[2], infoTop + 13, {
      align: "center",
    });
  } else {
    doc.text(venueLines[0] ?? venueName, columns[2], infoTop + 15.5, {
      align: "center",
    });
  }

  // ── QR CENTRADO (sin marco blanco extra) ──────────────────
  const qrSize = 82;
  const qrTop = infoTop + infoHeight + 11;
  doc.addImage(
    qrDataUrl,
    "PNG",
    (pageWidth - qrSize) / 2,
    qrTop,
    qrSize,
    qrSize
  );

  // ── CÓDIGO DEL TICKET ─────────────────────────────────────
  let codeY = qrTop + qrSize + 11;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(7);
  doc.setTextColor(...GOLD);
  doc.text("CÓDIGO DE TICKET", centerX, codeY, {
    align: "center",
    charSpace: 1.6,
  });

  codeY += 9;
  doc.setFont("courier", "bold");
  doc.setFontSize(24);
  doc.setTextColor(...NAVY);
  const codeWidth = doc.getTextWidth(ticket.code);
  if (codeWidth > contentWidth - 10) {
    doc.setFontSize(Math.max(15, 24 * ((contentWidth - 10) / codeWidth)));
  }
  doc.text(ticket.code, centerX, codeY, { align: "center" });

  // ── TITULAR Y TIPO DE ENTRADA ─────────────────────────────
  const footerTop = codeY + 8;
  const footerHeight = 26;

  doc.setFillColor(...LIGHT);
  doc.setDrawColor(...BORDER);
  doc.roundedRect(
    PAGE_MARGIN,
    footerTop,
    contentWidth,
    footerHeight,
    3,
    3,
    "FD"
  );

  const footerDividerX = PAGE_MARGIN + contentWidth * 0.55;
  doc.setDrawColor(...BORDER);
  doc.line(
    footerDividerX,
    footerTop + 5,
    footerDividerX,
    footerTop + footerHeight - 5
  );

  // Titular (izquierda).
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...GRAY);
  doc.text("TITULAR", PAGE_MARGIN + 6, footerTop + 8, { charSpace: 0.8 });

  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  let holderLines = doc.splitTextToSize(holderName, contentWidth * 0.55 - 12);
  if (holderLines.length > 1) {
    doc.setFontSize(10);
    holderLines = doc.splitTextToSize(holderName, contentWidth * 0.55 - 12);
  }
  doc.text(holderLines.slice(0, 2), PAGE_MARGIN + 6, footerTop + 16.5);

  // Tipo de entrada (derecha).
  const rightX = footerDividerX + 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(6.5);
  doc.setTextColor(...GRAY);
  doc.text("TIPO DE ENTRADA", rightX, footerTop + 8, { charSpace: 0.8 });

  doc.setFontSize(11);
  doc.setTextColor(...BLUE);
  const typeLines = doc.splitTextToSize(
    ticketType,
    contentRight - rightX - 4
  );
  doc.text(typeLines.slice(0, 2), rightX, footerTop + 16.5);

  // ── PIE DE PÁGINA ─────────────────────────────────────────
  const generatedDate = formatPeruDateShort(new Date());
  const footerLineY = pageHeight - 20;

  doc.setDrawColor(...BORDER);
  doc.setLineWidth(0.3);
  doc.line(PAGE_MARGIN, footerLineY, contentRight, footerLineY);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...GRAY);
  doc.text(
    `Orden ${ticket.order.code} · Generado el ${generatedDate}`,
    PAGE_MARGIN,
    footerLineY + 6
  );
  doc.text(
    "Presenta este código QR en la puerta del evento",
    contentRight,
    footerLineY + 6,
    { align: "right" }
  );

  const pdfBytes = new Uint8Array(doc.output("arraybuffer"));

  return new NextResponse(pdfBytes, {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Length": String(pdfBytes.length),
      "Content-Disposition": `attachment; filename="Ticket-${ticket.code}.pdf"`,
      ...NO_STORE,
    },
  });
}
