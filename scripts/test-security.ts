// scripts/test-security.ts
// ============================================================
// PR-3 — PRUEBA DE LA POLÍTICA DE ESCANEO (SIN BASE DE DATOS)
//
// IMPORTANTE:
//  - Este script NO importa Prisma, NO lee DATABASE_URL y NO hace
//    ninguna petición de red.
//  - Simula en memoria la secuencia exacta de validaciones de
//    app/actions/scan.ts usando fixtures. No sustituye una prueba
//    de integración contra staging (esa requiere NextAuth + BD).
//  - Fuerza un QR_SECRET de prueba: nunca usa el secreto real.
//
// Casos cubiertos:
//   1. Orden PENDING vigente        -> rechazada ("no pagada")
//   2. Orden PENDING expirada       -> rechazada ("expirada")
//   3. Orden PAID                   -> aceptada
//   4. QR con eventId de otro evento-> rechazado ("no corresponde")
//   5. QR legacy sin eventId/zoneId -> rechazado ("sin contexto")
//   6. Orden PAID fuera de ventana  -> rechazada ("finalizó")
//   7. Ticket USED                  -> rechazado ("USED")
//
// Uso:  npx tsx scripts/test-security.ts
// ============================================================

import { SignJWT } from "jose";

// Debe fijarse ANTES del import dinámico de lib/qr.ts (que lee el secret
// en el top-level del módulo).
process.env.QR_SECRET = "pr3-test-only-secret";

type TicketStatus = "VALID" | "USED" | "CANCELLED";
type OrderStatus = "PENDING" | "PAID" | "EXPIRED" | "CANCELLED";

interface ScanTicket {
  code: string;
  zoneId: string;
  status: TicketStatus;
  scannedAt: Date | null;
  zone: { eventId: string; name: string };
  order: {
    code: string;
    eventId: string;
    status: OrderStatus;
    expiresAt: Date | null;
    event: {
      scanStartTime: Date | null;
      scanEndTime: Date | null;
    };
  };
}

interface QrClaims {
  ticketCode?: string;
  orderCode?: string;
  eventId?: string;
  zoneId?: string;
}

type ScanResult =
  | { success: true; status: "VALID"; message: string }
  | { success: false; status: "INVALID" | "USED" | "CANCELLED"; message: string };

const NOW = new Date("2026-11-20T20:00:00.000Z");
const EVENT_ID = "evt_gala_2026";
const ZONE_ID = "zone_vip";

/**
 * Espejo de las validaciones de app/actions/scan.ts (pasos 4-7).
 * Se mantiene deliberadamente pequeño y explícito para poder auditarlo
 * contra el código real.
 */
function evaluateScan(payload: QrClaims, ticket: ScanTicket, now: Date): ScanResult {
  if (!payload.ticketCode) {
    return { success: false, status: "INVALID", message: "QR Falso o Inválido." };
  }

  if (!payload.eventId || !payload.zoneId) {
    return {
      success: false,
      status: "INVALID",
      message: "QR sin contexto de evento. Solicita un ticket actualizado.",
    };
  }

  if (
    ticket.order.eventId !== payload.eventId ||
    ticket.zoneId !== payload.zoneId ||
    ticket.zone.eventId !== payload.eventId
  ) {
    return {
      success: false,
      status: "INVALID",
      message: "El QR no corresponde al evento o zona del ticket.",
    };
  }

  // La expiración solo aplica a órdenes no pagadas: confirmPayment no limpia
  // expiresAt y un PAID legítimo se escanea días después.
  if (ticket.order.status !== "PAID") {
    if (ticket.order.expiresAt && ticket.order.expiresAt.getTime() < now.getTime()) {
      return {
        success: false,
        status: "INVALID",
        message: "La orden expiró. Solicita un nuevo ticket.",
      };
    }

    return {
      success: false,
      status: "INVALID",
      message: "La orden no está pagada. No se permite el acceso.",
    };
  }

  const event = ticket.order.event;
  if (event.scanStartTime && now < event.scanStartTime) {
    return { success: false, status: "INVALID", message: "Aún no es hora de ingreso." };
  }
  if (event.scanEndTime && now > event.scanEndTime) {
    return {
      success: false,
      status: "INVALID",
      message: "El tiempo de ingreso ya finalizó.",
    };
  }

  if (ticket.status === "USED") {
    return { success: false, status: "USED", message: "Ticket ya fue escaneado." };
  }
  if (ticket.status === "CANCELLED") {
    return { success: false, status: "CANCELLED", message: "Este ticket está cancelado." };
  }

  return { success: true, status: "VALID", message: "¡Acceso Permitido!" };
}

function buildTicket(overrides: Partial<ScanTicket> & {
  order?: Partial<ScanTicket["order"]>;
} = {}): ScanTicket {
  const base: ScanTicket = {
    code: "TKT-TEST-001",
    zoneId: ZONE_ID,
    status: "VALID",
    scannedAt: null,
    zone: { eventId: EVENT_ID, name: "VIP" },
    order: {
      code: "ORD-TEST-001",
      eventId: EVENT_ID,
      status: "PENDING",
      expiresAt: new Date(NOW.getTime() + 15 * 60 * 1000),
      event: {
        scanStartTime: new Date(NOW.getTime() - 60 * 60 * 1000),
        scanEndTime: new Date(NOW.getTime() + 60 * 60 * 1000),
      },
    },
  };

  return {
    ...base,
    ...overrides,
    order: { ...base.order, ...(overrides.order ?? {}) },
  };
}

