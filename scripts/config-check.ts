#!/usr/bin/env tsx
// scripts/config-check.ts
// ============================================================
// VERIFICACIÓN DE VARIABLES DE ENTORNO (CLI)
//
// Uso:
//   npm run config:check
//   npm run config:check -- --json
//   npm run config:check -- --development   (relaja las de producción)
//
// Carga .env.local y .env (en ese orden de prioridad) y valida que
// todas las variables obligatorias existan y tengan formato correcto.
// Nunca imprime valores secretos.
// ============================================================

import { config as loadDotenv, parse as parseDotenv } from "dotenv";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  ENV_VARS,
  UNUSED_ENV_VARS,
  formatEnvReport,
  jsonEnvReport,
  validateEnvironment,
} from "../lib/env";

const KNOWN_NAMES = new Set<string>([
  ...ENV_VARS.map((spec) => spec.name),
  ...UNUSED_ENV_VARS,
  // Variables de plataforma / Next.js que no se configuran a mano.
  "NODE_ENV",
  "NEXT_RUNTIME",
  "VERCEL",
  "VERCEL_URL",
  "VERCEL_ENV",
  "VERCEL_PROJECT_PRODUCTION_URL",
  "VERCEL_OIDC_TOKEN",
  "PORT",
  "TZ",
]);

const args = new Set(process.argv.slice(2));
const asJson = args.has("--json");
const development = args.has("--development");

if (args.has("--help") || args.has("-h")) {
  console.log(`Verificación de variables de entorno

  npm run config:check                 Valida como producción (estricto)
  npm run config:check -- --development  Ignora las variables solo de producción
  npm run config:check -- --json       Salida JSON para CI

Carga .env.local y .env (prioridad a .env.local). No imprime secretos.`);
  process.exit(0);
}

// 1. Cargar archivos locales (sin sobreescribir lo que ya está en el entorno).
const candidates = [".env.local", ".env"];
const loadedFiles: string[] = [];
for (const file of candidates) {
  const fullPath = resolve(process.cwd(), file);
  if (existsSync(fullPath)) {
    loadDotenv({ path: fullPath, override: false, quiet: true });
    loadedFiles.push(file);
  }
}

if (development) {
  // Forzamos el modo no estricto: NODE_ENV=production haría fallar las
  // variables que solo se usan al desplegar.
  process.env.NODE_ENV = "development";
}

const report = validateEnvironment({
  mode: development ? "runtime" : "cli",
});

// 2. Detectar variables desconocidas (posibles typos o nombres en español).
const unknown: string[] = [];
const seen = new Set<string>();
for (const file of candidates) {
  const fullPath = resolve(process.cwd(), file);
  if (!existsSync(fullPath)) continue;
  const parsed = parseDotenv(readFileSync(fullPath));
  for (const name of Object.keys(parsed)) {
    if (KNOWN_NAMES.has(name) || seen.has(name)) continue;
    seen.add(name);
    unknown.push(name);
  }
}

if (asJson) {
  console.log(
    JSON.stringify(
      {
        ...JSON.parse(jsonEnvReport(report)),
        loadedFiles,
        unknownVariables: unknown,
      },
      null,
      2
    )
  );
} else {
  console.log("GHL Ticketing — configuración de entorno");
  console.log(
    `Modo: ${development ? "desarrollo" : "producción (estricto)"}` +
      (loadedFiles.length > 0
        ? ` | Archivos: ${loadedFiles.join(", ")}`
        : " | Sin archivos .env locales (se usa el entorno del proceso)")
  );
  console.log("");
  console.log(formatEnvReport(report));

  if (unknown.length > 0) {
    console.log("");
    console.log("⚠ Variables no reconocidas (revisa si es un typo):");
    for (const name of unknown) console.log(`   · ${name}`);
  }

  console.log("");
  console.log(
    "Consejo: los nombres estándar están documentados en .env.example."
  );
}

process.exit(report.ok ? 0 : 1);
