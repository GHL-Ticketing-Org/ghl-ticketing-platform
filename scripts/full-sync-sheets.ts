// scripts/full-sync-sheets.ts
// ============================================================
// SCRIPT DE RÉPLICA TOTAL Y POBLADO DE GOOGLE SHEETS
// GHL LAGO TITICACA
// ============================================================

import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.join(process.cwd(), ".env.local") });
dotenv.config({ path: path.join(process.cwd(), ".env") });

import { syncDatabaseToSheetsFull } from "../lib/google-sheets";

async function main() {
  console.log("==================================================");
  console.log("INICIANDO REPLICA TOTAL: BD SUPABASE -> GOOGLE SHEETS");
  console.log("==================================================");

  try {
    const stats = await syncDatabaseToSheetsFull();
    console.log("\nREPLICA EXITOSA:");
    console.log(`- Eventos sincronizados: ${stats.eventsCount}`);
    console.log(`- Ordenes sincronizadas: ${stats.ordersCount}`);
    console.log(`- Tickets sincronizados: ${stats.ticketsCount}`);
    console.log(`- Consumos sincronizados: ${stats.consumosCount}`);
    console.log(`- Usuarios sincronizados: ${stats.usersCount}`);
    console.log("\nDashboard y formatos de Google Sheets aplicados correctamente.");
    process.exit(0);
  } catch (error: any) {
    console.error("\nError critico en replica de Google Sheets:", error);
    process.exit(1);
  }
}

main();
