// app/scanner/page.tsx
import { auth } from "@/auth"; // Ajusta la ruta si es necesario (ej: "@/lib/auth")
import { redirect } from "next/navigation";
import ScannerClient from "./ScannerClient";

export const dynamic = "force-dynamic";

export default async function ScannerPage() {
  // ✅ Validación de sesión en el servidor (evita el error en Vercel)
  const session = await auth();

  // Validación de seguridad: solo SCANNER o SUPERADMIN pueden escanear
  if (!session || (session.user?.role !== "SCANNER" && session.user?.role !== "SUPERADMIN")) {
    redirect("/login");
  }

  // Pasamos la sesión al componente cliente
  return <ScannerClient session={session} />;
}