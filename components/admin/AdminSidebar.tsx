// components/admin/AdminSidebar.tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "next-auth/react";
import {
  CalendarDays,
  FileSpreadsheet,
  Home,
  LayoutDashboard,
  LogOut,
  Package,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Store,
  Ticket,
  Truck,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    label: "Operación",
    items: [
      { href: "/admin", label: "Órdenes", icon: LayoutDashboard },
      { href: "/admin/eventos", label: "Eventos", icon: CalendarDays },
      { href: "/admin/logistica", label: "Logística", icon: Truck },
      { href: "/admin/tickets", label: "Tickets", icon: Ticket },
    ],
  },
  {
    label: "Catálogo",
    items: [
      { href: "/admin/espacios", label: "Espacios", icon: Store },
      { href: "/admin/catalogo", label: "Catálogo", icon: Package },
      { href: "/admin/contenido", label: "CMS Contenido", icon: SlidersHorizontal },
      { href: "/admin/resenas", label: "Reseñas", icon: Star },
    ],
  },
  {
    label: "Personas",
    items: [{ href: "/admin/usuarios", label: "Usuarios", icon: Users }],
  },
  {
    label: "Sistema",
    items: [
      { href: "/admin/reportes", label: "Reportes", icon: FileSpreadsheet },
      { href: "/admin/auditoria", label: "Auditoría", icon: ShieldCheck },
    ],
  },
];

const COORDINATOR_NAV_GROUPS: NavGroup[] = [
  {
    label: "Operación",
    items: [
      { href: "/coordinador", label: "Órdenes", icon: LayoutDashboard },
      { href: "/coordinador/tickets", label: "Tickets", icon: Ticket },
    ],
  },
];

interface AdminSidebarProps {
  name: string;
  role: string;
  initials: string;
  variant?: "admin" | "coordinator";
}

export default function AdminSidebar({
  name,
  role,
  initials,
  variant = "admin",
}: AdminSidebarProps) {
  const pathname = usePathname();
  const groups = variant === "coordinator" ? COORDINATOR_NAV_GROUPS : NAV_GROUPS;
  const homeHref = variant === "coordinator" ? "/coordinador" : "/admin";

  const isActive = (href: string) =>
    href === "/admin" || href === "/coordinador"
      ? pathname === href
      : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside className="hidden h-full w-[260px] shrink-0 flex-col bg-[#0B1938] md:flex">
      {/* Marca */}
      <div className="flex h-16 items-center gap-2 border-b border-white/[0.07] px-6">
        <Link href={homeHref} className="flex items-baseline gap-1.5">
          <span className="text-[22px] font-extrabold tracking-tight text-white">GHL</span>
          <span className="text-[9px] font-bold uppercase tracking-[0.22em] text-[#4F7DFF]">
            Titicaca
          </span>
        </Link>
        <Link
          href="/"
          title="Volver a la web"
          aria-label="Volver a la web"
          className="ml-auto grid h-8 w-8 place-items-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-white"
        >
          <Home className="h-4 w-4" />
        </Link>
        <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
      </div>

      {/* Navegación */}
      <nav className="flex-1 overflow-y-auto px-3 py-5">
        {groups.map((group) => (
          <div key={group.label} className="mb-6 last:mb-0">
            <p className="mb-2 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/35">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition-colors",
                      active
                        ? "bg-white/[0.06] text-white"
                        : "text-slate-400 hover:bg-white/[0.04] hover:text-white"
                    )}
                  >
                    {active && (
                      <span className="absolute left-0 top-1/2 h-5 w-[3px] -translate-y-1/2 rounded-r-full bg-[#1D5BFF]" />
                    )}
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        active ? "text-[#6C93FF]" : "text-slate-500"
                      )}
                    />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Usuario */}
      <div className="border-t border-white/[0.07] p-3">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.04] p-3">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#1D5BFF] to-[#10B981] text-[11px] font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-semibold text-white">{name}</p>
            <p className="truncate text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              {role}
            </p>
          </div>
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            title="Cerrar sesión"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-white/[0.06] hover:text-rose-400"
          >
            <LogOut className="h-4 w-4" />
            <span className="sr-only">Cerrar sesión</span>
          </button>
        </div>
      </div>
    </aside>
  );
}
