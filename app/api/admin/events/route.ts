// app/api/admin/events/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { syncEvento, syncAuditoria, formatPeruTs } from "@/lib/google-sheets";
import { getAuditActor, getRequestAuditMeta } from "@/lib/audit-actor";
import { runAfterResponse } from "@/lib/after-response";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import { normalizePrefix } from "@/lib/codes";
import { slugify } from "@/lib/slugify";
import { parsePeruDateTime } from "@/lib/dates";
import { distributeCapacityToZones } from "@/lib/event-capacity";

const VALID_STATUSES = new Set([
  "DRAFT",
  "PUBLISHED",
  "SOLD_OUT",
  "FINISHED",
  "CANCELLED",
]);

async function guardSuperadmin() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }
  try {
    await requireRole("SUPERADMIN");
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "No autorizado. Se requiere rol SUPERADMIN." },
        { status: 403 }
      );
    }
    throw error;
  }
  return null;
}

function parseDate(value: unknown): Date | null {
  return parsePeruDateTime(value);
}

function parseOptionalNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function parseOptionalDate(value: unknown): Date | null {
  return parsePeruDateTime(value);
}

/** Código de colaborador: texto limpio o null si se deja vacío. */
function normalizeCollaboratorCode(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const code = String(value).trim();
  return code.length > 0 ? code : null;
}

type NormalizedDiscount = {
  discountCode: string | null;
  discountType: "PERCENTAGE" | "FIXED" | null;
  discountValue: number | null;
  discountAppliesTo: "TICKETS" | "ITEMS" | "BOTH";
};

/**
 * Normaliza y valida el código de descuento público del evento.
 * Sin código se limpian todos los campos para no dejar descuentos fantasma.
 */
function normalizeDiscount(body: any): {
  data: NormalizedDiscount;
  error?: string;
} {
  const empty: NormalizedDiscount = {
    discountCode: null,
    discountType: null,
    discountValue: null,
    discountAppliesTo: "BOTH",
  };

  // Si el administrador desactivó el código público, no se guarda ningún
  // descuento aunque el payload traiga valores antiguos.
  if (body?.hasPublicDiscountCode !== true) return { data: empty };

  const code = normalizeCollaboratorCode(body?.discountCode);
  if (!code) return { data: empty };

  const rawType = String(body?.discountType ?? "").toUpperCase();
  if (rawType !== "PERCENTAGE" && rawType !== "FIXED") {
    return {
      data: empty,
      error: "Selecciona el tipo de descuento (porcentaje o monto fijo).",
    };
  }

  const value = Number(body?.discountValue);
  if (!Number.isFinite(value) || value <= 0) {
    return { data: empty, error: "El valor del descuento debe ser mayor a 0." };
  }
  if (rawType === "PERCENTAGE" && value > 100) {
    return {
      data: empty,
      error: "El porcentaje de descuento no puede superar el 100%.",
    };
  }

  const rawAppliesTo = String(body?.discountAppliesTo ?? "BOTH").toUpperCase();
  const discountAppliesTo: NormalizedDiscount["discountAppliesTo"] =
    rawAppliesTo === "TICKETS" || rawAppliesTo === "ITEMS"
      ? rawAppliesTo
      : "BOTH";

  return {
    data: {
      discountCode: code,
      discountType: rawType,
      discountValue: value,
      discountAppliesTo,
    },
  };
}

/** Snapshot legible del evento para las columnas Valor Anterior/Nuevo. */
function eventAuditSnapshot(event: {
  id: string;
  title: string;
  slug: string;
  prefix?: string | null;
  status: string;
  accessModel: string;
  type: string;
  startsAt: Date;
  endsAt: Date;
  maxCapacity: number;
  requireSecurityScan?: boolean | null;
  requireAccountingValidation?: boolean | null;
  hasCollaboratorCode?: boolean | null;
  hasPublicDiscountCode?: boolean | null;
}) {
  return {
    id: event.id,
    title: event.title,
    slug: event.slug,
    prefix: event.prefix ?? null,
    status: event.status,
    accessModel: event.accessModel,
    type: event.type,
    startsAt: formatPeruTs(event.startsAt),
    endsAt: formatPeruTs(event.endsAt),
    maxCapacity: event.maxCapacity,
    requireSecurityScan: event.requireSecurityScan !== false,
    requireAccountingValidation:
      event.requireAccountingValidation !== false,
    hasCollaboratorCode: event.hasCollaboratorCode === true,
    hasPublicDiscountCode: event.hasPublicDiscountCode === true,
  };
}

