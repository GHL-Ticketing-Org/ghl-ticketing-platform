#!/usr/bin/env tsx
// scripts/update-staff-passwords.ts
// ============================================================
// ACTUALIZACIÓN DE CONTRASEÑAS DEL PERSONAL (STAFF)
//
// Uso:
//   SUPERADMIN_PASSWORD="..." COORDINATOR_PASSWORD="..." \
//   SCANNER_PASSWORD="..."   WAITER_PASSWORD="..." \
//   npx tsx scripts/update-staff-passwords.ts
//
// - No guarda contraseñas en el repositorio: se leen del entorno.
// - Carga .env.local / .env (prioridad a .env.local) para DATABASE_URL.
// - Solo actualiza usuarios existentes; informa los que no encuentre.
// - Fuerza isActive = true para no dejar cuentas bloqueadas por error.
//
// Flags:
//   --dry-run   Muestra qué usuarios cambiaría sin escribir en la BD.
// ============================================================

import { config as loadDotenv } from "dotenv";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

for (const file of [".env.local", ".env"]) {
  const full = resolve(process.cwd(), file);
  if (existsSync(full)) loadDotenv({ path: full, override: false, quiet: true });
}

interface StaffTarget {
  envVar: string;
  email: string;
  role: string;
  label: string;
}

const TARGETS: StaffTarget[] = [
  { envVar: "SUPERADMIN_PASSWORD", email: "superadmin@ghl.com", role: "SUPERADMIN", label: "Superadmin" },
  { envVar: "COORDINATOR_PASSWORD", email: "coordinador@ghl.com", role: "COORDINATOR", label: "Coordinador" },
  { envVar: "SCANNER_PASSWORD", email: "scanner@ghl.com", role: "SCANNER", label: "Scanner" },
  { envVar: "WAITER_PASSWORD", email: "mozo@ghl.com", role: "WAITER", label: "Mozo" },
];

const MIN_LENGTH = 10;
const BCRYPT_ROUNDS = 10;
const dryRun = process.argv.includes("--dry-run");

function fail(message: string): never {
  console.error(`[passwords] ${message}`);
  process.exit(1);
}

async function main() {
  const missing = TARGETS.filter((t) => !process.env[t.envVar]?.trim()).map((t) => t.envVar);
  if (missing.length > 0) {
    fail(
      `Faltan variables de entorno: ${missing.join(", ")}.\n` +
        "Ejemplo (PowerShell):\n" +
        '  $env:SUPERADMIN_PASSWORD="..."; $env:COORDINATOR_PASSWORD="..."; ' +
        '$env:SCANNER_PASSWORD="..."; $env:WAITER_PASSWORD="..."\n' +
        "  npx tsx scripts/update-staff-passwords.ts"
    );
  }

  for (const target of TARGETS) {
    const value = process.env[target.envVar]!.trim();
    if (value.length < MIN_LENGTH) {
      fail(`${target.envVar} debe tener al menos ${MIN_LENGTH} caracteres.`);
    }
  }

  const prisma = new PrismaClient();
  const results: { email: string; ok: boolean; detail: string }[] = [];

  try {
    for (const target of TARGETS) {
      const password = process.env[target.envVar]!.trim();
      const user = await prisma.user.findFirst({
        where: { email: { equals: target.email, mode: "insensitive" } },
        select: { id: true, email: true, role: { select: { name: true } } },
      });

      if (!user) {
        results.push({ email: target.email, ok: false, detail: "Usuario no existe" });
        console.log(`SKIP  ${target.email} — no existe en la base de datos.`);
        continue;
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

      if (dryRun) {
        console.log(`DRY   ${target.email} (rol ${user.role.name}) sería actualizado.`);
        results.push({ email: target.email, ok: true, detail: "dry-run" });
        continue;
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash, isActive: true },
      });

      const roleNote = user.role.name === target.role ? "" : ` (rol actual: ${user.role.name})`;
      console.log(`OK    ${target.email}${roleNote}`);
      results.push({ email: target.email, ok: true, detail: "actualizado" });
    }
  } finally {
    await prisma.$disconnect();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(
    `\n[passwords] ${results.length - failed.length}/${results.length} actualizados${dryRun ? " (dry-run)" : ""}.`
  );
  if (failed.length > 0) {
    console.log(`[passwords] No actualizados: ${failed.map((f) => f.email).join(", ")}`);
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  console.error("[passwords] Error inesperado:", (error as Error)?.message || error);
  process.exitCode = 1;
});
