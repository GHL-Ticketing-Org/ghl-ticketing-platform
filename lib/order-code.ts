// lib/order-code.ts
// Formato compacto del código de orden para pantallas pequeñas.
// El código se guarda completo; esto solo afecta la presentación.

/** Últimos dígitos del correlativo, con elipsis: ORD-...-00056 -> "…00056". */
export function compactOrderCode(code?: string | null, digits = 5): string {
  const clean = (code ?? "").trim();
  if (!clean) return "";
  const size = Math.max(1, Math.min(digits, clean.length));
  return `…${clean.slice(-size)}`;
}
