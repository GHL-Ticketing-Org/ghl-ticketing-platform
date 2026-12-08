// app/api/events/[slug]/availability/route.ts
// Endpoint público y ligero para que la página del evento detecte en
// tiempo real cuándo se agota o cuándo el admin amplía el aforo y lo
// reactiva, sin recargar manualmente el navegador.
export const dynamic = "force-dynamic";
export const revalidate = 0;

import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

const NO_STORE = {
  "Cache-Control": "no-store, no-cache, must-revalidate, max-age=0",
};

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;

  const event = await prisma.event.findUnique({
    where: { slug },
    select: {
      status: true,
      accessModel: true,
      zones: {
        where: { isActive: true },
        select: { capacity: true, soldCount: true },
      },
      products: {
        where: { isActive: true },
        select: {
          stock: true,
          section: true,
          catalogItem: { select: { category: true } },
        },
      },
      inventories: {
        select: { category: true, stock: true },
      },
    },
  });

  if (!event) {
    return NextResponse.json(
      { error: "Evento no encontrado." },
      { status: 404, headers: NO_STORE }
    );
  }

  const productAvailability = (product: {
    stock: number | null;
    section: string | null;
    catalogItem?: { category: string | null } | null;
  }): number => {
    const categoryKey = product.section || product.catalogItem?.category || "";
    const categoryStock =
      event.inventories.find((inv) => inv.category === categoryKey)?.stock ??
      null;
    const stocks = [product.stock, categoryStock].filter(
      (value): value is number => value !== null && value !== undefined
    );
    return stocks.length > 0 ? Math.max(Math.min(...stocks), 0) : Number.MAX_SAFE_INTEGER;
  };

  const inventorySoldOut = (() => {
    if (event.accessModel === "FREE_ENTRY") {
      return (
        event.products.length > 0 &&
        event.products.every((product) => productAvailability(product) <= 0)
      );
    }

    return (
      event.zones.length > 0 &&
      event.zones.every((zone) => (zone.capacity || 0) <= (zone.soldCount || 0))
    );
  })();

  const available =
    event.accessModel === "FREE_ENTRY"
      ? event.products.reduce(
          (sum, product) => {
            const stock = productAvailability(product);
            return sum + (stock === Number.MAX_SAFE_INTEGER ? 0 : stock);
          },
          0
        )
      : event.zones.reduce(
          (sum, zone) =>
            sum + Math.max((zone.capacity || 0) - (zone.soldCount || 0), 0),
          0
        );

  return NextResponse.json(
    {
      status: event.status,
      isSoldOut: event.status === "SOLD_OUT" || inventorySoldOut,
      available,
    },
    { headers: NO_STORE }
  );
}
