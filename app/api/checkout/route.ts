// app/api/checkout/route.ts
// ============================================================
// CHECKOUT — V2 MULTI-MODELO
// + Preventa automática por zona
// + Soporte para eventos FREE_ENTRY (Kermés) y RESERVATION
// + Generación de Voucher de Consumo único para FREE_ENTRY
// + Asignación de attendeeNames en ownerName por entrada
// + Sincronización en tiempo real con Google Sheets (5 pestañas)
//   en estado PENDIENTE, justo después de crear la orden.
//
// FLUJO SEGURO: El correo con QRs NO se envía aquí.
// El cliente paga por Yape/Plin y envía el voucher por WhatsApp.
// El Coordinador/Admin valida el pago en el panel y entonces
// confirma en /coordinador/ordenes/[code] o /admin/ordenes/[code],
// que es donde se envía el correo (via confirm.ts).
// ============================================================

import { NextResponse } from "next/server";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import nodemailer from "nodemailer";
import { SignJWT, jwtVerify } from "jose";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { signQrToken } from "@/lib/qr";
import { syncOrderFull } from "@/lib/google-sheets";
import { runAfterResponse } from "@/lib/after-response";
import { createOrGetConsumerAccount } from "@/lib/consumer-account";
import { buildOrderUrl } from "@/lib/access-tokens";
import {
  formatOrderCode,
  formatTicketCode,
  formatVoucherCode,
  getEventYear,
  resolveEventPrefix,
} from "@/lib/codes";
import { buildWhatsAppMessage } from "@/lib/whatsapp";
import { isValidPassword, PASSWORD_ERROR_MESSAGE, sanitizeText, EMAIL_REGEX, PHONE_REGEX, DOCUMENT_REGEX } from "@/lib/utils";

// ============================================================
// OTP PARA CREACIÓN DE CUENTA EN EL CHECKOUT
// El código se firma en un JWT (10 min) para no crear el usuario
// antes de verificarlo. En desarrollo se devuelve `devCode`.
// ============================================================
const OTP_TTL_SECONDS = 10 * 60;

function otpSecret(): Uint8Array {
  const raw =
    process.env.AUTH_SECRET ?? process.env.NEXTAUTH_SECRET ?? "ghl-dev-otp-secret";
  return new TextEncoder().encode(raw);
}

function hashOtpCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

function calculateAge(birthDate: string): number | null {
  const date = new Date(birthDate);
  if (!birthDate || Number.isNaN(date.getTime())) return null;

  const now = new Date();
  let age = now.getUTCFullYear() - date.getUTCFullYear();
  const monthDiff = now.getUTCMonth() - date.getUTCMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < date.getUTCDate())) {
    age -= 1;
  }
  return age;
}

async function sendOtpEmail(email: string, name: string, code: string): Promise<void> {
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.trim();

  if (process.env.E2E_TEST === "1" || !gmailUser || !gmailPass) {
    console.warn(`[checkout][OTP] Correo no configurado; código para ${email}: ${code}`);
    return;
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: gmailUser, pass: gmailPass },
    socketTimeout: 8000,
    connectionTimeout: 5000,
  });

  await transporter.sendMail({
    from: `"GHL Lago Titicaca" <${gmailUser}>`,
    to: email,
    subject: "Tu código de verificación — GHL Lago Titicaca",
    html: `
      <div style="font-family:Arial,sans-serif;background:#F4F6F8;padding:32px 0;">
        <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border-radius:12px;overflow:hidden;">
          <div style="background:#0F4C81;padding:24px 28px;">
            <p style="margin:0;font-size:11px;font-weight:700;letter-spacing:3px;color:#C5A059;text-transform:uppercase;">GHL Lago Titicaca</p>
            <h1 style="margin:8px 0 0;font-size:20px;color:#FFFFFF;">Verifica tu correo</h1>
          </div>
          <div style="padding:28px;">
            <p style="margin:0 0 12px;font-size:15px;color:#0A1F2E;font-weight:700;">Hola, ${name}.</p>
            <p style="margin:0 0 20px;font-size:14px;color:#374151;line-height:1.6;">
              Usa este código para crear tu cuenta y gestionar tus tickets. Vence en 10 minutos.
            </p>
            <p style="margin:0;text-align:center;font-size:32px;letter-spacing:12px;font-weight:900;color:#0F4C81;font-family:monospace;">${code}</p>
          </div>
        </div>
      </div>
    `,
  });
}