/** Normaliza el payload de zonas que envía el formulario de eventos. */
function normalizeZones(zones: unknown) {
  if (!Array.isArray(zones)) return [];

  return zones.map((zone: any, index: number) => ({
    id: typeof zone.id === "string" && zone.id.length > 0 ? zone.id : undefined,
    name: String(zone.name ?? "").trim(),
    description: zone.description ? String(zone.description) : null,
    price: Number(zone.price) || 0,
    capacity: parseInt(String(zone.capacity), 10) || 0,
    type: zone.type || "ZONA",
    order: index,
    prices: zone.prices && Object.keys(zone.prices).length > 0 ? zone.prices : null,
    presalePrice: parseOptionalNumber(zone.presalePrice),
    presaleEndsAt: parseOptionalDate(zone.presaleEndsAt),
    isCollaboratorOnly: zone.isCollaboratorOnly === true,
    collaboratorPrice: parseOptionalNumber(zone.collaboratorPrice),
    includedItems: Array.isArray(zone.includedItems) ? zone.includedItems : null,
  }));
}

/** Normaliza los productos seleccionados para el evento. */
function normalizeProducts(products: unknown) {
  if (!Array.isArray(products)) return [];
  return products
    .filter((product: any) => product?.catalogItemId)
    .map((product: any) => {
      const rawStock = product?.stock;
      const stock =
        rawStock === null || rawStock === undefined || rawStock === ""
          ? null
          : Math.max(parseInt(String(rawStock), 10) || 0, 0);
      return {
        catalogItemId: String(product.catalogItemId),
        customPrice: Number(product.customPrice) || 0,
        collaboratorPrice: parseOptionalNumber(product.collaboratorPrice),
        stock,
        section: product.section ? String(product.section).trim() : null,
        customName: product.customName
          ? String(product.customName).trim() || null
          : null,
        customDescription: product.customDescription
          ? String(product.customDescription).trim() || null
          : null,
      };
    });
}

/** Categorías propias del evento (se conservan aunque no tengan productos). */
function normalizeCustomCategories(value: unknown) {
  if (!Array.isArray(value)) return [] as string[];

  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of value) {
    const clean = String(item ?? "")
      .trim()
      .replace(/\s+/g, " ");
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    result.push(clean);
  }

  return result;
}

/** Etiquetas personalizadas para categorías del sistema o propias. */
function normalizeCategoryLabels(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {} as Record<string, string>;
  }

  const entries = Object.entries(value as Record<string, unknown>)
    .map(([key, label]) => [
      String(key).trim(),
      String(label ?? "").trim(),
    ] as const)
    .filter(([key, label]) => key !== "" && label !== "");

  return Object.fromEntries(entries);
}

/** Normaliza el inventario por categoría/estación del evento. */
function normalizeInventory(inventory: unknown) {
  if (!Array.isArray(inventory)) return [];
  return inventory
    .filter(
      (item: any) =>
        item?.category !== undefined &&
        item?.category !== null &&
        String(item.category).trim() !== "" &&
        item?.stock !== null &&
        item?.stock !== undefined &&
        String(item.stock).trim() !== ""
    )
    .map((item: any) => ({
      category: String(item.category).trim(),
      stock: Math.max(parseInt(String(item.stock), 10) || 0, 0),
    }))
    .filter((item) => item.category !== "");
}

