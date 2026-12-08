// app/admin/eventos/[id]/page.tsx
import { prisma } from "@/lib/prisma";
import { notFound } from "next/navigation";
import EventForm, {
  type EventFormInitialData,
  type EventFormZone,
} from "@/components/admin/EventForm";
import MaintenanceModeToggle from "@/components/admin/MaintenanceModeToggle";

export const dynamic = "force-dynamic";

export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const event = await prisma.event.findUnique({
    where: { id },
    include: {
      zones: { where: { isActive: true }, orderBy: { order: "asc" } },
      products: {
        where: { isActive: true },
        include: { catalogItem: true },
      },
      inventories: true,
      venue: true,
    },
  });

  if (!event) notFound();

  const [statusGroups, revenueAgg, ticketCount, soldAgg] = await Promise.all([
    prisma.order.groupBy({
      by: ["status"],
      where: { eventId: id },
      _count: { _all: true },
    }),
    prisma.order.aggregate({
      where: {
        eventId: id,
        status: { in: ["PAID", "PENDING_BALANCE"] },
      },
      _sum: { amountPaid: true },
    }),
    prisma.ticket.count({ where: { order: { eventId: id } } }),
    prisma.eventZone.aggregate({
      where: { eventId: id },
      _sum: { soldCount: true },
    }),
  ]);

  const byStatus: Record<string, number> = {};
  let totalOrders = 0;
  statusGroups.forEach((group) => {
    byStatus[group.status] = group._count._all;
    totalOrders += group._count._all;
  });

  const soldTickets = soldAgg._sum.soldCount ?? 0;

  const zones: EventFormZone[] = event.zones.map((zone) => {
    const prices =
      zone.prices && typeof zone.prices === "object" && !Array.isArray(zone.prices)
        ? Object.entries(zone.prices as Record<string, number>).map(
            ([label, price]) => ({ label, price: String(price) })
          )
        : null;

    const includedItems = Array.isArray(zone.includedItems)
      ? (zone.includedItems as { name: string; description: string }[])
      : null;

    return {
      id: zone.id,
      name: zone.name,
      description: zone.description,
      price: Number(zone.price),
      capacity: zone.capacity,
      soldCount: zone.soldCount,
      type: zone.type,
      prices,
      presalePrice: zone.presalePrice ? Number(zone.presalePrice) : "",
      presaleEndsAt: zone.presaleEndsAt ? zone.presaleEndsAt.toISOString() : "",
      isCollaboratorOnly: zone.isCollaboratorOnly,
      collaboratorPrice: zone.collaboratorPrice
        ? Number(zone.collaboratorPrice)
        : "",
      includedItems,
    };
  });

  const initialData: EventFormInitialData = {
    id: event.id,
    title: event.title,
    slug: event.slug,
    prefix: event.prefix,
    collaboratorCode: event.collaboratorCode,
    hasCollaboratorCode: event.hasCollaboratorCode,
    discountCode: event.discountCode,
    hasPublicDiscountCode: event.hasPublicDiscountCode,
    discountType: event.discountType,
    discountValue: event.discountValue ? Number(event.discountValue) : null,
    discountAppliesTo: event.discountAppliesTo,
    description: event.description,
    type: event.type,
    accessModel: event.accessModel,
    status: event.status,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt.toISOString(),
    isRecurring: event.isRecurring,
    recurringDays: event.recurringDays,
    startTime: event.startTime,
    endTime: event.endTime,
    maxCapacity: event.maxCapacity,
    soldTickets,
    venueId: event.venueId,
    venueName: event.venue?.name ?? null,
    bannerImage: event.bannerImage,
    posterImage: event.posterImage,
    seatingMapImage: event.seatingMapImage,
    artists: event.artists,
    showTime: event.showTime,
    doorsOpen: event.doorsOpen,
    locationDetails: event.locationDetails,
    rulesText: event.rulesText,
    paymentInfo: event.paymentInfo,
    termsText: event.termsText,
    termsAndConditions: event.termsAndConditions,
    badge: event.badge,
    earlyPassInfo: event.earlyPassInfo,
    earlyPassPrice: event.earlyPassPrice,
    organizerInfo: event.organizerInfo,
    allowFullPayment: event.allowFullPayment,
    allowCustomPayment: event.allowCustomPayment,
    minCustomPaymentPercent: event.minCustomPaymentPercent,
    allowSplitPayment: event.allowSplitPayment,
    allowPayAtEvent: event.allowPayAtEvent,
    requireSecurityScan: event.requireSecurityScan,
    requireAccountingValidation: event.requireAccountingValidation,
    customCategories: event.customCategories ?? [],
    categoryLabels:
      event.categoryLabels &&
      typeof event.categoryLabels === "object" &&
      !Array.isArray(event.categoryLabels)
        ? (event.categoryLabels as Record<string, string>)
        : {},
    zones,
    products: event.products.map((product) => ({
      catalogItemId: product.catalogItemId,
      customPrice: Number(product.customPrice),
      collaboratorPrice: product.collaboratorPrice
        ? Number(product.collaboratorPrice)
        : null,
      stock: product.stock,
      section: product.section,
      customName: product.customName,
      customDescription: product.customDescription,
      catalogName: product.catalogItem.name,
      catalogDescription: product.catalogItem.description,
    })),
    inventories: event.inventories.map((item) => ({
      category: item.category,
      stock: item.stock,
    })),
  };

  return (
    <>
      <div className="mx-auto w-full max-w-5xl px-6 pt-6 md:px-10 md:pt-10">
        {event.isMaintenanceMode && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-bold uppercase tracking-wider text-amber-700">
            <span>Modo Mantenimiento Activo</span>
          </div>
        )}
        <MaintenanceModeToggle
          eventId={event.id}
          initialValue={event.isMaintenanceMode}
        />
      </div>

      <EventForm
        mode="edit"
        initialData={initialData}
        reservationSummary={{
          totalOrders,
          byStatus,
          revenue: Number(revenueAgg._sum.amountPaid ?? 0),
          tickets: ticketCount,
          attendees: ticketCount,
        }}
      />
    </>
  );
}
