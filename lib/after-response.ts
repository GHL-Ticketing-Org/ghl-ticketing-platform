// lib/after-response.ts
// ============================================================
// DIFERIR EFECTOS SECUNDARIOS (correo, WhatsApp, Sheets, auditoría)
//
// En Server Actions / Route Handlers usamos `after()` de Next.js:
// el trabajo se ejecuta cuando la respuesta ya salió al usuario, de
// modo que confirmar un pago o escanear un QR responde en milisegundos.
//
// Fuera de un request scope (scripts E2E, jobs) `after()` lanza, así
// que caemos a ejecutar la tarea en línea y devolvemos su resultado.
// ============================================================

import { after } from "next/server";

export type AfterResponseOutcome<T> =
  | { deferred: true }
  | { deferred: false; result: T };

export async function runAfterResponse<T>(
  task: () => Promise<T>
): Promise<AfterResponseOutcome<T>> {
  try {
    after(async () => {
      try {
        await task();
      } catch (error) {
        console.error("[after-response] Tarea diferida falló:", error);
      }
    });
    return { deferred: true };
  } catch {
    // Sin request scope: ejecución en línea (E2E, cron, scripts).
    return { deferred: false, result: await task() };
  }
}
