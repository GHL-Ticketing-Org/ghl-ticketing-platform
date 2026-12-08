// scripts/verify-order-items.ts
// ============================================================
// AUDITORÍA DE DATOS (SOLO LECTURA)
//
// Verifica que los tickets estén vinculados a una orden con ítems
// y que el total de la orden coincida con la suma de sus ítems.
//
// Uso:
//   npx tsx scripts/verify-order-items.ts            # resumen general
//   npx tsx scripts/verify-order-items.ts ORD-...    # detalle de una orden
//
// NUNCA escribe en la base de datos.
// ============================================================

import { PrismaClient } from "@prisma/client";
import { resolveOrderItemName } from "../lib/order-items";

const prisma = new PrismaClient();

function money(value: unknown) {
  return Number(value ?? 0).toFixed(2);
}

async function printOrderDetail(code: string) {
  const order = await prisma.order.findUnique({
    where: { code },
    include: {
      event: { select: { title: true } },
      tickets: { select: { code: true, status: true, zone: { select: { name: true } } } },
      items: {
        include: {
          zone: { select: { name: true } },
          product: { include: { catalogItem: { select: { name: true } } } },
        },
      },
    },
  });

  if (!order) {
    console.log(`\n❌ No existe la orden ${code}`);
    return false;
  }

  console.log(`\n📦 Orden ${order.code} · ${order.event.title}`);
  console.log(
    `   Cliente: ${order.buyerName} · Estado: ${order.status} · Total: S/ ${money(
      order.total
    )} · Pagado: S/ ${money(order.amountPaid)}`
  );
  console.log(`   Tickets vinculados: ${order.tickets.length}`);

  if (order.items.length === 0) {
    console.log("   ❌ LA ORDEN NO TIENE ÍTEMS (revisar checkout).");
    return false;
  }

  console.log("   Ítems:");
  for (const item of order.items) {
    console.log(
      `   - ${item.quantity}x ${resolveOrderItemName(item)} · S/ ${money(
        item.subtotal
      )} · entregado: ${item.deliveredQuantity}`
    );
  }

  const itemsTotal = order.items.reduce((acc, item) => acc + Number(item.subtotal), 0);
  if (Math.abs(Number(order.total) - itemsTotal) > 0.01) {
    console.log(
      `   ⚠️ Total de la orden (S/ ${money(order.total)}) ≠ suma de ítems (S/ ${money(
        itemsTotal
      )})`
    );
    return false;
  }

  console.log("   ✅ Total coherente con los ítems.");
  return true;
}

async function main() {
  const codeArg = process.argv[2]?.trim();

  const [orders, orderItems, tickets, ordersWithoutItems, ticketsWithoutItems] =
    await Promise.all([
      prisma.order.count(),
      prisma.orderItem.count(),
      prisma.ticket.count(),
      prisma.order.count({ where: { items: { none: {} } } }),
      prisma.ticket.count({ where: { order: { items: { none: {} } } } }),
    ]);

  console.log("🔎 Auditoría de vínculos Ticket → Order → OrderItem");
  console.log(`   Órdenes: ${orders}`);
  console.log(`   Ítems de orden: ${orderItems}`);
  console.log(`   Tickets: ${tickets}`);
  console.log(`   Órdenes sin ítems: ${ordersWithoutItems}`);
  console.log(`   Tickets cuya orden no tiene ítems: ${ticketsWithoutItems}`);

  const mismatchedTotals = await prisma.$queryRaw<
    { code: string; total: number; itemsTotal: number }[]
  >`
    SELECT o.code,
           o.total::float8 AS total,
           COALESCE(SUM(oi.subtotal), 0)::float8 AS "itemsTotal"
    FROM orders o
    LEFT JOIN order_items oi ON oi."orderId" = o.id
    GROUP BY o.id
    HAVING ABS(o.total - COALESCE(SUM(oi.subtotal), 0)) > 0.01
    ORDER BY o."createdAt" DESC
    LIMIT 20
  `;

  console.log(`   Órdenes con total inconsistente: ${mismatchedTotals.length}`);
  for (const row of mismatchedTotals) {
    console.log(
      `   ⚠️ ${row.code}: total S/ ${money(row.total)} vs ítems S/ ${money(
        row.itemsTotal
      )}`
    );
  }

  let sampleOk = true;
  if (codeArg) {
    sampleOk = await printOrderDetail(codeArg);
  } else {
    const sample = await prisma.order.findFirst({
      orderBy: { createdAt: "desc" },
      select: { code: true },
    });
    if (sample) {
      sampleOk = await printOrderDetail(sample.code);
    } else {
      console.log("\n(No hay órdenes para mostrar como muestra).");
    }
  }

  const hasIssues =
    ordersWithoutItems > 0 ||
    ticketsWithoutItems > 0 ||
    mismatchedTotals.length > 0 ||
    !sampleOk;

  if (hasIssues) {
    console.log("\n❌ Se encontraron inconsistencias. Revisar checkout/relaciones.");
    process.exitCode = 1;
  } else {
    console.log("\n✅ Todos los vínculos Ticket → Order → OrderItem son coherentes.");
  }
}

main()
  .catch((error) => {
    console.error("Error en la auditoría:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
