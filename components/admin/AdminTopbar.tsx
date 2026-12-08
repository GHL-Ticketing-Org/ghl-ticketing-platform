// components/admin/AdminTopbar.tsx
"use client";

import Link from "next/link";
import { Fragment } from "react";
import { usePathname } from "next/navigation";
import { Bell, Home, Search } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";

const LABELS: Record<string, string> = {
  admin: "Admin",
  eventos: "Eventos",
  crear: "Crear",
  ordenes: "Órdenes",
  usuarios: "Usuarios",
  espacios: "Espacios",
  catalogo: "Catálogo",
  logistica: "Logística",
  contenido: "CMS",
  resenas: "Reseñas",
  reportes: "Reportes",
  auditoria: "Auditoría",
  tickets: "Tickets",
};

function labelFor(segment: string): string {
  if (LABELS[segment]) return LABELS[segment];
  if (segment.length > 16) return "Detalle";
  return segment.charAt(0).toUpperCase() + segment.slice(1);
}

export default function AdminTopbar() {
  const pathname = usePathname();
  const segments = pathname.split("/").filter(Boolean);
  const homeHref = pathname.startsWith("/coordinador") ? "/coordinador" : "/admin";

  const crumbs = segments.map((segment, index) => ({
    label: labelFor(segment),
    href: `/${segments.slice(0, index + 1).join("/")}`,
  }));

  const items =
    crumbs.length === 1
      ? [crumbs[0], { label: "Inicio", href: homeHref }]
      : crumbs;

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-4 sm:px-6 lg:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <Link
          href="/admin"
          className="mr-1 flex items-baseline gap-1 md:hidden"
          aria-label="Ir al panel"
        >
          <span className="text-lg font-extrabold tracking-tight text-[#0B1938]">GHL</span>
          <span className="text-[8px] font-bold uppercase tracking-widest text-[#1D5BFF]">
            Titicaca
          </span>
        </Link>

        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="text-[13px]">
            {items.map((crumb, index) => {
              const isLast = index === items.length - 1;

              return (
                <Fragment key={`${crumb.href}-${index}`}>
                  <BreadcrumbItem>
                    {isLast ? (
                      <BreadcrumbPage className="font-semibold text-[#0B1938]">
                        {crumb.label}
                      </BreadcrumbPage>
                    ) : (
                      <BreadcrumbLink
                        render={<Link href={crumb.href} />}
                        className="text-slate-400 hover:text-[#1D5BFF]"
                      >
                        {crumb.label}
                      </BreadcrumbLink>
                    )}
                  </BreadcrumbItem>
                  {!isLast && <BreadcrumbSeparator className="text-slate-300" />}
                </Fragment>
              );
            })}
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <div className="flex items-center gap-2">
        <div className="hidden h-10 w-[300px] items-center gap-2 rounded-full border border-[#E2E8F0] bg-[#F4F6FA] px-4 md:flex">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            type="search"
            placeholder="Buscar órdenes, eventos o personas..."
            className="w-full bg-transparent text-[13px] text-[#0B1938] outline-none placeholder:text-slate-400"
          />
        </div>

        <button
          type="button"
          aria-label="Notificaciones"
          className="relative grid h-10 w-10 place-items-center rounded-full border border-[#E2E8F0] text-slate-500 transition-colors hover:border-[#1D5BFF]/30 hover:text-[#1D5BFF]"
        >
          <Bell className="h-4 w-4" />
          <span className="absolute right-2.5 top-2.5 h-1.5 w-1.5 rounded-full bg-[#10B981] ring-2 ring-white" />
        </button>

        <Link
          href="/"
          title="Volver a la web"
          aria-label="Volver a la web"
          className="grid h-10 w-10 place-items-center rounded-full border border-[#E2E8F0] text-slate-500 transition-colors hover:border-[#1D5BFF]/30 hover:text-[#1D5BFF]"
        >
          <Home className="h-4 w-4" />
        </Link>
      </div>
    </header>
  );
}
