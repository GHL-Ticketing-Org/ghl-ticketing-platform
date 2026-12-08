// lib/category-labels.ts
// ============================================================
// Etiquetas legibles para las categorías/estaciones de productos.
// Centraliza la traducción para que Admin, checkout y reportes muestren
// "Estación de Fondos" en lugar de "FONDOS" o "ESTACION_FONDOS".
// ============================================================

const CATEGORY_LABELS: Record<string, string> = {
  SIN_CATEGORIA: "Sin categoría",
  ENTRADA: "Entradas",
  ENTRADAS: "Entradas",
  FONDO: "Estación de Fondos",
  FONDOS: "Estación de Fondos",
  ESTACION_FONDOS: "Estación de Fondos",
  ESTACION_DE_FONDOS: "Estación de Fondos",
  PLATO: "Platos de Fondo",
  PLATOS: "Platos de Fondo",
  MENU: "Menús",
  MENUS: "Menús",
  POSTRE: "Estación de Postres",
  POSTRES: "Estación de Postres",
  ESTACION_POSTRES: "Estación de Postres",
  ESTACION_DE_POSTRES: "Estación de Postres",
  PACHAMANCA: "Estación de Pachamanca",
  ESTACION_PACHAMANCA: "Estación de Pachamanca",
  ESTACION_DE_PACHAMANCA: "Estación de Pachamanca",
  BEBIDA: "Estación de Bebidas",
  BEBIDAS: "Estación de Bebidas",
  ESTACION_BEBIDAS: "Estación de Bebidas",
  ESTACION_DE_BEBIDAS: "Estación de Bebidas",
  COCTEL: "Estación de Cócteles",
  COCTELES: "Estación de Cócteles",
  SNACK: "Estación de Snacks",
  SNACKS: "Estación de Snacks",
  ADDON: "Extras y Cotillón",
  ADDONS: "Extras y Cotillón",
  EXTRA: "Extras y Cotillón",
  EXTRAS: "Extras y Cotillón",
  CONSUMO: "Consumos",
  CONSUMOS: "Consumos",
};

/** Clave normalizada para buscar en el diccionario de etiquetas. */
function normalizeCategoryKey(category: string): string {
  return category
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[\s-]+/g, "_");
}

/** Indica si la categoría es una de las predeterminadas del sistema. */
export function isKnownCategory(category?: string | null): boolean {
  if (!category) return false;
  return Boolean(CATEGORY_LABELS[normalizeCategoryKey(String(category))]);
}

/** Devuelve una etiqueta legible para una categoría/estación. */
export function getCategoryLabel(category?: string | null): string {
  if (!category) return "Sin categoría";

  const normalized = normalizeCategoryKey(String(category));

  if (CATEGORY_LABELS[normalized]) return CATEGORY_LABELS[normalized];

  // Fallback elegante: "MI_CATEGORIA" → "Mi Categoria".
  return String(category)
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

/**
 * Resuelve la etiqueta final de una estación:
 * 1. Etiqueta personalizada guardada en el evento.
 * 2. Etiqueta conocida del sistema.
 * 3. La categoría propia tal como la escribió el administrador.
 */
export function resolveCategoryLabel(
  category?: string | null,
  overrides?: Record<string, string> | null
): string {
  if (!category) return "Sin categoría";

  const key = String(category).trim();
  const override = overrides?.[key]?.trim();
  if (override) return override;

  if (isKnownCategory(key)) return getCategoryLabel(key);

  return key;
}
