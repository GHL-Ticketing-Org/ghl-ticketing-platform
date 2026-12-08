// lib/slugify.ts
// Convierte un título libre en un slug seguro para URL.
// Quita tildes, convierte ñ -> n, elimina símbolos y espacios repetidos.

export function slugify(value: string): string {
  return (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // tildes y diéresis
    .replace(/ñ/gi, "n")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}
