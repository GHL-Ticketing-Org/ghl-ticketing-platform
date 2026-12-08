// components/portal/ConsumerAuthPanel.tsx
"use client";

import { useActionState, useState } from "react";
import { signIn } from "next-auth/react";
import { Loader2, LogIn, Mail, QrCode, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ForgotPasswordModal from "@/components/auth/ForgotPasswordModal";
import { lookupGuestOrder, type GuestLookupState } from "@/app/actions/guest";
import {
  requestAccountActivation,
  type ActivationState,
} from "@/app/actions/account";

type Tab = "login" | "activate" | "guest";

const TABS: { id: Tab; label: string }[] = [
  { id: "login", label: "Ingresar" },
  { id: "activate", label: "Activar cuenta" },
  { id: "guest", label: "Ver mi orden" },
];

export default function ConsumerAuthPanel() {
  const [tab, setTab] = useState<Tab>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);

  const [lookupState, lookupAction, lookupPending] = useActionState<
    GuestLookupState,
    FormData
  >(lookupGuestOrder, {});
  const [activationState, activationAction, activationPending] = useActionState<
    ActivationState,
    FormData
  >(requestAccountActivation, {});

  const handleLogin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginError(null);
    setIsLoggingIn(true);

    try {
      const result = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (result?.error) {
        setLoginError("Credenciales incorrectas. Verifica tu correo y contraseña.");
        return;
      }

      window.location.href = "/mi-cuenta";
    } catch {
      setLoginError("No pudimos iniciar sesión. Intenta nuevamente.");
    } finally {
      setIsLoggingIn(false);
    }
  };

  return (
    <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_20px_60px_-30px_rgba(11,25,56,0.35)] sm:p-6">
      <div className="mb-5 flex rounded-xl bg-[#F4F6F8] p-1">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`flex-1 rounded-lg px-3 py-2 text-[11px] font-semibold transition-all ${
              tab === item.id
                ? "bg-white text-[#0A1F2E] shadow-sm"
                : "text-slate-500 hover:text-[#0A1F2E]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "login" && (
        <form onSubmit={handleLogin} className="space-y-4">
          <div className="mb-1 flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#0F4C81]/10 text-[#0F4C81]">
              <LogIn className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#0A1F2E]">Inicia sesión</p>
              <p className="text-[11px] text-slate-400">Accede a tu historial y tus QR.</p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Correo electrónico
            </label>
            <Input
              type="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="tu-correo@ejemplo.com"
              className="h-11 rounded-xl bg-[#F8FAFC]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Contraseña
            </label>
            <Input
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              className="h-11 rounded-xl bg-[#F8FAFC]"
            />
            <div className="mt-2 text-right">
              <button
                type="button"
                onClick={() => setShowForgotPassword(true)}
                className="text-[11px] font-semibold text-[#0F4C81] hover:underline"
              >
                ¿Olvidaste tu contraseña?
              </button>
            </div>
          </div>

          {loginError && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-600">
              {loginError}
            </p>
          )}

          <Button
            type="submit"
            disabled={isLoggingIn}
            className="h-11 w-full rounded-xl bg-[#0F4C81] text-sm font-semibold text-white hover:bg-[#C5A059]"
          >
            {isLoggingIn ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Ingresando...
              </>
            ) : (
              <>
                <LogIn className="h-4 w-4" /> Ingresar a mi cuenta
              </>
            )}
          </Button>

          <p className="text-center text-[11px] text-slate-400">
            ¿Compraste como invitado? Usa la pestaña{" "}
            <button
              type="button"
              onClick={() => setTab("guest")}
              className="font-semibold text-[#0F4C81] hover:underline"
            >
              Ver mi orden
            </button>
            .
          </p>
        </form>
      )}

      {tab === "activate" && (
        <form action={activationAction} className="space-y-4">
          <div className="mb-1 flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
              <ShieldCheck className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#0A1F2E]">Activa tu cuenta</p>
              <p className="text-[11px] text-slate-400">
                Usa el correo con el que compraste.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Correo de compra
            </label>
            <Input
              type="email"
              name="email"
              required
              placeholder="tu-correo@ejemplo.com"
              className="h-11 rounded-xl bg-[#F8FAFC]"
            />
          </div>

          {activationState.error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-600">
              {activationState.error}
            </p>
          )}
          {activationState.success && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-[11px] font-medium text-emerald-700">
              {activationState.message}
            </p>
          )}

          <Button
            type="submit"
            disabled={activationPending}
            className="h-11 w-full rounded-xl bg-[#0F4C81] text-sm font-semibold text-white hover:bg-[#C5A059]"
          >
            {activationPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Enviando enlace...
              </>
            ) : (
              <>
                <Mail className="h-4 w-4" /> Enviarme el enlace de activación
              </>
            )}
          </Button>

          <p className="text-[11px] leading-relaxed text-slate-400">
            Si compraste hace meses con este correo, tus tickets aparecerán
            automáticamente en tu historial al activar la cuenta.
          </p>
        </form>
      )}

      {tab === "guest" && (
        <form action={lookupAction} className="space-y-4">
          <div className="mb-1 flex items-center gap-2">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#0A1F2E]/[0.06] text-[#0A1F2E]">
              <QrCode className="h-4 w-4" />
            </span>
            <div>
              <p className="text-sm font-bold text-[#0A1F2E]">Ver mi orden</p>
              <p className="text-[11px] text-slate-400">
                Consulta una compra puntual sin crear cuenta.
              </p>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Código de orden
            </label>
            <Input
              name="code"
              required
              placeholder="ORD-GALA-2026-00001"
              className="h-11 rounded-xl bg-[#F8FAFC] font-mono text-[12px]"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Correo de compra
            </label>
            <Input
              type="email"
              name="email"
              required
              placeholder="tu-correo@ejemplo.com"
              className="h-11 rounded-xl bg-[#F8FAFC]"
            />
          </div>

          {lookupState.error && (
            <p className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-600">
              {lookupState.error}
            </p>
          )}

          <Button
            type="submit"
            disabled={lookupPending}
            className="h-11 w-full rounded-xl bg-[#0F4C81] text-sm font-semibold text-white hover:bg-[#C5A059]"
          >
            {lookupPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Buscando...
              </>
            ) : (
              <>
                <QrCode className="h-4 w-4" /> Ver mis tickets
              </>
            )}
          </Button>

          <p className="text-[11px] leading-relaxed text-slate-400">
            Solo verás la orden consultada, no el historial completo. El código
            y el correo deben coincidir.
          </p>
        </form>
      )}

      {showForgotPassword && (
        <ForgotPasswordModal
          open={showForgotPassword}
          onOpenChange={setShowForgotPassword}
        />
      )}
    </div>
  );
}
