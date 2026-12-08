// lib/qr.ts
import { SignJWT, jwtVerify } from "jose";
import QRCode from "qrcode";

const secret = new TextEncoder().encode(
  process.env.QR_SECRET || "fallback-super-secret-key-change-in-prod"
);

export interface QRPayload {
  ticketId: string;
  ticketCode: string;
  eventId: string;
  zoneId: string;
}

/**
 * Firma un JWT con los datos del ticket
 */
export async function signQrToken(payload: {
  ticketCode: string;
  orderCode: string;
  eventId: string;
  zoneId: string;
}): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1y")
    .sign(secret);
}

/**
 * Verifica un token escaneado en puerta
 */
export async function verifyQrToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, secret);
    return { valid: true, payload: payload as unknown as QRPayload };
  } catch (error) {
    return { valid: false, error: "Token inválido o expirado" };
  }
}

/**
 * Convierte el token JWT en una imagen QR (Data URL)
 */
export async function generateQrImage(token: string): Promise<string> {
  return QRCode.toDataURL(token, {
    errorCorrectionLevel: "H",
    margin: 2,
    width: 400,
    color: {
      dark: "#0A2342",
      light: "#FFFFFF",
    },
  });
}