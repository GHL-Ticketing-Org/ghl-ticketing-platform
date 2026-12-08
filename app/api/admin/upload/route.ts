// app/api/admin/upload/route.ts
import { NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { createClient } from "@supabase/supabase-js";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import { getSupabaseStorageConfig } from "@/lib/env";

// Cliente perezoso: si falta configuración, el error lo explica el
// primer uso en lugar de fallar con un 500 opaco al importar el módulo.
function getSupabase() {
  const { url, serviceRoleKey } = getSupabaseStorageConfig();
  return createClient(url, serviceRoleKey);
}

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

// Buckets permitidos. `eventos-images` sigue siendo el valor por defecto
// para no romper las subidas existentes de eventos/catálogo/portadas.
const ALLOWED_BUCKETS = new Set(["eventos-images", "galeria-feed"]);
const DEFAULT_BUCKET = "eventos-images";

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function POST(req: Request) {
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

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const requestedBucket = formData.get("bucket");

    if (
      requestedBucket !== null &&
      (typeof requestedBucket !== "string" ||
        !ALLOWED_BUCKETS.has(requestedBucket))
    ) {
      return NextResponse.json(
        { error: "Bucket no permitido." },
        { status: 400 }
      );
    }

    const bucket =
      typeof requestedBucket === "string" ? requestedBucket : DEFAULT_BUCKET;

    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Archivo requerido." }, { status: 400 });
    }

    const extension = MIME_EXTENSIONS[file.type];
    if (!extension) {
      return NextResponse.json(
        { error: "Formato no permitido. Use JPEG, PNG o WebP." },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "El archivo supera el límite de 5 MB." },
        { status: 400 }
      );
    }

    const fileName = `${randomUUID()}.${extension}`;
    const supabase = getSupabase();

    const { error } = await supabase.storage.from(bucket).upload(fileName, file);

    if (error) throw error;

    const { data } = supabase.storage.from(bucket).getPublicUrl(fileName);

    return NextResponse.json({ url: data.publicUrl, bucket });
  } catch (error: unknown) {
    return NextResponse.json(
      { error: (error as Error)?.message || "Error interno" },
      { status: 500 }
    );
  }
}
