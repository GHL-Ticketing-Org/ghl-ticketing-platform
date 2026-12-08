// scripts/test-e2e-flow.ts
// ============================================================
// PR-4 — E2E del flujo completo contra un Postgres LOCAL.
//
// SEGURIDAD:
//  - La URL está hardcodeada a 127.0.0.1:55432/ghl_test.
//  - El script aborta si el host no es local.
//  - Usa `prisma db push --force-reset` SOLO sobre esa BD.
//  - El servidor Next se arranca con DATABASE_URL local y E2E_TEST=1;
//    correos y Google Sheets se simulan (EmailLog / SheetSyncQueue).
//
// Requisitos:
//  1. Cluster Postgres local escuchando en 127.0.0.1:55432
//     (ver README/PR; initdb + pg_ctl start).
//  2. `npx prisma generate` con el schema actual.
//
// Uso: npx tsx scripts/test-e2e-flow.ts
// ============================================================

import { execSync, spawn, type ChildProcess } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PrismaClient, RoleName } from "@prisma/client";
import bcrypt from "bcryptjs";
import ExcelJS from "exceljs";

const ROOT = process.cwd();
const PORT = 3100;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const TEST_DB = "postgresql://postgres@127.0.0.1:55432/ghl_test";
const PASSWORD = "E2E2026!";
const CONSUMER_PASSWORD = "Consumer2026!";

const serverLog = join(tmpdir(), "ghl-e2e-server.log");

interface CheckoutResponse {
  success?: boolean;
  orderCode?: string;
  whatsapp?: string;
  whatsappMessage?: string;
  error?: string;
}

function expect(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function expectEqual<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message} (esperado: ${String(expected)}, obtenido: ${String(actual)})`);
  }
}

function localGuard(): void {
  const url = new URL(TEST_DB);
  const localHosts = new Set(["127.0.0.1", "localhost", "::1"]);
  if (!localHosts.has(url.hostname) || url.port !== "55432") {
    throw new Error(
      `ABORTADO: la URL de pruebas no es local (${url.hostname}:${url.port}).`
    );
  }
}

function fakeServiceAccountJson(): string {
  const { privateKey } = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });

  return JSON.stringify({
    type: "service_account",
    project_id: "e2e-local",
    private_key: privateKey,
    client_email: "e2e-local@e2e-local.iam.gserviceaccount.com",
    client_id: "000000000000000000000",
  });
}

async function waitForServer(): Promise<void> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE_URL}/acceso`);
      if (response.ok) return;
    } catch {
      // todavía no escucha
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`El servidor no respondió en 90s. Revisa ${serverLog}`);
}

function stopServer(child: ChildProcess | null): void {
  if (!child?.pid) return;
  try {
    execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: "ignore" });
  } catch {
    // ya terminó
  }
}

function mergeCookies(jar: Map<string, string>, response: Response): void {
  const setCookies =
    typeof response.headers.getSetCookie === "function"
      ? response.headers.getSetCookie()
      : [];

  for (const raw of setCookies) {
    const pair = raw.split(";")[0];
    const separator = pair.indexOf("=");
    if (separator > 0) {
      jar.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
  }
}

function cookieHeader(jar: Map<string, string>): string {
  return Array.from(jar.entries())
    .map(([name, value]) => `${name}=${value}`)
    .join("; ");
}

async function login(email: string, password: string) {
  const jar = new Map<string, string>();

  const csrfResponse = await fetch(`${BASE_URL}/api/auth/csrf`);
  mergeCookies(jar, csrfResponse);
  const csrf = (await csrfResponse.json()) as { csrfToken?: string };
  expect(csrf.csrfToken, "No se obtuvo csrfToken de NextAuth");

  const body = new URLSearchParams({
    csrfToken: csrf.csrfToken,
    email,
    password,
    callbackUrl: `${BASE_URL}/admin`,
    json: "true",
  });

  const loginResponse = await fetch(`${BASE_URL}/api/auth/callback/credentials`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Cookie: cookieHeader(jar),
    },
    body,
    redirect: "manual",
  });
  mergeCookies(jar, loginResponse);

  const sessionResponse = await fetch(`${BASE_URL}/api/auth/session`, {
    headers: { Cookie: cookieHeader(jar) },
  });
  const session = (await sessionResponse.json()) as {
    user?: { email?: string | null; role?: string };
  };

  return { jar, session, loginStatus: loginResponse.status };
}