/** Normaliza las reglas de pago y acceso del evento. */
function normalizePaymentRules(body: any) {
  const allowFullPayment = body?.allowFullPayment !== false;
  const allowCustomPayment = body?.allowCustomPayment !== false;
  const allowSplitPayment = body?.allowSplitPayment === true;
  const allowPayAtEvent = body?.allowPayAtEvent === true;
  const requireSecurityScan = body?.requireSecurityScan !== false;
  const requireAccountingValidation =
    body?.requireAccountingValidation !== false;
  const parsedPercent = parseInt(String(body?.minCustomPaymentPercent ?? 20), 10);
  const minCustomPaymentPercent = Number.isFinite(parsedPercent)
    ? Math.min(Math.max(parsedPercent, 1), 100)
    : 20;

  return {
    allowFullPayment,
    allowCustomPayment,
    allowSplitPayment,
    allowPayAtEvent,
    requireSecurityScan,
    requireAccountingValidation,
    minCustomPaymentPercent,
    hasAnyPaymentOption:
      allowFullPayment ||
      allowCustomPayment ||
      allowSplitPayment ||
      allowPayAtEvent,
  };
}

export async function POST(req: Request) {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  try {
    const body = await req.json();

    const {
      title,
      description,
      type,
      accessModel,
      startsAt,
      endsAt,
      maxCapacity,
      venueId,
      posterImage,
      bannerImage,
      seatingMapImage,
      prefix,
      collaboratorCode,
      zones,
      products,
      inventory,
      artists,
      showTime,
      doorsOpen,
      locationDetails,
      rulesText,
      paymentInfo,
      termsText,
      termsAndConditions,
      badge,
      earlyPassInfo,
      earlyPassPrice,
      organizerInfo,
      isRecurring,
      recurringDays,
      startTime,
      endTime,
      status,
      customCategories,
      categoryLabels,
    } = body;

    const rawSlug = String(body.slug ?? "").trim();
    const slug = slugify(rawSlug) || slugify(String(title ?? ""));

    // Validaciones básicas
    if (!title || !slug || !startsAt || !endsAt || !maxCapacity) {
      return NextResponse.json(
        { error: "Faltan campos obligatorios." },
        { status: 400 }
      );
    }

    if (!bannerImage) {
      return NextResponse.json(
        { error: "El Banner Horizontal es obligatorio." },
        { status: 400 }
      );
    }

    if (!Array.isArray(zones) || !Array.isArray(products)) {
      return NextResponse.json(
        { error: "Deben enviarse zones y products como arreglos." },
        { status: 400 }
      );
    }

    const paymentRules = normalizePaymentRules(body);
    if (!paymentRules.hasAnyPaymentOption) {
      return NextResponse.json(
        { error: "Habilita al menos una forma de pago para el evento." },
        { status: 400 }
      );
    }

    const discount = normalizeDiscount(body);
    if (discount.error) {
      return NextResponse.json({ error: discount.error }, { status: 400 });
    }

    const startDate = parseDate(startsAt);
    const endDate = parseDate(endsAt);
    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: "Las fechas del evento no son válidas." },
        { status: 400 }
      );
    }

    // Validar que el slug no exista ya
    const existingEvent = await prisma.event.findUnique({ where: { slug } });
    if (existingEvent) {
      return NextResponse.json(
        { error: "El slug ya está en uso. Elige otro." },
        { status: 400 }
      );
    }

    const normalizedZones = normalizeZones(zones);
    const normalizedProducts = normalizeProducts(products);
    const normalizedInventory = normalizeInventory(inventory);
    const normalizedCustomCategories = normalizeCustomCategories(customCategories);
    const normalizedCategoryLabels = normalizeCategoryLabels(categoryLabels);

    const newEvent = await prisma.event.create({
      data: {
        title,
        slug,
        prefix: normalizePrefix(prefix),
        hasCollaboratorCode: body?.hasCollaboratorCode === true,
        collaboratorCode:
          body?.hasCollaboratorCode === true
            ? normalizeCollaboratorCode(collaboratorCode)
            : null,
        hasPublicDiscountCode: body?.hasPublicDiscountCode === true,
        ...discount.data,
        description,
        type,
        accessModel: accessModel || "TICKETED",
        allowFullPayment: paymentRules.allowFullPayment,
        allowCustomPayment: paymentRules.allowCustomPayment,
        minCustomPaymentPercent: paymentRules.minCustomPaymentPercent,
        allowSplitPayment: paymentRules.allowSplitPayment,
        allowPayAtEvent: paymentRules.allowPayAtEvent,
        requireSecurityScan: paymentRules.requireSecurityScan,
        requireAccountingValidation:
          paymentRules.requireAccountingValidation,
        startsAt: startDate,
        endsAt: endDate,
        isRecurring: Boolean(isRecurring),
        recurringDays: isRecurring ? recurringDays || null : null,
        startTime: isRecurring ? startTime || null : null,
        endTime: isRecurring ? endTime || null : null,
        maxCapacity: parseInt(String(maxCapacity), 10),
        venueId: venueId || null,
        posterImage: posterImage || null,
        bannerImage,
        seatingMapImage: seatingMapImage || null,

        // Campos informativos
        artists: artists || null,
        showTime: showTime || null,
        doorsOpen: doorsOpen || null,
        locationDetails: locationDetails || null,
        rulesText: rulesText || null,
        paymentInfo: paymentInfo || null,
        termsText: termsText || null,
        termsAndConditions: termsAndConditions || null,
        badge: badge || null,

        // Categorías propias y etiquetas personalizadas del evento.
        customCategories: normalizedCustomCategories,
        categoryLabels: normalizedCategoryLabels,

        // Early Pass y Organizador
        earlyPassInfo: earlyPassInfo || null,
        earlyPassPrice: earlyPassPrice ? parseFloat(earlyPassPrice) : null,
        organizerInfo: organizerInfo || null,
        status:
          typeof status === "string" && VALID_STATUSES.has(status)
            ? (status as any)
            : "DRAFT",

        // Crear las Zonas con su JSON de precios múltiples, preventa e ítems incluidos
        zones: {
          create: normalizedZones.map((zone) => ({
            name: zone.name,
            description: zone.description,
            price: zone.price,
            capacity: zone.capacity,
            type: zone.type,
            order: zone.order,
            prices: zone.prices,
            presalePrice: zone.presalePrice,
            presaleEndsAt: zone.presaleEndsAt,
            isCollaboratorOnly: zone.isCollaboratorOnly,
            collaboratorPrice: zone.collaboratorPrice,
            includedItems: zone.includedItems,
          })),
        },

        // Crear los Productos vinculados con su precio real y categoría/estación
        products: {
          create: normalizedProducts.map((prod) => ({
            catalogItemId: prod.catalogItemId,
            customPrice: prod.customPrice,
            collaboratorPrice: prod.collaboratorPrice,
            stock: prod.stock,
            isIncluded: false,
            section: prod.section,
            customName: prod.customName,
            customDescription: prod.customDescription,
          })),
        },

        // Inventario inicial por categoría / estación.
        inventories: {
          create: normalizedInventory.map((item) => ({
            category: item.category,
            stock: item.stock,
          })),
        },
      },
    });

    // Refrescar las rutas para que los cambios se vean
    revalidatePath("/admin/eventos");
    revalidatePath("/eventos");
    revalidatePath(`/eventos/${newEvent.slug}`);
    revalidatePath("/");

    // Sincronizar en Google Sheets (EVENTOS & AUDITORÍA) tras responder.
    const actor = await getAuditActor("Administrador");
    const auditMeta = getRequestAuditMeta(req);

    await runAfterResponse(async () => {
      try {
        await syncEvento({
          id: newEvent.id,
          titulo: newEvent.title,
          tipo: newEvent.type,
          modeloAcceso: newEvent.accessModel,
          fechaInicio: formatPeruTs(newEvent.startsAt),
          fechaFin: formatPeruTs(newEvent.endsAt),
          aforo: newEvent.maxCapacity,
          estado: newEvent.status,
          requiereEscaneoSeguridad: newEvent.requireSecurityScan,
        });

        await syncAuditoria({
          entityId: newEvent.id,
          accion: "CREATE_EVENT",
          entidad: "Event",
          actor: actor.name,
          valorAnterior: null,
          valorNuevo: eventAuditSnapshot(newEvent),
          fechaHora: formatPeruTs(new Date()),
          ip: auditMeta.ipAddress,
          resultado: "OK",
        });
        console.log(
          `[events/route] Evento "${newEvent.title}" sincronizado en Google Sheets.`
        );
      } catch (sheetErr: any) {
        console.error(
          "[events/route] Error sincronizando evento con Sheets:",
          sheetErr.message
        );
      }
    });

    return NextResponse.json({ success: true, eventId: newEvent.id });
  } catch (error: any) {
    console.error("Error creando evento:", error);
    return NextResponse.json(
      { error: error.message || "Error inesperado al crear el evento" },
      { status: 500 }
    );
  }
}

