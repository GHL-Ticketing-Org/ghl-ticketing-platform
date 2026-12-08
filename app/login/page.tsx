// app/login/page.tsx
"use client";

import { Suspense, useState } from "react";
import { signIn, signOut, getSession } from "next-auth/react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import { Lock, Mail, Loader2, ChevronLeft, Ticket, ShieldCheck } from "lucide-react";
import ConsumerPortalLanding from "@/components/portal/ConsumerPortalLanding";
import ForgotPasswordModal from "@/components/auth/ForgotPasswordModal";

/** Panel destino según el rol devuelto por la sesión. */
const PANEL_BY_ROLE: Record<string, string> = {
  SUPERADMIN: "/admin",
  COORDINATOR: "/coordinador",
  SCANNER: "/scanner",
  WAITER: "/mozos",
  CONSUMER: "/mi-cuenta",
};

/** Solo aceptamos rutas internas: nada de //evil.com, /api ni /login (bucle). */
function safeCallback(raw: string): string | null {
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return null;
  if (raw === "/login" || raw.startsWith("/login?") || raw.startsWith("/login/")) return null;
  if (raw.startsWith("/api/")) return null;
  return raw;
}

function LoginForm() {
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") || "";
  const isConsumerFlow = callbackUrl.includes("/mi-cuenta");

  const [loading, setLoading] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [crossRoleError, setCrossRoleError] = useState<string | null>(null);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setCrossRoleError(null);

    try {
      const res = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (!res || res.error || res.ok === false) {
        toast.error("Credenciales incorrectas. Verifica tu correo y contraseña.");
        setLoading(false);
        return;
      }

      // La cookie de sesión ya viene en la respuesta de signIn; leemos el rol.
      let session = await getSession();
      if (!session?.user) {
        // Reintento corto por si el navegador aún no aplicó la cookie.
        await new Promise((resolve) => setTimeout(resolve, 250));
        session = await getSession();
      }

      const role = (session?.user as { role?: string } | undefined)?.role;

      // Sin rol verificable no se permite avanzar (evita sesiones ambiguas).
      if (!session?.user || !role) {
        await signOut({ redirect: false });
        setCrossRoleError(
          "No pudimos verificar tu sesión. Vuelve a iniciar sesión."
        );
        toast.error("No pudimos verificar tu sesión.");
        setLoading(false);
        return;
      }

      const isConsumerRole = role === "CONSUMER";
      const panel = PANEL_BY_ROLE[role] ?? "/";

      // ── BLOQUEO CRUZADO DE ROLES ──────────────────────────
      // El portal de cliente es solo para CONSUMER y el portal de staff
      // es solo para roles operativos. Si hay cruce, se cierra la sesión
      // inmediatamente y no se permite avanzar.
      const tryingWrongPortal =
        (isConsumerFlow && !isConsumerRole) || (!isConsumerFlow && isConsumerRole);

      if (tryingWrongPortal) {
        await signOut({ redirect: false });
        const message = "No tienes permisos para acceder a este portal";
        setCrossRoleError(message);
        toast.error(message);
        setLoading(false);
        return;
      }

      const requested = safeCallback(callbackUrl);
      // Destino explícito: callbackUrl válido > panel del rol > home.
      // Si el rol no puede entrar a la ruta pedida, el middleware lo corrige.
      const destination = requested ?? panel;

      toast.success("Bienvenido al sistema");
      // Navegación dura y explícita: no dependemos de redirecciones automáticas.
      window.location.replace(destination);
    } catch (error) {
      toast.error("Error inesperado al iniciar sesión.");
      setLoading(false);
    }
  };

  if (isConsumerFlow) {
    return <ConsumerPortalLanding />;
  }

  return (
    <div className="relative min-h-screen bg-[#F4F6F8] overflow-hidden flex items-center justify-center px-4 py-16 font-sans text-[#0A1F2E]">
      {/* ESFERAS DE LUZ */}
      <div aria-hidden="true" className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vw] bg-[#0F4C81] rounded-full blur-[120px] opacity-20 pointer-events-none"></div>
      <div aria-hidden="true" className="absolute bottom-[-10%] right-[-10%] w-[30vw] h-[30vw] bg-[#C5A059] rounded-full blur-[120px] opacity-20 pointer-events-none"></div>

      {/* VOLVER */}
      <Link
        href="/acceso"
        className="absolute left-4 top-6 z-20 inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-gray-600 transition-colors hover:text-[#0F4C81] sm:left-8"
      >
        <ChevronLeft className="h-4 w-4" />
        Volver a selección de perfil
      </Link>

      {/* TARJETA */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: "easeOut" }}
        className="relative z-10 w-full max-w-md"
      >
        <div className="relative z-10 w-full max-w-md p-8 bg-white/60 backdrop-blur-2xl border border-white/60 shadow-[0_8px_30px_rgb(0,0,0,0.08)] rounded-3xl">
          {/* ENCABEZADO */}
          <div className="mb-7 text-center">
            <Link href="/" className="group mb-5 inline-flex items-center gap-2.5">
              <span className="relative block h-12 w-12 shrink-0">
                <Image
                  src="/images/Logo-final.png"
                  alt="Hotel Lago Titicaca"
                  fill
                  sizes="48px"
                  className="object-contain"
                />
              </span>
              <span className="text-left text-[10px] font-black uppercase leading-tight tracking-[0.18em] text-[#0F4C81] transition-colors group-hover:text-[#C5A059]">
                Hotel Lago<br />Titicaca
              </span>
            </Link>

            {isConsumerFlow ? (
              <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#0F4C81]/15 bg-[#0F4C81]/5 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#0F4C81]">
                <Ticket className="h-3.5 w-3.5" />
                <span>Portal de Clientes</span>
              </div>
            ) : (
              <div className="mx-auto mb-3 inline-flex items-center gap-1.5 rounded-full border border-[#C5A059]/35 bg-[#C5A059]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-widest text-[#A9822F]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Personal Autorizado</span>
              </div>
            )}

            <h1 className="font-display text-3xl uppercase tracking-wide text-[#0A1F2E]">
              {isConsumerFlow ? "Iniciar Sesión" : "Acceso Staff"}
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-gray-600">
              {isConsumerFlow
                ? "Ingresa con tu correo y contraseña para gestionar tus entradas."
                : "Ingresa tus credenciales para gestionar los eventos."}
            </p>
          </div>

          {/* FORMULARIO */}
          {crossRoleError && (
            <div className="mb-5 rounded-xl border border-red-300 bg-red-50 p-3 text-center text-xs font-bold text-red-600">
              {crossRoleError}
            </div>
          )}
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-gray-600">
                Correo Electrónico
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F8] py-3 pl-10 pr-4 text-[15px] font-medium text-[#0A1F2E] outline-none transition-all placeholder:text-slate-400 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                  placeholder={isConsumerFlow ? "tu-correo@ejemplo.com" : "staff@ghl.com"}
                />
              </div>
            </div>

            <div>
              <label className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-gray-600">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F8] py-3 pl-10 pr-4 text-[15px] font-medium text-[#0A1F2E] outline-none transition-all placeholder:text-slate-400 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
                  placeholder="••••••••"
                />
              </div>
              <div className="mt-2 text-right">
                <button
                  type="button"
                  onClick={() => setShowForgotPassword(true)}
                  className="text-[11px] font-semibold text-[#0F4C81] transition-colors hover:text-[#C5A059] hover:underline"
                >
                  ¿Olvidaste tu contraseña?
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="mt-2 flex w-full items-center justify-center gap-2 py-4 rounded-xl font-bold text-white transition-all duration-300 bg-[#0F4C81] hover:bg-[#C5A059] hover:shadow-lg shadow-[#0F4C81]/30 disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="h-5 w-5 animate-spin" /> Verificando...
                </>
              ) : isConsumerFlow ? (
                "Ingresar a Mi Cuenta"
              ) : (
                "Ingresar al Panel"
              )}
            </button>
          </form>
        </div>

        <p className="mt-6 text-center text-[11px] text-gray-600">
          Hotel GHL Lago Titicaca — Sistema de Ticketing
        </p>
      </motion.div>

      {showForgotPassword && (
        <ForgotPasswordModal
          open={showForgotPassword}
          onOpenChange={setShowForgotPassword}
        />
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="relative min-h-screen bg-[#F4F6F8] overflow-hidden flex items-center justify-center">
          <div aria-hidden="true" className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vw] bg-[#0F4C81] rounded-full blur-[120px] opacity-20 pointer-events-none"></div>
          <div aria-hidden="true" className="absolute bottom-[-10%] right-[-10%] w-[30vw] h-[30vw] bg-[#C5A059] rounded-full blur-[120px] opacity-20 pointer-events-none"></div>
          <Loader2 className="relative z-10 h-8 w-8 animate-spin text-[#0F4C81]" />
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