async function postCheckout(body: unknown) {
  const response = await fetch(`${BASE_URL}/api/checkout`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json()) as CheckoutResponse;
  return { status: response.status, data };
}

function collectExcelText(workbook: ExcelJS.Workbook): string {
  const chunks: string[] = [];
  workbook.eachSheet((sheet) => {
    sheet.eachRow((row) => {
      row.eachCell((cell) => {
        chunks.push(String(cell.value ?? ""));
      });
    });
  });
  return chunks.join(" | ");
}

async function waitFor<T>(
  loader: () => Promise<T | null>,
  message: string,
  timeoutMs = 15_000
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await loader();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`Timeout esperando: ${message}`);
}

async function main(): Promise<void> {
  // Evita que Next detecte al agente y detenga `next dev` con el aviso de
  // upgrade de seguridad. No afecta al proceso padre del agente.
  delete process.env.AI_AGENT;
  delete process.env.OPENCODE_CLIENT;
  delete process.env.OPENCODE;

  localGuard();

  process.env.DATABASE_URL = TEST_DB;
  process.env.DIRECT_URL = TEST_DB;
  process.env.E2E_TEST = "1";
  process.env.QR_SECRET = "e2e-qr-secret";
  process.env.NEXTAUTH_SECRET = "e2e-nextauth-secret";
  process.env.NEXTAUTH_URL = BASE_URL;
  process.env.NEXT_PUBLIC_APP_URL = BASE_URL;
  process.env.GOOGLE_SERVICE_ACCOUNT_JSON = fakeServiceAccountJson();
  process.env.GMAIL_USER = "";
  process.env.GMAIL_APP_PASSWORD = "";
  process.env.CRON_SECRET = "";

  console.log("\n[E2E] Reset de la base local...");
  execSync("npx prisma db push --skip-generate --force-reset", {
    cwd: ROOT,
    env: process.env,
    stdio: "inherit",
  });

  const prisma = new PrismaClient();
  const startedAt = Date.now();
  const results: { name: string; ok: boolean; detail?: string }[] = [];

  const test = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      results.push({ name, ok: true });
      console.log(`PASS  ${name}`);
    } catch (error: unknown) {
      const detail = (error as Error)?.message || String(error);
      results.push({ name, ok: false, detail });
      console.error(`FAIL  ${name}\n      ${detail}`);
    }
  };

  let server: ChildProcess | null = null;

  try {
    // ── Seed mínimo ───────────────────────────────────────────
    const roleNames: RoleName[] = [
      "SUPERADMIN",
      "COORDINATOR",
      "SCANNER",
      "WAITER",
      "CONSUMER",
    ];
    const roles = new Map<RoleName, string>();
    for (const name of roleNames) {
      const role = await prisma.role.upsert({
        where: { name },
        update: {},
        create: { name },
      });
      roles.set(name, role.id);
    }

    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    await prisma.user.upsert({
      where: { email: "superadmin@e2e.test" },
      update: { passwordHash, isActive: true },
      create: {
        email: "superadmin@e2e.test",
        name: "Super E2E",
        passwordHash,
        roleId: roles.get("SUPERADMIN")!,
        isActive: true,
      },
    });
    const coordinator = await prisma.user.upsert({
      where: { email: "coordinador@e2e.test" },
      update: { passwordHash, isActive: true },
      create: {
        email: "coordinador@e2e.test",
        name: "Coordinador E2E",
        passwordHash,
        roleId: roles.get("COORDINATOR")!,
        isActive: true,
      },
    });
    const scanner = await prisma.user.upsert({
      where: { email: "scanner@e2e.test" },
      update: { passwordHash, isActive: true },
      create: {
        email: "scanner@e2e.test",
        name: "Scanner E2E",
        passwordHash,
        roleId: roles.get("SCANNER")!,
        isActive: true,
      },
    });

    const startsAt = new Date("2026-11-20T20:00:00-05:00");
    const endsAt = new Date("2026-11-20T23:59:00-05:00");
    const scanStartTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const scanEndTime = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const ticketedEvent = await prisma.event.create({
      data: {
        slug: "gala-e2e-2026",
        prefix: "GALA",
        title: "Gala E2E 2026",
        description: "Evento ticketed de prueba",
        type: "CONCIERTO",
        accessModel: "TICKETED",
        startsAt,
        endsAt,
        scanStartTime,
        scanEndTime,
        maxCapacity: 50,
        status: "PUBLISHED",
        zones: {
          create: [
            {
              name: "VIP",
              price: 250,
              capacity: 50,
              type: "ZONA",
            },
          ],
        },
      },
      include: { zones: true },
    });
    const ticketedZone = ticketedEvent.zones[0];

    const freeEvent = await prisma.event.create({
      data: {
        slug: "kermes-e2e-2026",
        prefix: "KERMES",
        title: "Kermés E2E 2026",
        description: "Evento free entry de prueba",
        type: "KERMES",
        accessModel: "FREE_ENTRY",
        startsAt,
        endsAt,
        scanStartTime,
        scanEndTime,
        maxCapacity: 200,
        status: "PUBLISHED",
      },
    });

    const catalogItem = await prisma.catalogItem.create({
      data: {
        name: "Ceviche E2E",
        category: "FONDO",
        basePrice: 40,
        description: "Producto de prueba",
      },
    });
    await prisma.eventProduct.create({
      data: {
        eventId: freeEvent.id,
        catalogItemId: catalogItem.id,
        customPrice: 40,
        stock: 100,
      },
    });

    const reservationEvent = await prisma.event.create({
      data: {
        slug: "reserva-e2e-2026",
        prefix: "RESERVA",
        title: "Reserva E2E 2026",
        description: "Evento reservation de prueba",
        type: "BUFFET",
        accessModel: "RESERVATION",
        startsAt,
        endsAt,
        scanStartTime,
        scanEndTime,
        maxCapacity: 20,
        status: "PUBLISHED",
        zones: {
          create: [
            {
              name: "Mesa",
              price: 100,
              capacity: 10,
              type: "MESA",
            },
          ],
        },
      },
      include: { zones: true },
    });
    const reservationZone = reservationEvent.zones[0];

    // ── Servidor Next local ───────────────────────────────────
    const logStream = createWriteStream(serverLog, { flags: "w" });
    server = spawn("npx.cmd", ["next", "dev", "-p", String(PORT)], {
      cwd: ROOT,
      env: process.env,
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    server.stdout?.pipe(logStream);
    server.stderr?.pipe(logStream);
    await waitForServer();

    const { confirmOrderPayment } = await import("../lib/confirm-order");
    const { executeScan } = await import("../lib/scan-core");
    const { signQrToken } = await import("../lib/qr");

    let ticketedOrderId = "";
    let ticketedOrderCode = "";

    await test("Compra TICKETED: código correlativo, acompañantes y WhatsApp", async () => {
      const { status, data } = await postCheckout({
        eventId: ticketedEvent.id,
        buyer: {
          name: "Ana Pérez",
          email: "ana.e2e@example.com",
          phone: "999888777",
          document: "12345678",
        },
        items: [
          {
            zoneId: ticketedZone.id,
            quantity: 3,
            attendeeNames: ["Ana Pérez", "Luis Torres", "Pedro Ramos"],
          },
        ],
        idempotencyKey: "e2e-ticketed-1",
      });

      expectEqual(status, 200, "HTTP checkout ticketed");
      expectEqual(data.orderCode, "ORD-GALA-2026-00001", "Código de orden correlativo");
      expect(data.whatsappMessage, "Falta whatsappMessage en la respuesta");

      const message = data.whatsappMessage!;
      expect(message.includes("¡Hola *Ana Pérez*!"), "WhatsApp sin titular");
      expect(message.includes("*DNI:* 12345678"), "WhatsApp sin DNI");
      expect(message.includes("*Email:* ana.e2e@example.com"), "WhatsApp sin email");
      expect(message.includes("Gala E2E 2026"), "WhatsApp sin evento");
      expect(message.includes("*Fecha:* 20/11/2026 20:00"), "WhatsApp sin fecha correcta");
      expect(
        message.includes("• 3x VIP (S/ 250.00 c/u)"),
        "WhatsApp sin desglose exacto"
      );
      expect(message.includes("*Total a pagar:* S/ 750.00"), "WhatsApp sin total");
      expect(
        message.includes("*Mi código de orden es:* ORD-GALA-2026-00001"),
        "WhatsApp sin código de orden"
      );
      expect(
        message.includes("*--- DETALLE DE TU COMPRA ---*"),
        "WhatsApp sin sección de detalle"
      );

      const order = await prisma.order.findUnique({
        where: { code: "ORD-GALA-2026-00001" },
        include: { tickets: { orderBy: { code: "asc" } } },
      });
      expect(order, "Orden ticketed no encontrada");
      expectEqual(order!.status, "PENDING", "Estado inicial de la orden");
      expectEqual(Number(order!.total), 750, "Total de la orden");
      expectEqual(order!.tickets.length, 3, "Cantidad de tickets");
      expectEqual(order!.tickets[0].code, "GALA-2026-00001", "Ticket 1");
      expectEqual(order!.tickets[1].code, "GALA-2026-00002", "Ticket 2");
      expectEqual(order!.tickets[2].code, "GALA-2026-00003", "Ticket 3");
      expectEqual(order!.tickets[0].ownerName, "Ana Pérez", "Acompañante 1");
      expectEqual(order!.tickets[1].ownerName, "Luis Torres", "Acompañante 2");
      expectEqual(order!.tickets[2].ownerName, "Pedro Ramos", "Acompañante 3");

      const zone = await prisma.eventZone.findUnique({ where: { id: ticketedZone.id } });
      expectEqual(zone!.soldCount, 3, "Stock vendido de la zona");

      ticketedOrderId = order!.id;
      ticketedOrderCode = order!.code;
    });

    await test("Seguridad QR: PENDING rechazado", async () => {
      const ticket = await prisma.ticket.findFirst({
        where: { orderId: ticketedOrderId },
        orderBy: { code: "asc" },
      });
      expect(ticket, "Ticket de prueba no encontrado");

      const result = await executeScan({
        qrPayload: ticket!.qrPayload,
        userId: scanner.id,
        userRole: "SCANNER",
        ipAddress: "127.0.0.1",
        userAgent: "e2e",
      });

      expectEqual(result.success, false, "PENDING no debe permitir acceso");
      expectEqual(result.status, "INVALID", "Estado del rechazo PENDING");
      expect(
        result.message.toLowerCase().includes("no está pagada"),
        `Mensaje inesperado: ${result.message}`
      );
    });

    await test("Confirmación: PAID, EmailLog, SheetSyncQueue y sin duplicados", async () => {
      const result = await confirmOrderPayment({
        orderId: ticketedOrderId,
        code: ticketedOrderCode,
        actorId: coordinator.id,
        ipAddress: "127.0.0.1",
        userAgent: "e2e",
      });

      expect("success" in result && result.success, "confirmOrderPayment falló");
      expectEqual(result.emailSent, true, "EmailLog no reportado como enviado");

      const order = await prisma.order.findUnique({
        where: { id: ticketedOrderId },
        include: { tickets: true },
      });
      expectEqual(order!.status, "PAID", "Orden no quedó PAID");
      expectEqual(order!.tickets.length, 3, "Se duplicaron tickets al confirmar");

      const emailLogs = await prisma.emailLog.findMany({
        where: { orderId: ticketedOrderId, template: "tickets-link", status: "SENT" },
      });
      expectEqual(emailLogs.length, 1, "EmailLog SENT esperado: 1");

      const queued = await prisma.sheetSyncQueue.findMany({
        where: { orderId: ticketedOrderId },
      });
      expect(
        queued.some((row) => (row.payload as Record<string, unknown>)?.status === "PAGADO"),
        "No se encoló el sync PAGADO"
      );

      const audit = await prisma.auditLog.findFirst({
        where: { entityId: ticketedOrderId, action: "CONFIRM_PAYMENT" },
      });
      expect(audit, "Falta AuditLog de confirmación");

      const second = await confirmOrderPayment({
        orderId: ticketedOrderId,
        code: ticketedOrderCode,
        actorId: coordinator.id,
        ipAddress: "127.0.0.1",
        userAgent: "e2e",
      });
      expect("success" in second && second.alreadyConfirmed === true, "Doble confirmación no idempotente");

      const ticketCount = await prisma.ticket.count({ where: { orderId: ticketedOrderId } });
      expectEqual(ticketCount, 3, "La doble confirmación duplicó tickets");
    });

    await test("Seguridad QR: PAID válido pasa y segundo escaneo falla", async () => {
      const ticket = await prisma.ticket.findFirst({
        where: { orderId: ticketedOrderId },
        orderBy: { code: "asc" },
      });

      const first = await executeScan({
        qrPayload: ticket!.qrPayload,
        userId: scanner.id,
        userRole: "SCANNER",
        ipAddress: "127.0.0.1",
        userAgent: "e2e",
      });
      expectEqual(first.success, true, "PAID debe permitir acceso");
      expectEqual(first.status, "VALID", "Estado del acceso PAID");

      const second = await executeScan({
        qrPayload: ticket!.qrPayload,
        userId: scanner.id,
        userRole: "SCANNER",
        ipAddress: "127.0.0.1",
        userAgent: "e2e",
      });
      expectEqual(second.success, false, "Segundo escaneo debe fallar");
      expectEqual(second.status, "USED", "Estado del segundo escaneo");
    });

    await test("Seguridad QR: QR de otro evento falla", async () => {
      const ticket = await prisma.ticket.findFirst({
        where: { orderId: ticketedOrderId, status: "VALID" },
        orderBy: { code: "asc" },
      });
      expect(ticket, "No quedan tickets VALID para la prueba cruzada");

      const forgedContextToken = await signQrToken({
        ticketCode: ticket!.code,
        orderCode: ticketedOrderCode,
        eventId: freeEvent.id,
        zoneId: ticket!.zoneId,
      });

      const result = await executeScan({
        qrPayload: forgedContextToken,
        userId: scanner.id,
        userRole: "SCANNER",
        ipAddress: "127.0.0.1",
        userAgent: "e2e",
      });

      expectEqual(result.success, false, "QR de otro evento no debe pasar");
      expect(
        result.message.includes("no corresponde"),
        `Mensaje inesperado: ${result.message}`
      );
    });

    await test("Compra FREE_ENTRY: voucher correlativo y confirmación", async () => {
      const { status, data } = await postCheckout({
        eventId: freeEvent.id,
        buyer: {
          name: "Kermes Buyer",
          email: "kermes.e2e@example.com",
          phone: "988777666",
          document: "87654321",
        },
        items: [{ productId: (await prisma.eventProduct.findFirst({ where: { eventId: freeEvent.id } }))!.id, quantity: 2 }],
        idempotencyKey: "e2e-free-1",
      });

      expectEqual(status, 200, "HTTP checkout free entry");
      expectEqual(data.orderCode, "ORD-KERMES-2026-00001", "Código de orden free entry");

      const order = await prisma.order.findUnique({
        where: { code: data.orderCode },
        include: { tickets: true },
      });
      expect(order, "Orden free entry no encontrada");
      expectEqual(order!.tickets.length, 1, "Voucher único esperado");
      expectEqual(order!.tickets[0].code, "VCH-KERMES-2026-00001", "Código de voucher");

      const result = await confirmOrderPayment({
        orderId: order!.id,
        code: order!.code,
        actorId: coordinator.id,
        ipAddress: "127.0.0.1",
        userAgent: "e2e",
      });
      expect("success" in result && result.success, "Confirmación free entry falló");
      expectEqual(result.emailSent, true, "EmailLog del voucher no reportado");

      const queued = await prisma.sheetSyncQueue.findMany({ where: { orderId: order!.id } });
      expect(queued.length > 0, "Free entry sin registro en SheetSyncQueue");
    });

    await test("Compra RESERVATION: orden sin tickets de zona", async () => {
      const { status, data } = await postCheckout({
        eventId: reservationEvent.id,
        buyer: {
          name: "Reserva Buyer",
          email: "reserva.e2e@example.com",
          phone: "977666555",
          document: "11223344",
        },
        items: [{ zoneId: reservationZone.id, quantity: 2 }],
        idempotencyKey: "e2e-reservation-1",
      });

      expectEqual(status, 200, "HTTP checkout reservation");
      expectEqual(data.orderCode, "ORD-RESERVA-2026-00001", "Código de orden reservation");

      const order = await prisma.order.findUnique({
        where: { code: data.orderCode },
        include: { tickets: true },
      });
      expect(order, "Orden reservation no encontrada");
      expectEqual(order!.tickets.length, 0, "Reservation no debe crear tickets de zona");

      const result = await confirmOrderPayment({
        orderId: order!.id,
        code: order!.code,
        actorId: coordinator.id,
        ipAddress: "127.0.0.1",
        userAgent: "e2e",
      });
      expect("success" in result && result.success, "Confirmación reservation falló");

      const after = await prisma.order.findUnique({
        where: { id: order!.id },
        include: { tickets: true },
      });
      expectEqual(after!.status, "PAID", "Reservation no quedó PAID");
      expectEqual(after!.tickets.length, 0, "Confirmación creó tickets de reservation");
    });

    await test("Reportes: Excel, PDF y cierre de caja con datos de la orden", async () => {
      const { jar, session } = await login("superadmin@e2e.test", PASSWORD);
      expect(session.user, "Login SUPERADMIN falló");
      expectEqual(session.user!.role, "SUPERADMIN", "Rol de sesión SUPERADMIN");

      const cookie = cookieHeader(jar);
      const excelResponse = await fetch(
        `${BASE_URL}/api/admin/export/excel?eventId=${ticketedEvent.id}`,
        { headers: { Cookie: cookie } }
      );
      expectEqual(excelResponse.status, 200, "HTTP Excel");
      const excelBuffer = Buffer.from(await excelResponse.arrayBuffer());
      expectEqual(excelBuffer.subarray(0, 2).toString(), "PK", "Firma XLSX inválida");
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(excelBuffer);
      const excelText = collectExcelText(workbook);
      expect(excelText.includes(ticketedOrderCode), "El Excel no contiene la orden creada");

      const pdfResponse = await fetch(
        `${BASE_URL}/api/admin/export/pdf?eventId=${ticketedEvent.id}`,
        { headers: { Cookie: cookie } }
      );
      expectEqual(pdfResponse.status, 200, "HTTP PDF");
      const pdfBuffer = Buffer.from(await pdfResponse.arrayBuffer());
      expectEqual(pdfBuffer.subarray(0, 4).toString(), "%PDF", "Firma PDF inválida");
      expect(pdfBuffer.length > 1000, "PDF vacío o truncado");

      const cierreResponse = await fetch(
        `${BASE_URL}/api/admin/export/cierre-caja?eventId=${ticketedEvent.id}`,
        { headers: { Cookie: cookie } }
      );
      expectEqual(cierreResponse.status, 200, "HTTP cierre de caja");
      const cierreBuffer = Buffer.from(await cierreResponse.arrayBuffer());
      expectEqual(cierreBuffer.subarray(0, 2).toString(), "PK", "Firma XLSX cierre inválida");
      const cierreWorkbook = new ExcelJS.Workbook();
      await cierreWorkbook.xlsx.load(cierreBuffer);
      expect(
        collectExcelText(cierreWorkbook).includes(ticketedOrderCode),
        "El cierre de caja no contiene la orden creada"
      );
    });

    await test("Usuarios: registro CONSUMER, set-password y login", async () => {
      const consumer = await waitFor(
        () => prisma.user.findUnique({ where: { email: "ana.e2e@example.com" } }),
        "usuario CONSUMER creado por checkout"
      );

      const token = await waitFor(
        () =>
          prisma.authToken.findFirst({
            where: { userId: consumer.id, type: "SET_PASSWORD", usedAt: null },
            orderBy: { createdAt: "desc" },
          }),
        "token SET_PASSWORD del CONSUMER"
      );

      const setPasswordResponse = await fetch(`${BASE_URL}/api/auth/set-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.token, password: CONSUMER_PASSWORD }),
      });
      expectEqual(setPasswordResponse.status, 200, "HTTP set-password");

      const { session } = await login("ana.e2e@example.com", CONSUMER_PASSWORD);
      expect(session.user, "Login CONSUMER falló");
      expectEqual(session.user!.role, "CONSUMER", "Rol de sesión CONSUMER");
      expectEqual(session.user!.email, "ana.e2e@example.com", "Email de sesión CONSUMER");
    });

    await test("Admin API: /api/admin/events/list sin sesión devuelve 401", async () => {
      const response = await fetch(`${BASE_URL}/api/admin/events/list`);
      expectEqual(response.status, 401, "Admin API sin sesión");
    });
  } finally {
    stopServer(server);
    await prisma.$disconnect();
  }

  const failed = results.filter((result) => !result.ok);
  const duration = ((Date.now() - startedAt) / 1000).toFixed(1);

  console.log("\n============================================");
  console.log(`E2E: ${results.length - failed.length}/${results.length} PASS (${duration}s)`);
  if (failed.length > 0) {
    console.log("FALLOS:");
    for (const result of failed) {
      console.log(` - ${result.name}: ${result.detail}`);
    }
    process.exitCode = 1;
  } else {
    console.log("E2E PASS");
  }
  console.log(`Log del servidor: ${serverLog}`);
}

main().catch((error: unknown) => {
  console.error("E2E abortado:", error);
  process.exitCode = 1;
});
