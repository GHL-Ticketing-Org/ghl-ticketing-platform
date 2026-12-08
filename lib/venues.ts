// lib/venues.ts
// ============================================================
// HELPERS DE ESPACIOS (Venue)
// · Normalización y validación de nombres únicos (case-insensitive).
// · Subida de imágenes de referencia al bucket "venues".
// Compartido por POST /api/admin/venues y /api/admin/venues/[id].
// ============================================================

import { createClient } from "@supabase/supabase-js";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSupabaseStorageConfig } from "@/lib/env";

const VENUES_BUCKET = "venues";
const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Campos que necesita la TABLA de gestión. Dejamos fuera createdAt/updatedAt
 * y cualquier columna que no se pinte, para aligerar la respuesta.
 */
export const venueListSelect = {
  id: true,
  name: true,
  capacity: true,
  description: true,
  isActive: true,
  referenceImages: true,
  _count: { select: { events: true } },
} satisfies Prisma.VenueSelect;

export type VenueListRow = Prisma.VenueGetPayload<{
  select: typeof venueListSelect;
}>;

/**
 * La tabla solo pinta un ícono según haya imágenes o no, así que enviamos
 * únicamente el conteo. Las URLs completas se cargan bajo demanda al abrir
 * el modal de edición (GET /venues/[id]).
 */
export function toVenueListItem(venue: VenueListRow) {
  const { referenceImages, ...rest } = venue;

  return {
    ...rest,
    imageCount: referenceImages.length,
  };
}

/** Consulta única y ligera para el listado de la tabla. */
export async function listVenuesForTable() {
  const rows = await prisma.venue.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: venueListSelect,
  });

  return rows.map(toVenueListItem);
}

/** Quita espacios sobrantes sin cambiar mayúsculas (para guardar). */
export function normalizeVenueName(name: string) {
  return name.trim().replace(/\s+/g, " ");
}

/** Clave de comparación: sin espacios extra ni mayúsculas. */
export function venueNameKey(name: string) {
  return normalizeVenueName(name).toLowerCase();
}

/**
 * Devuelve el espacio que ya usa ese nombre (sin distinguir mayúsculas).
 * `excludeId` permite validar una edición sin chocar consigo misma.
 */
export async function findVenueByName(name: string, excludeId?: string) {
  const normalized = normalizeVenueName(name);
  if (!normalized) return null;

  return prisma.venue.findFirst({
    where: {
      name: { equals: normalized, mode: "insensitive" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true, name: true },
  });
}

export function duplicateVenueMessage(existingName: string) {
  return `Ya existe un espacio con el nombre "${existingName}". Usa un nombre distinto.`;
}

/**
 * Sube las imágenes al bucket "venues" y devuelve sus URLs públicas.
 * Los archivos vacíos se ignoran silenciosamente (inputs sin selección).
 */
export async function uploadVenueImages(files: File[]) {
  const images = files.filter((file) => file instanceof File && file.size > 0);
  if (images.length === 0) return [] as string[];

  let supabaseUrl: string;
  let supabaseKey: string;
  try {
    ({ url: supabaseUrl, serviceRoleKey: supabaseKey } = getSupabaseStorageConfig());
  } catch (error) {
    throw new Error(
      `La configuración de almacenamiento no está disponible: ${
        error instanceof Error ? error.message : "variables de Supabase ausentes"
      }`
    );
  }

  const supabase = createClient(supabaseUrl, supabaseKey);
  const urls: string[] = [];

  for (const image of images) {
    if (!image.type.startsWith("image/")) {
      throw new Error(`"${image.name}" no es un archivo de imagen válido.`);
    }

    if (image.size > MAX_IMAGE_BYTES) {
      throw new Error(`"${image.name}" supera el límite de 5 MB.`);
    }

    const fileExt = image.name.split(".").pop()?.toLowerCase() || "jpg";
    const fileName = `${Date.now()}-${Math.random()
      .toString(36)
      .substring(2, 9)}.${fileExt}`;

    const { error } = await supabase.storage
      .from(VENUES_BUCKET)
      .upload(fileName, image);

    if (error) {
      throw new Error(
        `No se pudo subir la imagen "${image.name}": ${error.message}`
      );
    }

    const { data } = supabase.storage
      .from(VENUES_BUCKET)
      .getPublicUrl(fileName);

    urls.push(data.publicUrl);
  }

  return urls;
}

/** Normaliza la lista de imágenes existentes que el admin decidió conservar. */
export function parseKeptImages(raw: FormDataEntryValue | null) {
  if (typeof raw !== "string" || !raw) return [] as string[];

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (value): value is string =>
        typeof value === "string" && value.trim().length > 0
    );
  } catch {
    return [];
  }
}