interface CaseResult {
  name: string;
  pass: boolean;
  expected: string;
  actual: string;
}

function assertRejected(
  name: string,
  result: ScanResult,
  expectedStatus: ScanResult["status"],
  messageIncludes: string
): CaseResult {
  const pass =
    !result.success &&
    result.status === expectedStatus &&
    result.message.toLowerCase().includes(messageIncludes.toLowerCase());

  return {
    name,
    pass,
    expected: `${expectedStatus} incluyendo "${messageIncludes}"`,
    actual: `${result.status}: ${result.message}`,
  };
}

async function main(): Promise<void> {
  const { signQrToken, verifyQrToken } = await import("../lib/qr");

  const eventId = EVENT_ID;
  const zoneId = ZONE_ID;
  const ticketCode = "TKT-TEST-001";
  const orderCode = "ORD-TEST-001";

  const validToken = await signQrToken({ ticketCode, orderCode, eventId, zoneId });
  const decoded = await verifyQrToken(validToken);
  if (!decoded.valid) throw new Error("El token de prueba no se pudo verificar");
  const claims = decoded.payload as QrClaims;

  const results: CaseResult[] = [];

  // 1. PENDING vigente -> rechazada por no pagada
  results.push(
    assertRejected(
      "PENDING vigente",
      evaluateScan(claims, buildTicket(), NOW),
      "INVALID",
      "no está pagada"
    )
  );

  // 2. PENDING expirada -> rechazada por expiración
  results.push(
    assertRejected(
      "PENDING expirada",
      evaluateScan(
        claims,
        buildTicket({ order: { expiresAt: new Date(NOW.getTime() - 60 * 1000) } }),
        NOW
      ),
      "INVALID",
      "expiró"
    )
  );

  // 3. PAID -> aceptada (expiresAt viejo a propósito: no debe importar)
  const paidResult = evaluateScan(
    claims,
    buildTicket({
      order: {
        status: "PAID",
        expiresAt: new Date(NOW.getTime() - 24 * 60 * 60 * 1000),
      },
    }),
    NOW
  );
  results.push({
    name: "PAID",
    pass: paidResult.success && paidResult.status === "VALID",
    expected: "VALID / Acceso Permitido",
    actual: `${paidResult.status}: ${paidResult.message}`,
  });

  // 4. Token de otro evento -> rechazado por contexto
  const otherEventClaims: QrClaims = { ...claims, eventId: "evt_otro" };
  results.push(
    assertRejected(
      "QR de otro evento",
      evaluateScan(otherEventClaims, buildTicket(), NOW),
      "INVALID",
      "no corresponde"
    )
  );

  // 5. Token legacy (sin eventId/zoneId) -> rechazado por falta de contexto
  const legacySecret = new TextEncoder().encode(process.env.QR_SECRET as string);
  const legacyToken = await new SignJWT({
    ticketCode,
    orderCode,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1y")
    .sign(legacySecret);

  const legacyDecoded = await verifyQrToken(legacyToken);
  const legacyClaims = legacyDecoded.valid ? (legacyDecoded.payload as QrClaims) : {};
  results.push(
    assertRejected(
      "QR legacy sin contexto",
      evaluateScan(legacyClaims, buildTicket(), NOW),
      "INVALID",
      "sin contexto"
    )
  );

  // 6. PAID pero fuera de la ventana de escaneo
  results.push(
    assertRejected(
      "PAID fuera de ventana",
      evaluateScan(
        claims,
        buildTicket({
          order: {
            status: "PAID",
            expiresAt: new Date(NOW.getTime() - 24 * 60 * 60 * 1000),
            event: {
              scanStartTime: new Date(NOW.getTime() - 3 * 60 * 60 * 1000),
              scanEndTime: new Date(NOW.getTime() - 2 * 60 * 60 * 1000),
            },
          },
        }),
        NOW
      ),
      "INVALID",
      "finalizó"
    )
  );

  // 7. Ticket ya usado
  results.push(
    assertRejected(
      "Ticket USED",
      evaluateScan(
        claims,
        buildTicket({
          status: "USED",
          scannedAt: new Date(NOW.getTime() - 5 * 60 * 1000),
          order: { status: "PAID" },
        }),
        NOW
      ),
      "USED",
      "ya fue escaneado"
    )
  );

  console.log("\nPR-3 — Simulación de política de escaneo (sin BD)\n");
  for (const result of results) {
    console.log(`${result.pass ? "PASS" : "FAIL"}  ${result.name}`);
    console.log(`      esperado: ${result.expected}`);
    console.log(`      obtenido: ${result.actual}\n`);
  }

  const failed = results.filter((result) => !result.pass).length;
  console.log(`${results.length - failed}/${results.length} casos OK`);

  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error("Error ejecutando la simulación:", error);
  process.exitCode = 1;
});
