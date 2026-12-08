// app/mozos/page.tsx
import { auth } from "@/auth"; // <-- OJO AQUÍ: Ajusta esta ruta a donde tengas tu función auth (ej: "@/lib/auth" o "@/auth.config")
import { redirect } from "next/navigation";
import MozosClient from "./MozosClient";

export const dynamic = "force-dynamic";

export default async function MozosPage() {
  // ✅ En NextAuth v5, la función para el servidor es `auth()`
  const session = await auth();

  // Validación de seguridad en el servidor
  if (!session || session.user?.role !== "WAITER") {
    redirect("/login");
  }

  // Pasamos la sesión al componente cliente
  return <MozosClient session={session} />;
}