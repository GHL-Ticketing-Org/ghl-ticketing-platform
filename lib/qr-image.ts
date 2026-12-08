// lib/qr-image.ts
// ============================================================
// PNG del QR con el logo de GHL en el centro.
// Lo usan el correo y el bot de WhatsApp. Reutiliza la firma y el
// token de lib/qr.ts (generateQrImage) sin alterar la lógica de
// validación del escáner.
// ============================================================

import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { generateQrImage } from "@/lib/qr";

const LOGO_RELATIVE_PATH = "public/images/logo-ghl.png";
let logoCache: Buffer | null = null;

async function loadLogo(logoUrl?: string): Promise<Buffer | null> {
  if (logoCache) return logoCache;

  try {
    logoCache = await fs.readFile(path.join(process.cwd(), LOGO_RELATIVE_PATH));
    return logoCache;
  } catch {
    // En algunos despliegues serverless `public/` no está en el
    // filesystem de la función: se obtiene del CDN de la app.
  }

  if (logoUrl) {
    try {
      const response = await fetch(logoUrl, { cache: "no-store" });
      if (response.ok) {
        logoCache = Buffer.from(await response.arrayBuffer());
        return logoCache;
      }
    } catch {
      // Sin logo el QR sigue siendo válido.
    }
  }

  return null;
}

/**
 * Genera la imagen PNG del QR (blanco y negro) con el logo en el centro.
 * @param payload Token JWT del ticket (el mismo que valida el escáner).
 * @param size    Tamaño final en píxeles.
 * @param logoUrl URL pública del logo (fallback si `public/` no está en disco).
 */
export async function generateTicketQrPng(
  payload: string,
  size = 600,
  logoUrl?: string
): Promise<Buffer> {
  const dataUrl = await generateQrImage(payload);
  const base64 = dataUrl.split(",")[1] ?? "";
  const rawQr = Buffer.from(base64, "base64");

  // nearest mantiene los módulos del QR nítidos al escalar.
  const qr = await sharp(rawQr)
    .resize(size, size, { kernel: "nearest" })
    .png()
    .toBuffer();

  const logo = await loadLogo(logoUrl);
  if (!logo) return qr;

  try {
    const logoSize = Math.round(size * 0.22);
    const padding = Math.round(size * 0.025);
    const boxSize = logoSize + padding * 2;

    const logoResized = await sharp(logo)
      .resize(logoSize, logoSize, {
        fit: "contain",
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      })
      .png()
      .toBuffer();

    const logoBox = await sharp({
      create: {
        width: boxSize,
        height: boxSize,
        channels: 4,
        background: { r: 255, g: 255, b: 255, alpha: 1 },
      },
    })
      .composite([{ input: logoResized, gravity: "center" }])
      .png()
      .toBuffer();

    return await sharp(qr)
      .composite([{ input: logoBox, gravity: "center" }])
      .png()
      .toBuffer();
  } catch {
    // Si el logo falla, el QR base sigue siendo perfectamente válido.
    return qr;
  }
}
