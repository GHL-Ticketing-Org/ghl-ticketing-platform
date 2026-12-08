// scripts/upload-videos-to-supabase.ts
// ============================================================
// SCRIPT DE MIGRACION: sube los videos de /public/videos
// al bucket "eventos-videos" de Supabase Storage.
//
// Uso:
//   npx tsx scripts/upload-videos-to-supabase.ts
//
// Variables de entorno requeridas:
//   NEXT_PUBLIC_SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
// ============================================================

import fs from "fs";
import path from "path";
import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: path.join(process.cwd(), ".env.local") });
dotenv.config({ path: path.join(process.cwd(), ".env") });

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET_NAME = "eventos-videos";
const VIDEOS_DIR = path.join(process.cwd(), "public", "videos");

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error(
    "ERROR: Define NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en tu .env"
  );
  process.exit(1);
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

async function ensureBucket(): Promise<void> {
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) throw new Error(`No se pudieron listar buckets: ${error.message}`);

  const exists = buckets?.some((b) => b.name === BUCKET_NAME);
  if (!exists) {
    const { error: createErr } = await supabase.storage.createBucket(BUCKET_NAME, {
      public: true,
      fileSizeLimit: 52428800, // 50 MB por video (límite del plan gratuito)
      allowedMimeTypes: ["video/mp4", "video/webm", "video/ogg"],
    });
    if (createErr) throw new Error(`No se pudo crear el bucket: ${createErr.message}`);
    console.log(`Bucket "${BUCKET_NAME}" creado con acceso publico.`);
  } else {
    console.log(`Bucket "${BUCKET_NAME}" ya existe.`);
  }
}

async function uploadVideos(): Promise<void> {
  const files = fs
    .readdirSync(VIDEOS_DIR)
    .filter((f) => /\.(mp4|webm|ogg)$/i.test(f));

  if (files.length === 0) {
    console.log("No se encontraron archivos de video en public/videos.");
    return;
  }

  console.log(`\nSubiendo ${files.length} video(s) al bucket "${BUCKET_NAME}"...\n`);

  for (const filename of files) {
    const filePath = path.join(VIDEOS_DIR, filename);
    const fileBuffer = fs.readFileSync(filePath);
    const ext = path.extname(filename).toLowerCase().replace(".", "");
    const mimeType = ext === "mp4" ? "video/mp4" : ext === "webm" ? "video/webm" : "video/ogg";

    const { error } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filename, fileBuffer, {
        contentType: mimeType,
        upsert: true,
      });

    if (error) {
      console.error(`  FALLO  ${filename}: ${error.message}`);
    } else {
      const { data: urlData } = supabase.storage
        .from(BUCKET_NAME)
        .getPublicUrl(filename);
      console.log(`  OK     ${filename}`);
      console.log(`         URL: ${urlData.publicUrl}`);
    }
  }

  console.log("\nMigracion completada.");
  console.log(
    `Copia las URLs en la constante SUPABASE_VIDEO_BASE_URL de HomeClient.tsx\n` +
      `o define la variable NEXT_PUBLIC_SUPABASE_URL en tu .env para construirlas dinamicamente.`
  );
}

(async () => {
  try {
    await ensureBucket();
    await uploadVideos();
  } catch (err) {
    console.error("Error critico:", err);
    process.exit(1);
  }
})();
