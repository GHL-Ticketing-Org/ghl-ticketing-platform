// components/admin/SidebarNav.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Ticket,
  ChevronRight,
  Calendar,
  Package,
  Store,
  FileSpreadsheet,
  ShieldCheck,
  Sliders,
  Star,
} from "lucide-react";

export default function SidebarNav({ isAdmin = true }: { isAdmin?: boolean }) {
  const pathname = usePathname();

  const links = isAdmin
    ? [
        { href: "/admin", label: "Órdenes", icon: LayoutDashboard },
        { href: "/admin/eventos", label: "Eventos", icon: Calendar },
        { href: "/admin/espacios", label: "Espacios", icon: Store },
        { href: "/admin/catalogo", label: "Catálogo", icon: Package },
        { href: "/admin/logistica", label: "Logística", icon: Package },
        { href: "/admin/contenido", label: "CMS Contenido", icon: Sliders },
        { href: "/admin/resenas", label: "Reseñas Google", icon: Star },
        { href: "/admin/reportes", label: "Reportes / Cierre", icon: FileSpreadsheet },
        { href: "/admin/usuarios", label: "Usuarios", icon: Users },
        { href: "/admin/tickets", label: "Tickets", icon: Ticket },
        { href: "/admin/auditoria", label: "Log Auditoría", icon: ShieldCheck },
      ]
    : [
        { href: "/coordinador", label: "Órdenes", icon: LayoutDashboard },
        { href: "/coordinador/tickets", label: "Tickets", icon: Ticket },
      ];

  return (
    <nav className="space-y-1.5">
      {links.map((link) => {
        const isActive = pathname === link.href;

        return (
          <Link
            key={link.href}
            href={link.href}
            className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border transition-colors group ${
              isActive
                ? "bg-blue-50 border-blue-100 text-[#0B1938]"
                : "border-transparent text-slate-500 hover:bg-gray-50 hover:text-[#0B1938]"
            }`}
          >
            <div className="flex items-center gap-3">
              <link.icon className={`w-4 h-4 ${isActive ? "text-[#1D5BFF]" : "text-slate-400"}`} />
              <span className="font-semibold text-sm">{link.label}</span>
            </div>
            <ChevronRight
              className={`w-4 h-4 transition-colors ${
                isActive ? "text-[#1D5BFF]" : "text-transparent group-hover:text-slate-400"
              }`}
            />
          </Link>
        );
      })}
    </nav>
  );
}
