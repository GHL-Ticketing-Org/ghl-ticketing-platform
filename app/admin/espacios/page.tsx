// app/admin/espacios/page.tsx
// ============================================================
// GESTIÓN DE ESPACIOS — CARGA SERVER-SIDE
// La tabla se hidrata con los datos de Prisma (incluye inactivos y el
// conteo de eventos) y el cliente refresca tras cada mutación.
// ============================================================

import { listVenuesForTable } from "@/lib/venues";
import VenuesManager from "./VenuesManager";

export const dynamic = "force-dynamic";

export default async function AdminVenuesPage() {
  // Solo los campos de la tabla + 2 miniaturas por espacio.
  const venues = await listVenuesForTable();

  return <VenuesManager initialVenues={venues} />;
}
