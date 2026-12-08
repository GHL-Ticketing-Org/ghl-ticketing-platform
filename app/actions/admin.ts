// app/actions/admin.ts
// ============================================================
// ACCIONES DE ADMINISTRACIÓN DE EVENTOS
//
// CAMBIOS DE SEGURIDAD:
// + requireRole("SUPERADMIN") al inicio de cada función.
//   Bloquea acceso no autenticado vía /_next/action aunque
//   el middleware de rutas de página no aplique.
// ============================================================

"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { requireRole } from "@/lib/auth-guard";
import { syncEvento, formatPeruTs } from "@/lib/google-sheets";
import { normalizePrefix } from "@/lib/codes";
import { runAfterResponse } from "@/lib/after-response";
import { getSupabaseStorageConfig } from "@/lib/env";

// Cliente perezoso: el módulo se puede importar sin credenciales de
// Storage; el error accionable aparece solo al subir un archivo.
function getSupabase() {
  const { url, serviceRoleKey } = getSupabaseStorageConfig();
  return createClient(url, serviceRoleKey);
}

// Helper para subir archivo a Supabase Storage
async function uploadToSupabase(file: File | null, folder: string): Promise<string | null> {
  if (!file || file.size === 0) return null;

  const bytes = await file.arrayBuffer();
  const buffer = Buffer.from(bytes);

  // Generar nombre único
  const filename = `${Date.now()}-${file.name.replace(/\s/g, "_")}`;
  const filepath = `${folder}/${filename}`;
  const supabase = getSupabase();

  const { data, error } = await supabase.storage
    .from("eventos-images")
    .upload(filepath, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (error) {
    console.error("Error al subir a Supabase:", error);
    return null;
  }

  // Obtener la URL pública
  const { data: publicUrl } = supabase.storage
    .from("eventos-images")
    .getPublicUrl(filepath);

  return publicUrl.publicUrl;
}

export async function createEvent(formData: FormData) {
  // ✅ GUARD DE ROL — solo SUPERADMIN puede crear eventos
  await requireRole("SUPERADMIN");

  const title = formData.get("title") as string;
  const description = formData.get("description") as string;
  const startsAt = new Date(formData.get("startsAt") as string);
  const endsAt = new Date(formData.get("endsAt") as string);

  const rulesText = formData.get("rulesText") as string;
  const paymentInfo = formData.get("paymentInfo") as string;
  const promoText = formData.get("promoText") as string;

  const slugInput = formData.get("slug") as string;
  const prefixInput = formData.get("prefix") as string;
  const statusInput = formData.get("status") as string;

  const zonasJSON = formData.get("zonas") as string;
  const zonas = JSON.parse(zonasJSON) as { name: string; price: string; capacity: string }[];

  const maxCapacity = zonas.reduce((sum, z) => sum + parseInt(z.capacity, 10), 0);

  // Subir archivos a Supabase
  const posterFile = formData.get("posterFile") as File | null;
  const coverFile = formData.get("coverFile") as File | null;

  const posterImage = await uploadToSupabase(posterFile, "posters");
  const coverImage = await uploadToSupabase(coverFile, "covers");

  // Limpiamos el slug: minúsculas, sin espacios, solo guiones y letras/números
  const cleanSlug = slugInput
    ? slugInput.toLowerCase().trim().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "")
    : title.toLowerCase().trim().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");

  const slug = cleanSlug;

  const createdEvent = await prisma.event.create({
    data: {
      title,
      slug,
      prefix: normalizePrefix(prefixInput),
      description,
      startsAt,
      endsAt,
      posterImage: posterImage || "/images/poster-prueba.jpg",
      coverImage: coverImage || "/images/fondo-hotel.jpg",
      rulesText,
      paymentInfo,
      promoText,
      maxCapacity,
      status: (statusInput as any) || "PUBLISHED",
      zones: {
        create: zonas.map((z, index) => ({
          name: z.name,
          price: parseFloat(z.price),
          capacity: parseInt(z.capacity, 10),
          order: index + 1,
        })),
      },
    },
  });

  // Google Sheets se sincroniza después de responder: crear el evento es
  // instantáneo aunque la API externa tarde.
  await runAfterResponse(async () => {
    try {
      await syncEvento({
        id: createdEvent.id,
        titulo: createdEvent.title,
        tipo: createdEvent.type,
        modeloAcceso: createdEvent.accessModel,
        fechaInicio: formatPeruTs(createdEvent.startsAt),
        fechaFin: formatPeruTs(createdEvent.endsAt),
        aforo: createdEvent.maxCapacity,
        estado: createdEvent.status,
        requiereEscaneoSeguridad: createdEvent.requireSecurityScan,
      });
    } catch (e) {
      console.error("[createEvent] Error sincronizando Sheets:", e);
    }
  });

  revalidatePath("/");
  revalidatePath("/eventos");
  revalidatePath("/admin");
  redirect("/admin/eventos");
}

export async function updateEventContent(formData: FormData) {
  // ✅ GUARD DE ROL — solo SUPERADMIN puede editar contenido del evento
  await requireRole("SUPERADMIN");

  const eventId = formData.get("eventId") as string;
  const seatingMapImage = formData.get("seatingMapImage") as string;
  const rulesText = formData.get("rulesText") as string;
  const paymentInfo = formData.get("paymentInfo") as string;
  const promoText = formData.get("promoText") as string;
  const termsText = formData.get("termsText") as string;
  const slug = formData.get("slug") as string;
  const prefix = formData.get("prefix") as string;
  const status = formData.get("status") as string;
  const isMaintenanceMode = formData.get("isMaintenanceMode") === "true";

  const updatedEvent = await prisma.event.update({
    where: { id: eventId },
    data: {
      seatingMapImage,
      rulesText,
      paymentInfo,
      promoText,
      termsText,
      slug,
      prefix: normalizePrefix(prefix),
      status: (status as any) || "PUBLISHED",
      isMaintenanceMode,
    },
  });

  try {
    await syncEvento({
      id: updatedEvent.id,
      titulo: updatedEvent.title,
      tipo: updatedEvent.type,
      modeloAcceso: updatedEvent.accessModel,
      fechaInicio: formatPeruTs(updatedEvent.startsAt),
      fechaFin: formatPeruTs(updatedEvent.endsAt),
      aforo: updatedEvent.maxCapacity,
      estado: updatedEvent.status,
      requiereEscaneoSeguridad: updatedEvent.requireSecurityScan,
    });
  } catch (e) {}

  revalidatePath("/");
  revalidatePath("/eventos");
  revalidatePath(`/eventos/${slug}`);
  revalidatePath("/admin");
}

// ============================================================
// TOGGLE MODO MANTENIMIENTO
// ============================================================
export async function toggleMaintenanceMode(eventId: string, enabled: boolean) {
  await requireRole("SUPERADMIN");

  const event = await prisma.event.update({
    where: { id: eventId },
    data: { isMaintenanceMode: enabled },
  });

  revalidatePath("/");
  revalidatePath("/eventos");
  revalidatePath(`/eventos/${event.slug}`);
  revalidatePath("/admin");
  revalidatePath(`/admin/eventos/${eventId}`);

  return { success: true, isMaintenanceMode: event.isMaintenanceMode };
}
