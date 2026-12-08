// lib/event-capacity.ts
// ============================================================
// Ampliación de aforo: además de subir `Event.maxCapacity`, reparte las
// entradas nuevas entre las zonas activas. Sin esto, la página pública
// seguiría marcando el evento como agotado porque el checkout valida el
// aforo real de cada zona (`capacity - soldCount`).
// ============================================================

export type ZoneCapacityIncrease = {
  zoneId: string;
  zoneName: string;
  added: number;
};

/**
 * Reparte `addedCapacity` entre las zonas activas que ya están llenas (o entre
 * todas si ninguna lo está). El reparto es lo más parejo posible y la suma de
 * los incrementos siempre equivale a `addedCapacity` (cuando hay zonas).
 */
export async function distributeCapacityToZones(
  tx: any,
  eventId: string,
  addedCapacity: number
): Promise<ZoneCapacityIncrease[]> {
  if (!Number.isFinite(addedCapacity) || addedCapacity <= 0) return [];

  const zones = await tx.eventZone.findMany({
    where: { eventId, isActive: true },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, capacity: true, soldCount: true },
  });

  if (zones.length === 0) return [];

  const fullZones = zones.filter(
    (zone: { capacity: number; soldCount: number }) =>
      (zone.capacity || 0) <= (zone.soldCount || 0)
  );
  const targets = fullZones.length > 0 ? fullZones : zones;
  const base = Math.floor(addedCapacity / targets.length);
  let remainder = addedCapacity % targets.length;

  const increases: ZoneCapacityIncrease[] = [];
  for (const zone of targets) {
    const extra = base + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder -= 1;
    if (extra <= 0) continue;

    await tx.eventZone.update({
      where: { id: zone.id },
      data: { capacity: { increment: extra } },
    });

    increases.push({
      zoneId: zone.id,
      zoneName: zone.name,
      added: extra,
    });
  }

  return increases;
}
