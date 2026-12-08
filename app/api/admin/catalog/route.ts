// app/api/admin/catalog/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createClient } from "@supabase/supabase-js";
import { auth } from "@/auth";
import { AuthorizationError, requireRole } from "@/lib/auth-guard";
import { getSupabaseStorageConfig } from "@/lib/env";

function getSupabase() {
  const { url, serviceRoleKey } = getSupabaseStorageConfig();
  return createClient(url, serviceRoleKey);
}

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
    const contentType = req.headers.get("content-type") || "";
    
    let name: string | null = null;
    let category: string | null = null;
    let basePrice: number = 0;
    let description: string | null = null;
    let image: File | null = null;

    // ✅ SOPORTE PARA JSON (Modal del evento) Y FORMDATA (Catálogo)
    if (contentType.includes("application/json")) {
      const body = await req.json();
      name = body.name;
      category = body.category;
      basePrice = Number(body.basePrice);
      description = body.description;
    } else {
      const formData = await req.formData();
      name = formData.get("name") as string;
      category = formData.get("category") as string;
      basePrice = parseFloat(formData.get("basePrice") as string);
      description = formData.get("description") as string;
      image = formData.get("image") as File;
    }

    if (!name || !category || isNaN(basePrice)) {
      return NextResponse.json({ error: "Nombre, categoría y precio son obligatorios." }, { status: 400 });
    }

    let imageUrl = "";
    
    // ✅ SUBIR IMAGEN SOLO SI EXISTE Y ES UN ARCHIVO VÁLIDO
    if (image && image.size > 0 && image.name) {
      try {
        const fileExt = image.name.split('.').pop();
        const fileName = `${Date.now()}-${Math.random().toString(36).substring(7)}.${fileExt}`;
        const supabase = getSupabase();

        const { error } = await supabase.storage.from("eventos-images").upload(fileName, image);
        if (error) {
          console.error("[admin/catalog] Error subiendo a Supabase Storage:", error.message);
          // No rompemos el flujo, solo no guardamos imagen
        } else {
          const { data: publicUrlData } = supabase.storage.from("eventos-images").getPublicUrl(fileName);
          imageUrl = publicUrlData.publicUrl;
        }
      } catch (storageError) {
        // Falta de configuración de Supabase: el producto se crea sin imagen,
        // pero el log dice exactamente qué variable revisar.
        console.error("[admin/catalog] Supabase Storage no está configurado:", storageError);
      }
    }

    // ✅ GUARDAR EN LA BASE DE DATOS
    await prisma.catalogItem.create({
      data: {
        name,
        category: category as any, 
        basePrice,
        description: description || null,
        imageUrl: imageUrl || null,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("Error API Catalog:", error);
    return NextResponse.json({ error: error.message || "Error inesperado" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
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
    const body = await req.json();
    const id = String(body?.id ?? "").trim();
    if (!id) {
      return NextResponse.json(
        { error: "Falta el identificador del producto." },
        { status: 400 }
      );
    }

    const description =
      typeof body?.description === "string"
        ? body.description.trim().slice(0, 500)
        : "";

    const updated = await prisma.catalogItem.update({
      where: { id },
      data: { description: description || null },
      select: { id: true, name: true, description: true },
    });

    return NextResponse.json({ success: true, item: updated });
  } catch (error: any) {
    console.error("Error actualizando catálogo:", error);
    return NextResponse.json(
      { error: error?.message || "Error inesperado" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  try {
    await requireRole("SUPERADMIN", "COORDINATOR");
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return NextResponse.json(
        { error: "No autorizado. Se requiere rol SUPERADMIN o COORDINATOR." },
        { status: 403 }
      );
    }
    throw error;
  }

  const items = await prisma.catalogItem.findMany({ where: { isActive: true } });
  return NextResponse.json(items);
}