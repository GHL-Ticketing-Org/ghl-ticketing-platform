// app/admin/layout.tsx
import { auth } from "@/auth";
import { redirect } from "next/navigation";
import AdminSidebar from "@/components/admin/AdminSidebar";
import AdminTopbar from "@/components/admin/AdminTopbar";

// Seguridad: nunca cachear el panel de administración entre usuarios.
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await auth();

  // Defensa en profundidad: el middleware ya bloquea, pero el layout
  // vuelve a validar el rol en el servidor antes de renderizar nada.
  if (!session?.user || session.user.role !== "SUPERADMIN") {
    redirect("/login");
  }

  const nombre = session.user.name || "Administrador";
  const role = session.user.role;
  const roleLabel = role === "SUPERADMIN" ? "Superadmin" : role;
  const iniciales = nombre
    .split(" ")
    .map((part) => part[0])
    .join("")
    .substring(0, 2)
    .toUpperCase();

  return (
    <div className="admin-theme flex h-screen w-full overflow-hidden bg-background font-sans text-foreground">
      <AdminSidebar name={nombre} role={roleLabel} initials={iniciales} />

      <div className="flex min-w-0 flex-1 flex-col">
        <AdminTopbar />
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
