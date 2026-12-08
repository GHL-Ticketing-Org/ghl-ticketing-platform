// instrumentation.ts
// ============================================================
// Se ejecuta una vez al iniciar el servidor Next.js.
// Valida las variables de entorno y deja en los logs exactamente
// qué falta y dónde se configura (sin imprimir secretos).
//
// No lanza: la app sigue viva, pero cada función que necesite una
// variable ausente lanzará un EnvError con el mismo detalle.
// ============================================================

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { validateEnvironment, formatEnvReport } = await import("./lib/env");
  const report = validateEnvironment({ mode: "runtime" });

  if (report.ok) {
    console.log(`[env] ${formatEnvReport(report)}`);
    return;
  }

  const fatal = report.issues.filter((issue) => issue.severity !== "warning");
  console.error(
    [
      "",
      "============================================================",
      `[env] CONFIGURACIÓN INCOMPLETA (${fatal.length} problema(s))`,
      "============================================================",
      formatEnvReport(report),
      "============================================================",
      "Corrige estas variables en Vercel → Settings → Environment Variables",
      "y vuelve a desplegar. Verificación local: npm run config:check",
      "",
    ].join("\n")
  );
}