async function handleSendOtp(body: any) {
  const registration = body?.registration ?? {};
  const name = sanitizeText(registration.name, 80);
  const email = String(registration.email ?? "").trim().toLowerCase();
  const password = String(registration.password ?? "");
  const birthDate = String(registration.birthDate ?? "");

  if (name.length < 2 || !EMAIL_REGEX.test(email) || !password) {
    return NextResponse.json(
      { error: "Completa tus datos para crear la cuenta." },
      { status: 400 }
    );
  }

  if (!isValidPassword(password)) {
    return NextResponse.json(
      { error: PASSWORD_ERROR_MESSAGE },
      { status: 400 }
    );
  }

  const age = calculateAge(birthDate);
  if (age === null) {
    return NextResponse.json(
      { error: "Ingresa una fecha de nacimiento válida." },
      { status: 400 }
    );
  }

  if (age < 18) {
    return NextResponse.json(
      { error: "Debes ser mayor de edad para crear una cuenta." },
      { status: 400 }
    );
  }

  const existing = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true, passwordHash: true },
  });

  if (existing?.passwordHash) {
    return NextResponse.json(
      { error: "Ya existe una cuenta con este correo. Inicia sesión." },
      { status: 409 }
    );
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const otpToken = await new SignJWT({ email, codeHash: hashOtpCode(code) })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${OTP_TTL_SECONDS}s`)
    .sign(otpSecret());

  try {
    await sendOtpEmail(email, name, code);
  } catch (mailError: any) {
    console.error(`[checkout][OTP] Error enviando correo a ${email}:`, mailError?.message);
  }

  // El código solo se registra en logs fuera de producción.
  if (process.env.NODE_ENV !== "production") {
    console.log(`[checkout][OTP] Código ${code} para ${email}`);
  }

  return NextResponse.json({
    success: true,
    otpToken,
    // Solo en desarrollo para poder probar sin correo real.
    devCode: process.env.NODE_ENV !== "production" ? code : undefined,
  });
}

async function registerConsumer(params: {
  buyer: any;
  registration?: any;
  otp?: any;
}): Promise<string> {
  const { buyer, registration, otp } = params;
  const email = String(buyer?.email ?? "").trim().toLowerCase();
  const password = String(registration?.password ?? "");
  const birthDate = String(registration?.birthDate ?? "");

  if (!email) throw new Error("Falta el correo del comprador.");
  if (!isValidPassword(password)) {
    throw new Error(PASSWORD_ERROR_MESSAGE);
  }

  const age = calculateAge(birthDate);
  if (age === null) throw new Error("La fecha de nacimiento no es válida.");
  if (age < 18) throw new Error("Debes ser mayor de edad para crear una cuenta.");

  const token = String(otp?.token ?? "");
  const code = String(otp?.code ?? "").trim();
  if (!token || !/^\d{6}$/.test(code)) {
    throw new Error("Código de verificación inválido.");
  }

  let payloadEmail = "";
  let payloadHash = "";
  try {
    const { payload } = await jwtVerify(token, otpSecret());
    payloadEmail = String(payload.email ?? "").toLowerCase();
    payloadHash = String(payload.codeHash ?? "");
  } catch {
    throw new Error("El código expiró. Solicita uno nuevo.");
  }

  if (payloadEmail !== email) {
    throw new Error("El código no corresponde a este correo.");
  }

  if (payloadHash !== hashOtpCode(code)) {
    throw new Error("Código incorrecto.");
  }

  const consumerRole = await prisma.role.findUnique({ where: { name: "CONSUMER" } });
  if (!consumerRole) throw new Error("El rol CONSUMER no existe en la base de datos.");

  const passwordHash = await bcrypt.hash(password, 10);
  const birthYear = new Date(birthDate).getUTCFullYear();

  const existing = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
  });

  const user = existing
    ? await prisma.user.update({
        where: { id: existing.id },
        data: {
          passwordHash,
          birthYear,
          name: existing.name || buyer.name || null,
          phone: existing.phone || buyer.phone || null,
          documentId: existing.documentId || buyer.document || null,
          emailVerified: new Date(),
          isActive: true,
        },
      })
    : await prisma.user.create({
        data: {
          email,
          name: buyer.name,
          phone: buyer.phone ?? null,
          documentId: buyer.document ?? null,
          birthYear,
          passwordHash,
          emailVerified: new Date(),
          isActive: true,
          roleId: consumerRole.id,
        },
      });

  console.log(`[checkout] Cuenta CONSUMER verificada por OTP: ${user.id} (${email})`);
  return user.id;
}

async function withCodeRetry<T>(fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const prismaCode = (error as { code?: string } | null)?.code;
      if (prismaCode !== "P2002" || attempt === 3) throw error;
      console.warn(
        `[checkout] Colisión de código correlativo (intento ${attempt}/3). Reintentando...`
      );
    }
  }

  throw lastError;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();

    // Paso 1 del registro: enviar el código OTP al correo.
    if (body?.action === "send-otp") {
      return await handleSendOtp(body);
    }

    const {
      eventId,
      items,
      idempotencyKey: rawIdempotencyKey,
      attendeeNames: rootAttendeeNames,
      mode,
      registration,
      otp,
      paymentPlan: rawPaymentPlan,
      paymentType: rawPaymentType,
      customAmount: rawCustomAmount,
      collaboratorCode: rawCollaboratorCode,
      discountCode: rawDiscountCode,
    } = body;

    // Tipo de pago: FULL (100%) | HALF (adelanto 50%, saldo en puerta) |
    // CUSTOM (monto libre, mínimo 20%). Se acepta paymentPlan como alias
    // legado para no romper clientes antiguos.
    let paymentType: "FULL" | "HALF" | "CUSTOM" | "EVENT" =
      rawPaymentType === "EVENT"
        ? "EVENT"
        : rawPaymentType === "CUSTOM" || rawPaymentPlan === "CUSTOM"
        ? "CUSTOM"
        : rawPaymentType === "HALF" || rawPaymentPlan === "HALF"
        ? "HALF"
        : "FULL";
    // Monto solicitado por el cliente para el pago personalizado.
    const requestedCustomAmount = Number(rawCustomAmount);

    // SEGURIDAD: normaliza y limpia los datos del comprador antes de
    // guardarlos o insertarlos en correos / Google Sheets.
    const rawBuyer = body?.buyer ?? {};
    const buyer = {
      ...rawBuyer,
      name: sanitizeText(rawBuyer?.name, 80),
      email: String(rawBuyer?.email ?? "").trim().toLowerCase(),
      phone: sanitizeText(rawBuyer?.phone, 20),
      document: sanitizeText(rawBuyer?.document ?? "", 20),
    };
    const idempotencyKey =
      typeof rawIdempotencyKey === "string" &&
      rawIdempotencyKey.length >= 8 &&
      rawIdempotencyKey.length <= 100
        ? rawIdempotencyKey
        : undefined;

    // guest = invitado, existing = sesión activa, register = cuenta nueva
    // verificada por OTP. "account" es el modo legado (compatibilidad).
    const checkoutMode: "guest" | "existing" | "register" | "account" =
      mode === "guest" || mode === "existing" || mode === "register"
        ? mode
        : body?.createAccount === false
        ? "guest"
        : "account";

    if (
      buyer.name.length < 2 ||
      !buyer.email ||
      !buyer.phone ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return NextResponse.json({ error: "Faltan datos del comprador o ítems." }, { status: 400 });
    }

    if (!EMAIL_REGEX.test(buyer.email)) {
      return NextResponse.json(
        { error: "El correo del comprador no es válido." },
        { status: 400 }
      );
    }

    if (!PHONE_REGEX.test(buyer.phone)) {
      return NextResponse.json(
        { error: "El teléfono del comprador no es válido." },
        { status: 400 }
      );
    }

    if (buyer.document && !DOCUMENT_REGEX.test(buyer.document)) {
      return NextResponse.json(
        { error: "El documento del comprador no es válido." },
        { status: 400 }
      );
    }

    // Idempotencia: si el usuario hace doble clic, devolvemos la orden existente.
    // SEGURIDAD: solo si la clave pertenece al mismo correo comprador; de lo
    // contrario no se filtra el código de una orden ajena.
    if (idempotencyKey) {
      const existingOrder = await prisma.order.findUnique({ where: { idempotencyKey } });
      if (existingOrder) {
        const sameBuyer =
          existingOrder.buyerEmail?.toLowerCase() === buyer.email.toLowerCase();
        if (!sameBuyer) {
          return NextResponse.json(
            { error: "Clave de idempotencia inválida." },
            { status: 409 }
          );
        }
        return NextResponse.json({ success: true, orderCode: existingOrder.code });
      }
    }

    const event = await prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) return NextResponse.json({ error: "Evento no encontrado." }, { status: 404 });

    // CÓDIGO DE COLABORADOR: el servidor valida siempre el código contra el
    // evento y recalcula los precios. El cliente nunca define el precio final.
    const submittedCollaboratorCode =
      typeof rawCollaboratorCode === "string" ? rawCollaboratorCode.trim() : "";
    const collaboratorCodesEnabled = event.hasCollaboratorCode === true;
    const eventCollaboratorCode = event.collaboratorCode?.trim() ?? "";
    const collaboratorCodeValid =
      collaboratorCodesEnabled &&
      submittedCollaboratorCode.length > 0 &&
      eventCollaboratorCode.length > 0 &&
      submittedCollaboratorCode.toUpperCase() ===
        eventCollaboratorCode.toUpperCase();

    if (submittedCollaboratorCode && !collaboratorCodeValid) {
      return NextResponse.json(
        { error: "El código de colaborador no es válido para este evento." },
        { status: 400 }
      );
    }

    const activeCollaboratorCode = collaboratorCodeValid
      ? submittedCollaboratorCode
      : null;

    // CÓDIGO DE DESCUENTO: también se valida contra el evento y el monto se
    // calcula sobre los precios reales del servidor (nunca sobre el navegador).
    const submittedDiscountCode =
      typeof rawDiscountCode === "string" ? rawDiscountCode.trim() : "";
    const discountCodesEnabled = event.hasPublicDiscountCode === true;
    const eventDiscountCode = event.discountCode?.trim() ?? "";
    const discountCodeValid =
      discountCodesEnabled &&
      submittedDiscountCode.length > 0 &&
      eventDiscountCode.length > 0 &&
      submittedDiscountCode.toUpperCase() === eventDiscountCode.toUpperCase();

    if (submittedDiscountCode && !discountCodeValid) {
      return NextResponse.json(
        { error: "El código de descuento no es válido para este evento." },
        { status: 400 }
      );
    }

    const discountConfigured =
      discountCodesEnabled &&
      Boolean(event.discountType) &&
      event.discountValue !== null &&
      Number(event.discountValue) > 0;

    if (discountCodeValid && !discountConfigured) {
      return NextResponse.json(
        { error: "Este evento no tiene un descuento configurado." },
        { status: 400 }
      );
    }

    const activeDiscountCode = discountCodeValid ? submittedDiscountCode : null;
    const discountType = discountCodeValid ? event.discountType : null;
    const discountValue = discountCodeValid ? Number(event.discountValue) : 0;
    const discountAppliesTo = event.discountAppliesTo ?? "BOTH";

    // Un evento SOLD_OUT no puede recibir nuevas compras. Cuando el admin
    // amplía el aforo desde el panel, el evento vuelve a PUBLISHED y esta
    // validación deja pasar la compra automáticamente.
    if (event.status === "SOLD_OUT") {
      return NextResponse.json(
        {
          error:
            "Lo sentimos, este evento está agotado. No hay entradas disponibles en este momento.",
        },
        { status: 409 }
      );
    }

    // RESERVATION = "Solo Reserva / Pago en Local": nunca hay pago online.
    // Se fuerza el plan EVENT para que la orden nazca en PENDING_BALANCE
    // con amountPaid 0 y el admin use "Confirmar Reserva" (no "Confirmar Pago").
    if (event.accessModel === "RESERVATION") {
      paymentType = "EVENT";
    }

    // ── REGLAS DE PAGO CONFIGURADAS EN EL EVENTO ─────────────
    // El servidor nunca confía en las opciones que muestra el cliente.
    const allowFullPayment = event.allowFullPayment !== false;
    const allowCustomPayment = event.allowCustomPayment !== false;
    const allowSplitPayment = event.allowSplitPayment === true;
    const allowPayAtEvent = event.allowPayAtEvent === true;
    const minCustomPercent = Math.min(
      Math.max(Number(event.minCustomPaymentPercent) || 20, 1),
      100
    );

    if (paymentType === "FULL" && !allowFullPayment) {
      return NextResponse.json(
        { error: "El Pago Total (100%) no está habilitado para este evento." },
        { status: 400 }
      );
    }

    if (paymentType === "HALF" && !allowSplitPayment) {
      return NextResponse.json(
        { error: "El pago en 2 partes (50%) no está habilitado para este evento." },
        { status: 400 }
      );
    }

    if (paymentType === "CUSTOM" && !allowCustomPayment) {
      return NextResponse.json(
        { error: "El pago personalizado no está habilitado para este evento." },
        { status: 400 }
      );
    }

    if (
      paymentType === "EVENT" &&
      !allowPayAtEvent &&
      event.accessModel !== "RESERVATION"
    ) {
      return NextResponse.json(
        {
          error:
            "La opción de reservar y pagar en el evento no está habilitada.",
        },
        { status: 400 }
      );
    }

    // Validaciones de accessModel
    if (event.accessModel === "FREE_ENTRY") {
      const hasZones = items.some((i: any) => i.zoneId);
      if (hasZones) {
        return NextResponse.json({ error: "Este evento no vende tickets de zona, solo productos/consumos." }, { status: 400 });
      }
    }

    if (event.accessModel === "TICKETED" || event.accessModel === "RESERVATION") {
      const hasZones = items.some((i: any) => i.zoneId);
      if (!hasZones) {
        return NextResponse.json({ error: "Debes seleccionar al menos una zona/ticket." }, { status: 400 });
      }
    }

    // ── RESOLUCIÓN DEL USUARIO DEL PEDIDO ────────────────────
    // guest    → sin userId (solo buyerEmail)
    // existing → userId de la sesión activa
    // register → userId de la cuenta recién verificada por OTP
    let buyerUserId: string | undefined;

    if (checkoutMode === "existing") {
      const session = await auth();
      if (!session?.user?.id) {
        return NextResponse.json(
          { error: "Tu sesión expiró. Inicia sesión de nuevo para continuar." },
          { status: 401 }
        );
      }
      buyerUserId = session.user.id;
    } else if (checkoutMode === "register") {
      try {
        buyerUserId = await registerConsumer({ buyer, registration, otp });
      } catch (regError: any) {
        return NextResponse.json(
          { error: regError?.message || "No se pudo crear la cuenta." },
          { status: 400 }
        );
      }
    }

    const eventPrefix = resolveEventPrefix(event.prefix, event.slug);
    const eventYear = getEventYear(event.startsAt);

    const result = await withCodeRetry(() => prisma.$transaction(
      async (tx) => {
        let ticketsSubtotal = 0;
        let itemsSubtotal = 0;
        const orderItemsToCreate: any[] = [];
        const ticketsToCreate: any[] = [];
        const messageItems: {
          quantity: number;
          name: string;
          unitPrice: number;
          subtotal: number;
        }[] = [];
        const now = new Date();

        // Serializa la asignación de correlativos por evento dentro de la
        // transacción. Evita que dos compras concurrentes lean el mismo MAX
        // y generen códigos duplicados o desfasados.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${eventId}))::text AS lock`;

        // Revalidación dentro de la transacción: si el evento pasó a
        // SOLD_OUT mientras el cliente completaba el checkout, se cancela
        // la compra para no sobrevender.
        const freshEvent = await tx.event.findUnique({
          where: { id: eventId },
          select: { status: true },
        });
        if (freshEvent?.status === "SOLD_OUT") {
          throw new Error(
            "Lo sentimos, este evento está agotado. No hay entradas disponibles en este momento."
          );
        }

        // Correlativos por evento (se calculan antes de crear los registros).
        // Se toma el último sufijo real del evento para que el contador sea
        // independiente por evento y no se desfase si se elimina una orden.
        const orderCodePrefix = `ORD-${eventPrefix}-${eventYear}-`;
        const lastOrder = await tx.order.findFirst({
          where: { eventId, code: { startsWith: orderCodePrefix } },
          orderBy: { code: "desc" },
          select: { code: true },
        });
        const orderSequenceBase = lastOrder
          ? Number(lastOrder.code.slice(orderCodePrefix.length)) || 0
          : 0;
        const orderSequence = orderSequenceBase + 1;

        // El contador de tickets es independiente del de órdenes, pero debe
        // ser exacto: partimos del último sufijo real, no del conteo (que se
        // desfasa si se eliminan tickets o hay órdenes sin QR).
        const ticketCodePrefix = `${eventPrefix}-${eventYear}-`;
        const lastTicket = await tx.ticket.findFirst({
          where: {
            order: { eventId },
            code: { startsWith: ticketCodePrefix },
          },
          orderBy: { code: "desc" },
          select: { code: true },
        });
        const ticketSequenceBase = lastTicket
          ? Number(lastTicket.code.slice(ticketCodePrefix.length)) || 0
          : 0;
        let ticketSequenceCursor = 0;

        for (const item of items) {
          // ️ SEGURIDAD: Validación estricta de cantidad (entero positivo no abusivo)
          if (!item.quantity || !Number.isInteger(item.quantity) || item.quantity <= 0 || item.quantity > 50) {
            throw new Error("Cantidad de ítems inválida. Debe ser un entero positivo entre 1 y 50.");
          }

          if (item.zoneId) {
            // ️ SEGURIDAD: Precios y stock calculados 100% en el servidor mediante bloqueo pesimista
            const zones = await tx.$queryRaw<
              {
                id: string;
                capacity: number;
                soldCount: number;
                price: number;
                presalePrice: number | null;
                presaleEndsAt: Date | null;
                name: string;
                prices: any;
                isActive: boolean;
                eventId: string;
                isCollaboratorOnly: boolean;
                collaboratorPrice: number | null;
              }[]
            >`
              SELECT id, capacity, "soldCount", price::float8, "presalePrice"::float8, "presaleEndsAt", name, prices, "isActive", "eventId", "isCollaboratorOnly", "collaboratorPrice"::float8
              FROM event_zones
              WHERE id = ${item.zoneId} AND "eventId" = ${eventId}
              FOR UPDATE
            `;

            const zone = zones[0];
            if (!zone || zone.isActive === false) {
              throw new Error("La zona seleccionada no existe o no está disponible para este evento.");
            }

            // Las zonas exclusivas solo se pueden comprar con código válido.
            if (zone.isCollaboratorOnly && !activeCollaboratorCode) {
              throw new Error(
                "La zona seleccionada es exclusiva para colaboradores. Ingresa un código válido."
              );
            }

            const available = (zone.capacity ?? 0) - (zone.soldCount ?? 0);
            if (available < item.quantity) {
              throw new Error(`Lo sentimos, el stock de ${zone.name} cambió. Solo quedan ${available} entradas.`);
            }

            // Validación estricta de precio en base de datos (nunca confiar en el cliente)
            let unitPrice = Number(zone.price);

            if (
              activeCollaboratorCode &&
              zone.collaboratorPrice !== null &&
              zone.collaboratorPrice !== undefined
            ) {
              // Precio exclusivo de colaborador: prevalece sobre preventa/tarifas.
              unitPrice = Number(zone.collaboratorPrice);
            } else {
              if (zone.presalePrice && zone.presaleEndsAt) {
                const presaleEnd = new Date(zone.presaleEndsAt);
                if (now < presaleEnd) {
                  unitPrice = Number(zone.presalePrice);
                }
              }

              if (item.priceType && zone.prices) {
                const customPrices = zone.prices as Record<string, number>;
                if (customPrices[item.priceType] !== undefined && Number(customPrices[item.priceType]) >= 0) {
                  unitPrice = Number(customPrices[item.priceType]);
                }
              }
            }

            const subtotal = unitPrice * item.quantity;
            ticketsSubtotal += subtotal;

            orderItemsToCreate.push({
              type: "TICKET",
              zoneId: zone.id,
              quantity: item.quantity,
              unitPrice: unitPrice,
              subtotal,
            });
            messageItems.push({
              quantity: item.quantity,
              name: zone.name,
              unitPrice,
              subtotal,
            });

            // Los QRs se generan SIEMPRE al crear la orden, incluso con pago
            // parcial (50% o personalizado): el cliente los recibe al
            // confirmarse el pago y el saldo se cobra en puerta.
            if (event.accessModel === "TICKETED") {
              const attendeeNames = Array.isArray(item.attendeeNames)
                ? item.attendeeNames
                : Array.isArray(rootAttendeeNames)
                ? rootAttendeeNames
                : [];

              for (let i = 0; i < item.quantity; i++) {
                const rawName = sanitizeText(attendeeNames[i], 80);
                const ownerName =
                  rawName || (i === 0 ? buyer.name : `Asistente ${i + 1}`);
                ticketSequenceCursor += 1;

                ticketsToCreate.push({
                  zoneId: zone.id,
                  ownerName,
                  ownerEmail: buyer.email,
                  status: "VALID",
                  qrPayload: "PENDING",
                  code: formatTicketCode(
                    eventPrefix,
                    eventYear,
                    ticketSequenceBase + ticketSequenceCursor
                  ),
                });
              }
            }

            // Descontar stock atómicamente
            await tx.$executeRaw`
              UPDATE event_zones
              SET "soldCount" = "soldCount" + ${item.quantity}
              WHERE id = ${item.zoneId}
            `;
          } else if (item.productId) {
            // ️ SEGURIDAD: Validación de productos y descuento de stock real
            const product = await tx.eventProduct.findUnique({
              where: { id: item.productId },
              include: { catalogItem: true },
            });

            if (!product) throw new Error("Producto no encontrado.");
            if (product.eventId !== eventId) {
              throw new Error("El producto seleccionado no pertenece a este evento.");
            }
            if (!product.isActive) {
              throw new Error(`El producto ${product.catalogItem?.name || ""} ya no está disponible.`);
            }

            // Inventario por categoría/estación: bloqueo pesimista de la fila
            // para no sobrevender cuando dos clientes compran a la vez.
            const inventoryCategory =
              product.section || product.catalogItem?.category || null;
            if (inventoryCategory) {
              const inventoryRows = await tx.$queryRaw<
                { id: string; stock: number }[]
              >`
                SELECT id, stock
                FROM event_inventory
                WHERE "eventId" = ${eventId} AND category = ${String(inventoryCategory)}
                FOR UPDATE
              `;
              const inventoryRow = inventoryRows[0];
              if (inventoryRow) {
                if (inventoryRow.stock < item.quantity) {
                  throw new Error(
                    `Stock insuficiente en ${
                      product.catalogItem?.name || inventoryCategory
                    }. Disponibles: ${inventoryRow.stock}`
                  );
                }
                await tx.eventInventory.update({
                  where: { id: inventoryRow.id },
                  data: { stock: { decrement: item.quantity } },
                });
              }
            }

            // Control y descuento de inventario si el producto tiene stock definido
            if (product.stock !== null) {
              if (product.stock < item.quantity) {
                throw new Error(
                  `Stock insuficiente para ${product.catalogItem?.name || "el producto"}. Disponibles: ${product.stock}`
                );
              }

              await tx.eventProduct.update({
                where: { id: product.id },
                data: { stock: { decrement: item.quantity } },
              });
            }

            const unitPrice =
              activeCollaboratorCode &&
              product.collaboratorPrice !== null &&
              product.collaboratorPrice !== undefined
                ? Number(product.collaboratorPrice)
                : Number(product.customPrice);
            const subtotal = unitPrice * item.quantity;
            itemsSubtotal += subtotal;

            orderItemsToCreate.push({
              type: "PRODUCT",
              productId: product.id,
              quantity: item.quantity,
              unitPrice: unitPrice,
              subtotal,
            });
            messageItems.push({
              quantity: item.quantity,
              name:
                product.customName?.trim() ||
                product.catalogItem?.name ||
                "Producto",
              unitPrice,
              subtotal,
            });
          }
        }

        // ── DESCUENTO DEL PEDIDO ───────────────────────────────
        // Se calcula después de resolver todos los precios (incluidos los de
        // colaborador) y solo sobre los ítems a los que aplica el código.
        const subtotalTotal =
          Math.round((ticketsSubtotal + itemsSubtotal) * 100) / 100;
        const discountBase =
          discountAppliesTo === "TICKETS"
            ? ticketsSubtotal
            : discountAppliesTo === "ITEMS"
            ? itemsSubtotal
            : subtotalTotal;

        let discountAmount = 0;
        if (activeDiscountCode && discountType && discountBase > 0) {
          const rawDiscount =
            discountType === "PERCENTAGE"
              ? discountBase * (discountValue / 100)
              : discountValue;
          discountAmount =
            Math.round(
              Math.min(Math.max(rawDiscount, 0), discountBase, subtotalTotal) *
                100
            ) / 100;
        }

        const total =
          Math.round(Math.max(subtotalTotal - discountAmount, 0) * 100) / 100;

        // ✅ VOUCHER DE CONSUMO ÚNICO PARA FREE_ENTRY (Kermés)
        // Se emite para cualquier tipo de pago: el saldo se controla aparte.
        if (event.accessModel === "FREE_ENTRY") {
          let consumptionZone = await tx.eventZone.findFirst({
            where: { eventId, isActive: true },
          });

          if (!consumptionZone) {
            consumptionZone = await tx.eventZone.create({
              data: {
                eventId,
                name: "CONSUMO GENERAL",
                price: 0,
                capacity: 99999,
                type: "CONSUMO",
                isActive: true,
              },
            });
          }

          // El voucher es único por orden: usamos el mismo correlativo de la
          // orden para que VCH-...-00020 corresponda a ORD-...-00020 y no
          // exista un desfase visual entre ambos códigos.
          const voucherSequence = orderSequence;
          const voucherCode = formatVoucherCode(
            eventPrefix,
            eventYear,
            voucherSequence
          );
          ticketsToCreate.push({
            zoneId: consumptionZone.id,
            ownerName: buyer.name,
            ownerEmail: buyer.email,
            status: "VALID",
            qrPayload: "PENDING",
            code: voucherCode,
            notes: "VOUCHER_CONSUMO_KERMES",
          });
        }

        if (event.accessModel === "TICKETED" || event.accessModel === "FREE_ENTRY") {
          if (total === 0) {
            throw new Error("No se puede generar una orden con total S/ 0. Selecciona al menos un producto o entrada.");
          }
        }

        const expiresAt = new Date(Date.now() + 15 * 60 * 1000);

        // ── MONTO DEL PRIMER PAGO ──────────────────────────────
        // FULL: total | HALF: 50% | CUSTOM: monto indicado por el
        // cliente, con el mínimo configurado en el evento.
        const minimumCustomPayment =
          Math.round(total * (minCustomPercent / 100) * 100) / 100;
        let initialPaymentAmount = total;

        if (paymentType === "HALF") {
          initialPaymentAmount = Math.round((total / 2) * 100) / 100;
        } else if (paymentType === "EVENT") {
          // Reserva sin pago online: el 100% se cobra en la puerta.
          initialPaymentAmount = 0;
        } else if (paymentType === "CUSTOM") {
          if (!Number.isFinite(requestedCustomAmount)) {
            throw new Error(
              `Ingresa el monto a pagar. El pago mínimo debe ser el ${minCustomPercent}% del total (S/ ${minimumCustomPayment.toFixed(2)}).`
            );
          }

          const customAmount =
            Math.round(requestedCustomAmount * 100) / 100;

          if (customAmount < minimumCustomPayment) {
            throw new Error(
              `El pago mínimo debe ser el ${minCustomPercent}% del total (S/ ${minimumCustomPayment.toFixed(2)}).`
            );
          }

          if (customAmount > total) {
            throw new Error(
              `El monto no puede superar el total de la orden (S/ ${total.toFixed(2)}).`
            );
          }

          initialPaymentAmount = customAmount;
        }

        // ── VINCULACIÓN DEL USUARIO CONSUMER ────────────────────
        // En modo invitado no se vincula ninguna cuenta. En modo legado
        // se busca una cuenta existente por email (sin distinguir mayúsculas).
        let orderUserId: string | undefined = buyerUserId;

        if (checkoutMode === "account" && !orderUserId) {
          try {
            const existing = await tx.user.findFirst({
              where: { email: { equals: buyer.email.trim(), mode: "insensitive" } },
              select: { id: true },
            });
            orderUserId = existing?.id;
          } catch (linkErr) {
            console.error("[checkout] No se pudo resolver el userId por email:", linkErr);
          }
        }

        const newOrder = await tx.order.create({
          data: {
            code: formatOrderCode(eventPrefix, eventYear, orderSequence),
            eventId,
            userId: orderUserId ?? undefined,
            buyerName: buyer.name,
            buyerEmail: buyer.email,
            buyerPhone: buyer.phone,
            buyerDocument: buyer.document,
            subtotal: subtotalTotal,
            total,
            // amountPaid arranca en 0 porque el comprobante aún no fue validado.
            // Al confirmar se registra el monto inicial acordado; si es parcial,
            // la orden queda en PENDING_BALANCE y el saldo se cobra en puerta.
            amountPaid: 0,
            paymentPlan: paymentType,
            paymentType,
            initialPaymentAmount,
            isCollaboratorOrder: Boolean(activeCollaboratorCode),
            appliedCode: activeCollaboratorCode,
            discountCode: activeDiscountCode,
            discountType: activeDiscountCode ? discountType : null,
            discountValue: activeDiscountCode ? discountValue : null,
            discountAmount,
            // EVENT: reserva con pago 100% en puerta. Queda como saldo
            // pendiente para que Seguridad permita el ingreso y el Mozo
            // muestre la alerta "FALTA PAGO" antes de entregar consumos.
            status: paymentType === "EVENT" ? "PENDING_BALANCE" : "PENDING",
            expiresAt,
            idempotencyKey: idempotencyKey || undefined,
            items: { create: orderItemsToCreate },
            ...(activeCollaboratorCode || activeDiscountCode
              ? {
                  appliedCodes: {
                    create: [
                      ...(activeCollaboratorCode
                        ? [{ eventId, code: activeCollaboratorCode }]
                        : []),
                      ...(activeDiscountCode
                        ? [{ eventId, code: activeDiscountCode }]
                        : []),
                    ],
                  },
                }
              : {}),
          },
        });

        if (ticketsToCreate.length > 0) {
          const signedTickets = await Promise.all(
            ticketsToCreate.map(async (t) => {
              const token = await signQrToken({
                ticketCode: t.code,
                orderCode: newOrder.code,
                eventId,
                zoneId: t.zoneId,
              });
              return { ...t, orderId: newOrder.id, qrPayload: token };
            })
          );

          await tx.ticket.createMany({
            data: signedTickets,
          });
        }

        const amountDue = initialPaymentAmount;

        const whatsappMessage = buildWhatsAppMessage({
          buyerName: buyer.name,
          buyerDocument: buyer.document,
          buyerEmail: buyer.email,
          eventTitle: event.title,
          eventDate: event.startsAt,
          items: messageItems,
          total,
          amountDue,
          paymentType,
          orderCode: newOrder.code,
          accessModel: event.accessModel as
            | "TICKETED"
            | "FREE_ENTRY"
            | "RESERVATION",
        });

        return {
          order: newOrder,
          whatsappMessage,
          amountDue,
          balanceDue: Math.max(total - amountDue, 0),
        };
      },
      { maxWait: 15000, timeout: 30000 }
    ));

    const { order, whatsappMessage, amountDue, balanceDue } = result;

    // ✅ CORREO NO SE ENVÍA AQUÍ — La orden queda en PENDING.
    // El cliente debe enviar el voucher de pago por WhatsApp.
    // El Coordinador/Admin valida el pago y confirma desde el panel,
    // lo cual dispara el envío del correo con QRs (via confirm.ts).
    console.log(
      `[checkout] Orden ${order.code} creada en PENDING (pago ${paymentType}). Esperando validación de pago.`
    );

    // ✅ SYNC GOOGLE SHEETS — tiempo real, estado PENDIENTE.
    // Se ejecuta después de responder con `after()`: el runtime de Vercel
    // mantiene viva la función y el Sheet se actualiza en segundo plano
    // sin retrasar la confirmación al cliente.
    await runAfterResponse(async () => {
      try {
        // Leer la orden completa con relaciones necesarias para el sync
        const orderForSync = await prisma.order.findUnique({
          where: { id: order.id },
          include: {
            event: true,
            items: {
              include: {
                zone: true,
                product: { include: { catalogItem: true } },
              },
            },
            tickets: {
              include: { zone: true },
            },
          },
        });

        if (orderForSync) {
          await syncOrderFull(orderForSync, "PENDIENTE", {
            actor: buyer.name,
            action: "ORDER_CREATED_PENDING",
            before: null,
            after: {
              code: order.code,
              status: "PENDIENTE",
              total: Number(order.total),
              paymentType,
            },
          });
          console.log(`[checkout] Sheets sincronizado para orden ${order.code} (PENDIENTE).`);
        }
      } catch (syncErr: any) {
        // El fallo de Sheets nunca cancela ni revierte el checkout
        console.error(`[checkout] Error sincronizando Sheets para orden ${order.code}:`, syncErr.message);
      }
    });

    // CUENTA DEL CLIENTE SEGÚN EL MODO ELEGIDO EN EL CHECKOUT
    // - account (legado): crea/recupera la cuenta y envía bienvenida.
    // - register / existing: la orden ya nació con userId; se vinculan
    //   además las compras históricas hechas como invitado con el mismo correo.
    // - guest: no se crea ni vincula ninguna cuenta.
    if (checkoutMode === "account") {
      try {
        const account = await createOrGetConsumerAccount({
          orderId: order.id,
          orderCode: order.code,
          email: buyer.email,
          name: buyer.name,
          phone: buyer.phone,
          document: buyer.document,
        });

        // Refuerzo: garantiza que la orden quede vinculada al userId
        // aunque la asociación interna haya fallado.
        if (account?.userId && order.userId !== account.userId) {
          await prisma.order.update({
            where: { id: order.id },
            data: { userId: account.userId },
          });
          order.userId = account.userId;
        }
      } catch (accErr: any) {
        console.error(`[checkout] Error gestionando cuenta de cliente para orden ${order.code}:`, accErr?.message);
      }
    } else if ((checkoutMode === "register" || checkoutMode === "existing") && buyerUserId) {
      try {
        // Recupera tickets viejos comprados como invitado con este correo.
        await prisma.order.updateMany({
          where: {
            userId: null,
            buyerEmail: { equals: buyer.email.trim(), mode: "insensitive" },
          },
          data: { userId: buyerUserId },
        });

        if (order.userId !== buyerUserId) {
          await prisma.order.update({
            where: { id: order.id },
            data: { userId: buyerUserId },
          });
          order.userId = buyerUserId;
        }
      } catch (linkErr: any) {
        console.error(
          `[checkout] Error vinculando órdenes históricas para ${buyer.email}:`,
          linkErr?.message
        );
      }
    } else {
      console.log(`[checkout] Orden ${order.code} registrada como invitado (sin cuenta).`);
    }

    return NextResponse.json({
      success: true,
      orderCode: order.code,
      // Enlace seguro (con token) para que el cliente vea su reserva.
      orderUrl: buildOrderUrl(order.code),
      paymentType,
      paymentPlan: paymentType,
      amountDue,
      balanceDue,
      whatsapp: process.env.NEXT_PUBLIC_WHATSAPP_EJECUTIVO,
      whatsappMessage,
    });
  } catch (error: any) {
    console.error("Error checkout:", error);
    return NextResponse.json({ error: error.message || "Error inesperado" }, { status: 400 });
  }
}
