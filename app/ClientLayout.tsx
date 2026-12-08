// app/ClientLayout.tsx
// ============================================================
// CLIENT LAYOUT — SESSION PROVIDER & CONTEXTO GLOBAL
//
// Permite que useSession() funcione en cualquier componente cliente
// (CheckoutModal, Headers, navegacion, etc.)
// ============================================================

"use client";

import { ReactNode, useEffect } from "react";
import { usePathname } from "next/navigation";
import { SessionProvider } from "next-auth/react";
import { toast } from "sonner";

export default function ClientLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // Mensaje opcional: un usuario de staff expulsado de /mi-cuenta
  // aterriza en su panel con "?welcome=staff" y ve este aviso.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("welcome") !== "staff") return;

    toast.success("Has ingresado a tu panel operativo", { id: "staff-welcome" });

    url.searchParams.delete("welcome");
    window.history.replaceState({}, "", `${url.pathname}${url.search}${url.hash}`);
  }, [pathname]);

  return <SessionProvider>{children}</SessionProvider>;
}