export async function PUT(req: Request) {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  const actor = await getAuditActor("Administrador");
  const auditMeta = getRequestAuditMeta(req);

  try {
    const body = await req.json();
    const eventId = String(body.eventId ?? "");
    if (!eventId) {
      return NextResponse.json({ error: "Falta el ID del evento." }, { status: 400 });
    }

    const current = await prisma.event.findUnique({ where: { id: eventId } });
    if (!current) {
      return NextResponse.json({ error: "Evento no encontrado." }, { status: 404 });
    }

    const {
      title,
      description,
      type,
      accessModel,
      startsAt,
      endsAt,
      maxCapacity,
      venueId,
      posterImage,
      bannerImage,
      seatingMapImage,
      prefix,
      collaboratorCode,
      zones,
      products,
      inventory,
      artists,
      showTime,
      doorsOpen,
      locationDetails,
      rulesText,
      paymentInfo,
      termsText,
      termsAndConditions,
      badge,
      earlyPassInfo,
      earlyPassPrice,
      organizerInfo,
      isRecurring,
      recurringDays,
      startTime,
      endTime,
      status,
      customCategories,
      categoryLabels,
    } = body;

    const rawSlug = String(body.slug ?? "").trim();
    const slug = slugify(rawSlug) || slugify(String(title ?? ""));
    if (!title || !slug) {
      return NextResponse.json(
        { error: "El título y el slug son obligatorios." },
        { status: 400 }
      );
    }

    const startDate = parseDate(startsAt);
    const endDate = parseDate(endsAt);
    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: "Las fechas del evento no son válidas." },
        { status: 400 }
      );
    }

    const slugOwner = await prisma.event.findUnique({ where: { slug } });
    if (slugOwner && slugOwner.id !== eventId) {
      return NextResponse.json(
        { error: "El slug ya está en uso. Elige otro." },
        { status: 400 }
      );
    }

    if (!Array.isArray(zones) || !Array.isArray(products)) {
      return NextResponse.json(
        { error: "Deben enviarse zones y products como arreglos." },
        { status: 400 }
      );
    }

    const paymentRules = normalizePaymentRules(body);
    if (!paymentRules.hasAnyPaymentOption) {
      return NextResponse.json(
        { error: "Habilita al menos una forma de pago para el evento." },
        { status: 400 }
      );
    }

    const discount = normalizeDiscount(body);
    if (discount.error) {
      return NextResponse.json({ error: discount.error }, { status: 400 });
    }

    const normalizedZones = normalizeZones(zones);
    const normalizedProducts = normalizeProducts(products);
    const normalizedInventory = normalizeInventory(inventory);
    const normalizedCustomCategories = normalizeCustomCategories(customCategories);
    const normalizedCategoryLabels = normalizeCategoryLabels(categoryLabels);
    const nextStatus =
      typeof status === "string" && VALID_STATUSES.has(status)
        ? (status as any)
        : current.status;

    // ── REACTIVACIÓN AUTOMÁTICA DE AFORO ─────────────────────
    // Si el evento estaba SOLD_OUT y el admin amplió el aforo máximo o la
    // capacidad de sus zonas por encima de lo ya vendido, vuelve a estar
    // a la venta (PUBLISHED). Se respeta un estado distinto elegido a
    // propósito (DRAFT, FINISHED, CANCELLED, etc.).
    const newMaxCapacity =
      parseInt(String(maxCapacity), 10) || current.maxCapacity;
    const zoneCapacityTotal = normalizedZones.reduce(
      (sum, zone) => sum + Math.max(zone.capacity || 0, 0),
      0
    );
    const soldAggregate = await prisma.eventZone.aggregate({
      where: { eventId },
      _sum: { soldCount: true, capacity: true },
    });
    const soldTickets = soldAggregate._sum.soldCount ?? 0;
    const previousZoneCapacity = soldAggregate._sum.capacity ?? 0;
    const totalCapacity = Math.max(newMaxCapacity, zoneCapacityTotal);
    const zoneCapacityIncreased = zoneCapacityTotal > previousZoneCapacity;
    const manualMaxIncrease = Math.max(newMaxCapacity - current.maxCapacity, 0);
    const capacityIncreased =
      manualMaxIncrease > 0 || zoneCapacityIncreased;
    const reactivated =
      current.status === "SOLD_OUT" &&
      nextStatus === "SOLD_OUT" &&
      capacityIncreased &&
      totalCapacity > soldTickets;
    const finalStatus = reactivated ? "PUBLISHED" : nextStatus;

    let zoneCapacityDistribution: Awaited<
      ReturnType<typeof distributeCapacityToZones>
    > = [];

    await prisma.$transaction(async (tx) => {
      await tx.event.update({
        where: { id: eventId },
        data: {
          title,
          slug,
          prefix: normalizePrefix(prefix),
          hasCollaboratorCode: body?.hasCollaboratorCode === true,
          collaboratorCode:
            body?.hasCollaboratorCode === true
              ? normalizeCollaboratorCode(collaboratorCode)
              : null,
          hasPublicDiscountCode: body?.hasPublicDiscountCode === true,
          ...discount.data,
          description,
          type: type || current.type,
          accessModel: accessModel || current.accessModel,
          allowFullPayment: paymentRules.allowFullPayment,
          allowCustomPayment: paymentRules.allowCustomPayment,
          minCustomPaymentPercent: paymentRules.minCustomPaymentPercent,
          allowSplitPayment: paymentRules.allowSplitPayment,
          allowPayAtEvent: paymentRules.allowPayAtEvent,
          requireSecurityScan: paymentRules.requireSecurityScan,
          requireAccountingValidation:
            paymentRules.requireAccountingValidation,
          startsAt: startDate,
          endsAt: endDate,
          isRecurring: Boolean(isRecurring),
          recurringDays: isRecurring ? recurringDays || null : null,
          startTime: isRecurring ? startTime || null : null,
          endTime: isRecurring ? endTime || null : null,
          maxCapacity: newMaxCapacity,
          venueId: venueId || null,
          posterImage: posterImage || null,
          bannerImage: bannerImage || current.bannerImage,
          seatingMapImage: seatingMapImage || null,
          artists: artists || null,
          showTime: showTime || null,
          doorsOpen: doorsOpen || null,
          locationDetails: locationDetails || null,
          rulesText: rulesText || null,
          paymentInfo: paymentInfo || null,
          termsText: termsText !== undefined ? termsText || null : current.termsText,
          termsAndConditions: termsAndConditions || null,
          badge: badge || null,
          earlyPassInfo: earlyPassInfo || null,
          earlyPassPrice: earlyPassPrice ? parseFloat(earlyPassPrice) : null,
          organizerInfo: organizerInfo || null,
          customCategories: normalizedCustomCategories,
          categoryLabels: normalizedCategoryLabels,
          status: finalStatus,
        },
      });

      // ── ZONAS ─────────────────────────────────────────────
      // No se eliminan zonas con ventas: se desactivan para conservar
      // la integridad de tickets/order items ya emitidos.
      const existingZones = await tx.eventZone.findMany({
        where: { eventId },
        select: { id: true },
      });
      const submittedZoneIds = new Set(
        normalizedZones.map((zone) => zone.id).filter(Boolean) as string[]
      );

      const zoneIdsToDisable = existingZones
        .filter((zone) => !submittedZoneIds.has(zone.id))
        .map((zone) => zone.id);

      if (zoneIdsToDisable.length > 0) {
        await tx.eventZone.updateMany({
          where: { id: { in: zoneIdsToDisable } },
          data: { isActive: false },
        });
      }

      for (const zone of normalizedZones) {
        const data = {
          name: zone.name,
          description: zone.description,
          price: zone.price,
          capacity: zone.capacity,
          type: zone.type,
          order: zone.order,
          prices: zone.prices,
          presalePrice: zone.presalePrice,
          presaleEndsAt: zone.presaleEndsAt,
          isCollaboratorOnly: zone.isCollaboratorOnly,
          collaboratorPrice: zone.collaboratorPrice,
          includedItems: zone.includedItems,
          isActive: true,
        };

        if (zone.id) {
          const belongs = existingZones.some((existing) => existing.id === zone.id);
          if (belongs) {
            await tx.eventZone.update({ where: { id: zone.id }, data });
            continue;
          }
        }

        await tx.eventZone.create({ data: { eventId, ...data } });
      }

      // ── AMPLIACIÓN MANUAL DE AFORO ────────────────────────
      // Si el admin subió `maxCapacity` a mano y no modificó el aforo de
      // las zonas, repartimos el incremento entre las zonas agotadas para
      // que el checkout y la página pública lo reflejen de inmediato.
      if (manualMaxIncrease > 0 && !zoneCapacityIncreased) {
        zoneCapacityDistribution = await distributeCapacityToZones(
          tx,
          eventId,
          manualMaxIncrease
        );
      }

      // ── PRODUCTOS / ESTACIONES ────────────────────────────
      const existingProducts = await tx.eventProduct.findMany({
        where: { eventId },
        select: { id: true, catalogItemId: true },
      });
      const submittedCatalogIds = new Set(
        normalizedProducts.map((product) => product.catalogItemId)
      );

      const productIdsToDisable = existingProducts
        .filter((product) => !submittedCatalogIds.has(product.catalogItemId))
        .map((product) => product.id);

      if (productIdsToDisable.length > 0) {
        await tx.eventProduct.updateMany({
          where: { id: { in: productIdsToDisable } },
          data: { isActive: false },
        });
      }

      for (const product of normalizedProducts) {
        const existing = existingProducts.find(
          (item) => item.catalogItemId === product.catalogItemId
        );

        if (existing) {
          await tx.eventProduct.update({
            where: { id: existing.id },
            data: {
              customPrice: product.customPrice,
              collaboratorPrice: product.collaboratorPrice,
              stock: product.stock,
              section: product.section,
              customName: product.customName,
              customDescription: product.customDescription,
              isActive: true,
            },
          });
        } else {
          await tx.eventProduct.create({
            data: {
              eventId,
              catalogItemId: product.catalogItemId,
              customPrice: product.customPrice,
              collaboratorPrice: product.collaboratorPrice,
              stock: product.stock,
              section: product.section,
              customName: product.customName,
              customDescription: product.customDescription,
              isIncluded: false,
            },
          });
        }
      }

      // ── INVENTARIO POR CATEGORÍA ──────────────────────────
      // Las categorías enviadas sin stock se eliminan (stock ilimitado).
      const submittedCategories = new Set(
        normalizedInventory.map((item) => item.category)
      );
      await tx.eventInventory.deleteMany({
        where: {
          eventId,
          category: { notIn: Array.from(submittedCategories) },
        },
      });
      for (const item of normalizedInventory) {
        await tx.eventInventory.upsert({
          where: {
            eventId_category: { eventId, category: item.category },
          },
          create: {
            eventId,
            category: item.category,
            stock: item.stock,
          },
          update: { stock: item.stock },
        });
      }
    });

    const updated = await prisma.event.findUnique({ where: { id: eventId } });

    revalidatePath("/admin/eventos");
    revalidatePath(`/admin/eventos/${eventId}`);
    revalidatePath("/eventos");
    revalidatePath(`/eventos/${slug}`);
    // Invalida cualquier página de evento cacheada y la URL anterior si
    // el admin cambió el slug.
    revalidatePath("/eventos/[slug]", "page");
    if (current.slug !== slug) {
      revalidatePath(`/eventos/${current.slug}`);
    }
    revalidatePath("/");

    await runAfterResponse(async () => {
      try {
        if (updated) {
          await syncEvento({
            id: updated.id,
            titulo: updated.title,
            tipo: updated.type,
            modeloAcceso: updated.accessModel,
            fechaInicio: formatPeruTs(updated.startsAt),
            fechaFin: formatPeruTs(updated.endsAt),
            aforo: updated.maxCapacity,
            estado: updated.status,
            requiereEscaneoSeguridad: updated.requireSecurityScan,
          });

          await syncAuditoria({
            entityId: updated.id,
            accion: "UPDATE_EVENT",
            entidad: "Event",
            actor: actor.name,
            valorAnterior: eventAuditSnapshot(current),
            valorNuevo: eventAuditSnapshot(updated),
            fechaHora: formatPeruTs(new Date()),
            ip: auditMeta.ipAddress,
            resultado: "OK",
          });
        }
      } catch (sheetErr: any) {
        console.error("[events/route] Error sincronizando edición con Sheets:", sheetErr.message);
      }
    });

    if (reactivated) {
      console.log(
        `[events/route] Evento "${updated?.title ?? eventId}": aforo ampliado (${totalCapacity} > ${soldTickets} vendidos). Reactivado a PUBLISHED.`
      );
    }

    return NextResponse.json({
      success: true,
      eventId,
      reactivated,
      status: updated?.status ?? finalStatus,
      zoneCapacityIncreases: zoneCapacityDistribution,
    });
  } catch (error: any) {
    console.error("Error editando evento:", error);
    return NextResponse.json(
      { error: error.message || "Error inesperado al editar el evento" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: Request) {
  const denied = await guardSuperadmin();
  if (denied) return denied;

  const actor = await getAuditActor("Administrador");
  const auditMeta = getRequestAuditMeta(req);

  try {
    const body = await req.json();
    const eventId = String(body.eventId ?? "");
    const status = String(body.status ?? "");

    if (!eventId || !VALID_STATUSES.has(status)) {
      return NextResponse.json(
        { error: "Evento o estado inválido." },
        { status: 400 }
      );
    }

    const current = await prisma.event.findUnique({ where: { id: eventId } });
    if (!current) {
      return NextResponse.json(
        { error: "Evento no encontrado." },
        { status: 404 }
      );
    }

    const updated = await prisma.event.update({
      where: { id: eventId },
      data: { status: status as any },
    });

    revalidatePath("/admin/eventos");
    revalidatePath("/eventos");
    revalidatePath(`/eventos/${updated.slug}`);
    revalidatePath("/");

    await runAfterResponse(async () => {
      try {
        await syncEvento({
          id: updated.id,
          titulo: updated.title,
          tipo: updated.type,
          modeloAcceso: updated.accessModel,
          fechaInicio: formatPeruTs(updated.startsAt),
          fechaFin: formatPeruTs(updated.endsAt),
          aforo: updated.maxCapacity,
          estado: updated.status,
          requiereEscaneoSeguridad: updated.requireSecurityScan,
        });

        await syncAuditoria({
          entityId: updated.id,
          accion: "UPDATE_EVENT_STATUS",
          entidad: "Event",
          actor: actor.name,
          valorAnterior: eventAuditSnapshot(current),
          valorNuevo: eventAuditSnapshot(updated),
          fechaHora: formatPeruTs(new Date()),
          ip: auditMeta.ipAddress,
          resultado: "OK",
        });
      } catch (sheetErr: any) {
        console.error("[events/route] Error sincronizando estado:", sheetErr.message);
      }
    });

    return NextResponse.json({ success: true, status: updated.status });
  } catch (error: any) {
    console.error("Error actualizando estado:", error);
    return NextResponse.json(
      { error: error.message || "Error inesperado al actualizar el estado" },
      { status: 500 }
    );
  }
}
