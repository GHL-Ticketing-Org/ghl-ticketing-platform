// app/mi-cuenta/page.tsx
import Link from "next/link";
import Image from "next/image";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  Clock3,
  ExternalLink,
  LogOut,
  Mail,
  QrCode,
  ShoppingBag,
  Ticket,
  User,
} from "lucide-react";
import { auth, signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import { formatPrice } from "@/lib/utils";
import { buildOrderUrl, buildTicketUrl } from "@/lib/access-tokens";

export const dynamic = "force-dynamic";

function formatEventDate(date: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function formatPurchaseDate(date: Date): string {
  return new Intl.DateTimeFormat("es-PE", {
    timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function orderStatus(status: string): { label: string; className: string } {
  switch (status) {
    case "PAID":
      return {
        label: "Pagada",
        className: "border-emerald-200 bg-emerald-50 text-emerald-700",
      };
    case "PENDING":
    case "AWAITING_CONFIRMATION":
      return {
        label: "Pendiente",
        className: "border-amber-200 bg-amber-50 text-amber-700",
      };
    case "REFUNDED":
      return {
        label: "Reembolsada",
        className: "border-rose-200 bg-rose-50 text-rose-600",
      };
    case "CANCELLED":
      return {
        label: "Cancelada",
        className: "border-slate-200 bg-slate-100 text-slate-500",
      };
    default:
      return {
        label: status,
        className: "border-slate-200 bg-slate-50 text-slate-500",
      };
  }
}

// Panel operativo al que corresponde cada rol de staff.
const STAFF_PANELS: Record<string, string> = {
  SUPERADMIN: "/admin",
  COORDINATOR: "/coordinador",
  SCANNER: "/scanner",
  WAITER: "/mozos",
};

function PortalHeader({
  email,
  isConsumer,
}: {
  email: string;
  isConsumer: boolean;
}) {
  return (
    <header className="sticky top-0 z-50 bg-white/80 backdrop-blur-md border-b border-gray-200">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="group flex items-center gap-2">
          <span className="relative block h-9 w-9 shrink-0">
            <Image
              src="/images/Logo-final.png"
              alt="Hotel Lago Titicaca"
              fill
              sizes="36px"
              className="object-contain"
            />
          </span>
          <span className="text-[9px] font-black uppercase leading-tight tracking-[0.16em] text-[#0F4C81] transition-colors group-hover:text-[#C5A059]">
            Hotel Lago<br />Titicaca
          </span>
        </Link>

        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="hidden text-[11px] font-semibold uppercase tracking-wider text-slate-500 hover:text-[#0F4C81] sm:inline"
          >
            Cartelera
          </Link>
          <span className="hidden h-5 w-px bg-[#E2E8F0] sm:block" />
          <div className="hidden text-right sm:block">
            <p className="text-[11px] font-semibold text-[#0A1F2E]">{email}</p>
            {isConsumer && (
              <p className="text-[9px] font-bold uppercase tracking-wider text-[#10B981]">
                Cliente
              </p>
            )}
          </div>
          {isConsumer && (
            <Link
              href="/mi-cuenta/perfil"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0F4C81] px-3 text-[11px] font-semibold text-white transition-colors hover:bg-[#C5A059]"
            >
              <User className="h-3.5 w-3.5" />
              Mi Perfil
            </Link>
          )}
          <form
            action={async () => {
              "use server";
              await signOut({ redirectTo: "/acceso" });
            }}
          >
            <button
              type="submit"
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#E2E8F0] px-3 text-[11px] font-semibold text-slate-500 transition-colors hover:border-rose-200 hover:text-rose-500"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </form>
        </div>
      </div>
    </header>
  );
}

function StatCard({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  accent?: string;
}) {
  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-[0_1px_2px_rgba(11,25,56,0.04)]">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
          {label}
        </p>
        <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#0F4C81]/10 text-[#0F4C81]">
          {icon}
        </span>
      </div>
      <p className={`mt-2 text-2xl font-extrabold tabular-nums ${accent ?? "text-[#0A1F2E]"}`}>
        {value}
      </p>
    </div>
  );
}

export default async function MiCuentaPage() {
  let session;
  try {
    session = await auth();
  } catch {
    // SEGURIDAD: cookie corrupta o token inválido. Nunca dejar pasar sin sesión.
    redirect("/login?callbackUrl=/mi-cuenta");
  }

  // SEGURIDAD: exigir sesión activa (y un userId válido) para ver la cuenta.
  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/mi-cuenta");
  }

  // El portal /mi-cuenta es exclusivo de consumidores. Si es staff,
  // se le expulsa a su panel operativo antes de consultar datos.
  const role = session.user.role;
  const isConsumer = role === "CONSUMER";

  if (!isConsumer) {
    const panel = STAFF_PANELS[role];
    if (panel) redirect(`${panel}?welcome=staff`);
    redirect("/login?callbackUrl=/mi-cuenta");
  }

  const email = session.user.email ?? "";
  const userName = session.user.name || "Cliente";
  const firstName = userName.split(" ")[0];

  const orders = await prisma.order.findMany({
    where: email
      ? {
          OR: [
            { userId: session.user.id },
            { buyerEmail: { equals: email, mode: "insensitive" } },
          ],
        }
      : { userId: session.user.id },
    include: {
      event: {
        select: {
          title: true,
          startsAt: true,
          endsAt: true,
          coverImage: true,
          posterImage: true,
        },
      },
      tickets: {
        include: { zone: true },
        orderBy: { createdAt: "asc" },
      },
      items: {
        include: {
          zone: true,
          product: { include: { catalogItem: true } },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  const paidOrders = orders.filter((order) => order.status === "PAID");
  const totalSpent = paidOrders.reduce((sum, order) => sum + Number(order.total), 0);
  const activeTickets = orders.reduce(
    (sum, order) => sum + order.tickets.filter((ticket) => ticket.status === "VALID").length,
    0
  );
  const totalTickets = orders.reduce((sum, order) => sum + order.tickets.length, 0);

  return (
    <div className="portal-theme relative min-h-screen overflow-hidden bg-[#F4F6F8] font-sans text-[#0A1F2E]">
      {/* ESFERAS DE LUZ */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute top-[-10%] left-[-10%] h-[40vw] w-[40vw] rounded-full bg-[#0F4C81] opacity-10 blur-[120px] pointer-events-none"></div>
        <div className="absolute bottom-[-10%] right-[-10%] h-[30vw] w-[30vw] rounded-full bg-[#C5A059] opacity-10 blur-[120px] pointer-events-none"></div>
      </div>
      <PortalHeader email={email} isConsumer={isConsumer} />

      <main className="relative z-10 mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Encabezado */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0F4C81]">
              Portal del Cliente
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-[#0A1F2E] sm:text-3xl">
              Hola, {firstName}.
            </h1>
            <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-slate-500">
              <Mail className="h-3.5 w-3.5 text-slate-400" />
              {email}
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex h-10 w-fit items-center gap-2 rounded-xl bg-[#0F4C81] px-4 text-[12px] font-bold text-white transition-all duration-300 hover:bg-[#C5A059] hover:shadow-lg"
          >
            Ver cartelera
            <ArrowRight className="h-4 w-4" />
          </Link>
        </section>

        {/* Resumen */}
        <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            label="Compras"
            value={orders.length}
            icon={<ShoppingBag className="h-4 w-4" />}
          />
          <StatCard
            label="Tickets activos"
            value={activeTickets}
            icon={<Ticket className="h-4 w-4" />}
            accent="text-[#10B981]"
          />
          <StatCard
            label="Tickets totales"
            value={totalTickets}
            icon={<QrCode className="h-4 w-4" />}
          />
          <StatCard
            label="Total pagado"
            value={formatPrice(totalSpent)}
            icon={<CalendarDays className="h-4 w-4" />}
            accent="text-[#0F4C81]"
          />
        </section>

        {/* Historial de compras */}
        <section className="overflow-hidden rounded-2xl border border-[#E2E8F0] bg-white shadow-[0_1px_2px_rgba(11,25,56,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] px-5 py-4">
            <div>
              <h2 className="text-base font-extrabold tracking-tight text-[#0A1F2E]">
                Historial de compras
              </h2>
              <p className="mt-0.5 text-[12px] text-slate-500">
                Órdenes asociadas a {email}
              </p>
            </div>
            <span className="rounded-full border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1 text-[11px] font-semibold text-slate-500">
              {orders.length} {orders.length === 1 ? "orden" : "órdenes"}
            </span>
          </div>

          {orders.length === 0 ? (
            <div className="p-12 text-center">
              <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-[#0F4C81]/10 text-[#0F4C81]">
                <Ticket className="h-7 w-7" />
              </div>
              <h3 className="text-lg font-bold text-[#0A1F2E]">
                Todavía no tienes compras registradas
              </h3>
              <p className="mx-auto mt-2 max-w-md text-[12px] leading-relaxed text-slate-500">
                Cuando compres una entrada con este correo, aparecerá aquí
                automáticamente junto con sus códigos QR.
              </p>
              <Link
                href="/"
                className="mt-5 inline-flex h-10 items-center gap-2 rounded-xl bg-[#0F4C81] px-4 text-[12px] font-bold text-white transition-all duration-300 hover:bg-[#C5A059] hover:shadow-lg"
              >
                Ver próximos eventos
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left text-[13px]">
                <thead>
                  <tr className="bg-[#F8FAFC] text-[10px] font-bold uppercase tracking-wider text-slate-500">
                    <th scope="col" className="px-5 py-3 font-bold">
                      Fecha
                    </th>
                    <th scope="col" className="px-5 py-3 font-bold">
                      Evento
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-bold">
                      Total
                    </th>
                    <th scope="col" className="px-5 py-3 font-bold">
                      Estado
                    </th>
                    <th scope="col" className="px-5 py-3 text-right font-bold">
                      Tickets
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {orders.map((order) => {
                    const status = orderStatus(order.status);
                    const itemsSummary = order.items
                      .map((item) => {
                        const name =
                          item.zone?.name ||
                          item.product?.catalogItem?.name ||
                          (item.type === "TICKET" ? "Entrada" : "Consumo");
                        return `${item.quantity}x ${name}`;
                      })
                      .join(", ");

                    return (
                      <tr
                        key={order.id}
                        className="transition-colors hover:bg-[#F8FAFC]"
                      >
                        <td className="whitespace-nowrap px-5 py-4 align-top">
                          <span className="flex items-center gap-1.5 text-slate-600">
                            <Clock3 className="h-3.5 w-3.5 text-slate-400" />
                            {formatPurchaseDate(order.paidAt ?? order.createdAt)}
                          </span>
                          <span className="mt-1 block font-mono text-[10px] font-bold text-[#0F4C81]">
                            {order.code}
                          </span>
                        </td>

                        <td className="px-5 py-4 align-top">
                          <p className="font-semibold text-[#0A1F2E]">
                            {order.event.title}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                            <CalendarDays className="h-3 w-3 text-[#0F4C81]" />
                            {formatEventDate(order.event.startsAt)}
                          </p>
                          {itemsSummary && (
                            <p className="mt-1 line-clamp-1 text-[11px] text-slate-400">
                              {itemsSummary}
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-right align-top font-extrabold tabular-nums text-[#0A1F2E]">
                          {formatPrice(Number(order.total))}
                        </td>

                        <td className="px-5 py-4 align-top">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-semibold ${status.className}`}
                          >
                            {status.label}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-right align-top">
                          {order.tickets.length > 0 ? (
                            <Link
                              href={buildTicketUrl(order.tickets[0].code)}
                              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#0F4C81] px-3 text-[11px] font-bold text-white transition-all duration-300 hover:bg-[#C5A059] hover:shadow-lg"
                            >
                              <QrCode className="h-3.5 w-3.5" />
                              Ver Tickets
                            </Link>
                          ) : (
                            <Link
                              href={buildOrderUrl(order.code)}
                              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#0F4C81] px-3 text-[11px] font-bold text-white transition-all duration-300 hover:bg-[#C5A059] hover:shadow-lg"
                            >
                              Ver Tickets
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer className="flex flex-col items-center justify-between gap-3 border-t border-[#E2E8F0] py-6 text-[11px] text-slate-400 sm:flex-row">
          <p>Hotel GHL Lago Titicaca — Sistema de Ticketing</p>
          <Link href="/contacto" className="font-semibold text-[#0F4C81] hover:underline">
            ¿Necesitas ayuda?
          </Link>
        </footer>
      </main>
    </div>
  );
}
