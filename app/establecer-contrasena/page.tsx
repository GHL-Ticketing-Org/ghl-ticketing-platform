// app/establecer-contrasena/page.tsx
// ============================================================
// PAGINA DE ACTIVACION DE CUENTA CONSUMER
//
// El cliente llega desde el correo de bienvenida con ?token=...
// Muestra un formulario para elegir su contrasena.
// Llama a /api/auth/set-password con el token y la nueva contrasena.
// Paleta GHL: Azul #0F4C81, Dorado #C5A059, Gris #F4F6F8, Azul Oscuro #0A1F2E.
// Sin emojis en el codigo ni en los textos.
// ============================================================

"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Loader2, CheckCircle2, AlertCircle, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import Image from "next/image";

function SetPasswordForm() {
  const searchParams = useSearchParams();
  const router = useRouter();

  const token = searchParams.get("token");
  const isReset = searchParams.get("mode") === "reset";

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setError("No se encontro el token de activacion. Verifica el enlace recibido por correo.");
    }
  }, [token]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("La contrasena debe tener al menos 8 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Las contrasenas no coinciden. Verifica e intenta nuevamente.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });

      const data = await res.json();

      if (!res.ok || !data.success) {
        setError(data.error || "Ocurrio un error. Intenta nuevamente.");
        return;
      }

      setSuccess(true);
      // Redirigir al login tras 3 segundos
      setTimeout(() => router.push("/login"), 3000);
    } catch {
      setError("Error de conexion. Verifica tu internet e intenta nuevamente.");
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <div className="bg-white rounded-2xl shadow-xl p-10 max-w-md w-full text-center">
        <div className="bg-green-50 border border-green-200 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="w-8 h-8 text-green-600" />
        </div>
        <h1 className="text-2xl font-black text-[#0A1F2E] mb-3 uppercase tracking-tight">
          {isReset ? "Contraseña actualizada" : "Cuenta activada"}
        </h1>
        <p className="text-gray-500 text-sm leading-relaxed mb-6">
          {isReset
            ? "Tu nueva contraseña se guardó correctamente. Ya puedes iniciar sesión."
            : "Tu contrasena ha sido establecida correctamente. Seras redirigido al inicio de sesion en unos segundos."}
        </p>
        <Link
          href="/login"
          className="inline-block bg-[#0F4C81] hover:bg-[#0A1F2E] text-white font-bold px-8 py-3 rounded-xl text-sm uppercase tracking-wider transition-colors"
        >
          Ir al inicio de sesion
        </Link>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-xl overflow-hidden max-w-md w-full">
      {/* Encabezado institucional */}
      <div className="bg-[#0F4C81] p-8 pb-6">
        <div className="flex items-center gap-3 mb-4">
          <div className="relative h-10 w-10 shrink-0 rounded-lg bg-white p-1.5">
            <Image
              src="/images/Logo-final.png"
              alt="Hotel Lago Titicaca"
              fill
              sizes="40px"
              className="object-contain p-1"
            />
          </div>
          <div>
            <p className="text-[#C5A059] font-bold text-xs tracking-widest uppercase">Hotel Lago Titicaca</p>
            <p className="text-white/60 text-[10px] uppercase tracking-widest">Sistema de Ticketing</p>
          </div>
        </div>
        <h1 className="text-white font-black text-xl uppercase tracking-tight">
          {isReset ? "Restablece tu contraseña" : "Activa tu cuenta"}
        </h1>
        <p className="text-white/70 text-sm mt-1">
          {isReset
            ? "Crea una nueva contraseña para volver a acceder a tus tickets."
            : "Elige una contrasena para acceder a tus tickets y el historial de compras."}
        </p>
      </div>
      <div className="bg-[#C5A059] h-1" />

      {/* Formulario */}
      <div className="p-8">
        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-4 mb-6 flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
            <p className="text-red-700 text-sm leading-relaxed">{error}</p>
          </div>
        )}

        {!token ? (
          <p className="text-center text-gray-400 text-sm py-6">
            Enlace de activacion no valido. Por favor, revisa el correo recibido y vuelve a hacer clic en el boton.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                Nueva Contrasena
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimo 8 caracteres"
                  required
                  minLength={8}
                  className="w-full bg-[#F4F6F8] border border-gray-200 focus:border-[#0F4C81] rounded-xl px-4 py-3.5 pr-12 text-[#0A1F2E] text-sm outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  tabIndex={-1}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                Confirmar Contrasena
              </label>
              <input
                type={showPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite tu nueva contrasena"
                required
                minLength={8}
                className="w-full bg-[#F4F6F8] border border-gray-200 focus:border-[#0F4C81] rounded-xl px-4 py-3.5 text-[#0A1F2E] text-sm outline-none transition-colors"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full bg-[#0F4C81] hover:bg-[#0A1F2E] disabled:bg-[#0F4C81]/50 text-white font-black py-3.5 rounded-xl uppercase tracking-widest text-sm flex items-center justify-center gap-2 transition-colors min-h-[48px]"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  {isReset ? "Guardando..." : "Activando cuenta..."}
                </>
              ) : (
                isReset ? "Guardar nueva contraseña" : "Activar cuenta y guardar contrasena"
              )}
            </button>
          </form>
        )}

        <div className="mt-6 pt-5 border-t border-gray-100 text-center">
          <Link href="/login" className="text-xs text-gray-400 hover:text-[#0F4C81] transition-colors">
            Volver al inicio de sesion
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function SetPasswordPage() {
  return (
    <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-6">
      <Suspense
        fallback={
          <div className="bg-white rounded-2xl shadow-xl p-8 max-w-md w-full text-center">
            <Loader2 className="w-6 h-6 animate-spin text-[#0F4C81] mx-auto mb-2" />
            <p className="text-xs text-gray-400 uppercase tracking-wider">Cargando...</p>
          </div>
        }
      >
        <SetPasswordForm />
      </Suspense>
    </div>
  );
}
