// lib/app-url.ts
// ============================================================
// URL pública de la aplicación para enlaces en correos y WhatsApp.
// Siempre devuelve un origen absoluto con protocolo y sin barra final,
// de modo que los enlaces sean clickeables en producción.
// ============================================================

function isLocalUrl(value: string): boolean {
  return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/i.test(value);
}

export function getPublicAppUrl(): string {
  const vercelHost =
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim() ||
    process.env.VERCEL_URL?.trim();
  const vercelUrl = vercelHost
    ? /^https?:\/\//i.test(vercelHost)
      ? vercelHost
      : `https://${vercelHost}`
    : "";

  const configured =
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    "";

  let value = configured || vercelUrl || "http://localhost:3000";

  // En producción, si el entorno quedó configurado con localhost pero la
  // plataforma expone un dominio de despliegue, usamos el dominio real.
  if (
    process.env.NODE_ENV === "production" &&
    isLocalUrl(value) &&
    vercelUrl
  ) {
    value = vercelUrl;
  }

  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;

  // Fuera de local, producción siempre debe usar HTTPS.
  const normalized =
    process.env.NODE_ENV === "production" && !isLocalUrl(withProtocol)
      ? withProtocol.replace(/^http:\/\//i, "https://")
      : withProtocol;

  return normalized.replace(/\/+$/, "");
}
