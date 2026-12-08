// lib/order-items.ts
// ============================================================
// Presentación de los ítems de una orden en las pantallas de
// escaneo (Seguridad y Mozos).
//
// Regla de nombre: el nombre personalizado del evento
// (EventProduct.customName) SIEMPRE gana sobre el nombre del
// catálogo global (CatalogItem.name). Así el personal ve lo
// mismo que vendió el checkout.
// ============================================================

export type OrderItemForDisplay = {
  id: string;
  quantity: number;
  type: string;
  deliveredQuantity?: number | null;
  zone?: { name?: string | null } | null;
  product?: {
    customName?: string | null;
    catalogItem?: { name?: string | null } | null;
  } | null;
};

export type OrderItemView = {
  id: string;
  quantity: number;
  deliveredQuantity: number;
  pendingQuantity: number;
  type: string;
  name: string;
};

/** Nombre legible del ítem: entrada por zona o producto del evento. */
export function resolveOrderItemName(item: OrderItemForDisplay): string {
  if (item.type === "TICKET") {
    const zoneName = item.zone?.name?.trim();
    return `Entrada: ${zoneName || "General"}`;
  }

  const customName = item.product?.customName?.trim();
  if (customName) return customName;

  const catalogName = item.product?.catalogItem?.name?.trim();
  return catalogName || "Producto sin nombre";
}

/** Proyección lista para renderizar en la pantalla del escáner. */
export function mapOrderItemsForDisplay(
  items: OrderItemForDisplay[] | null | undefined
): OrderItemView[] {
  return (items ?? []).map((item) => {
    const delivered = item.deliveredQuantity ?? 0;
    return {
      id: item.id,
      quantity: item.quantity,
      deliveredQuantity: delivered,
      pendingQuantity: Math.max(0, item.quantity - delivered),
      type: item.type,
      name: resolveOrderItemName(item),
    };
  });
}
