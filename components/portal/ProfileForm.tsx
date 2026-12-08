// components/portal/ProfileForm.tsx
"use client";

import { useState, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { signOut, useSession } from "next-auth/react";
import { toast } from "sonner";
import {
  ArrowLeft,
  CheckCircle2,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  Pencil,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import {
  isValidPassword,
  PASSWORD_ERROR_MESSAGE,
} from "@/lib/utils";
import {
  isValidPhoneNumber,
  normalizePhoneNumber,
} from "@/lib/phone";

type InitialProfile = {
  name: string;
  email: string;
  phone: string;
  documentId: string;
};

type OtpSession = {
  token: string;
  destination: string;
  devCode?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DOCUMENT_RE = /^[A-Za-z0-9-]{5,20}$/;

const inputClass =
  "w-full rounded-xl border border-[#E2E8F0] bg-[#F4F6F8] px-4 py-3 text-[15px] text-[#0A1F2E] outline-none transition-all placeholder:text-slate-400 focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81] disabled:cursor-not-allowed disabled:opacity-60";

const primaryButtonClass =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0F4C81] px-5 py-3 text-[11px] font-bold uppercase tracking-widest text-white transition-all duration-300 hover:bg-[#C5A059] disabled:cursor-not-allowed disabled:opacity-50";

const secondaryButtonClass =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#0F4C81]/20 bg-white px-5 py-3 text-[11px] font-bold uppercase tracking-widest text-[#0F4C81] transition-colors hover:bg-[#0F4C81]/5 disabled:cursor-not-allowed disabled:opacity-50";

function ReadOnlyField({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <div className="flex h-[46px] items-center rounded-xl border border-[#E2E8F0] bg-[#F4F6F8] px-4 text-[14px] font-medium text-slate-600">
        <span className="truncate">{value}</span>
      </div>
    </div>
  );
}

async function postJson(url: string, body: Record<string, unknown>) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || "No pudimos procesar la solicitud.");
  }
  return data;
}

async function requestOtp(
  purpose: "profile" | "email" | "password" | "phone",
  payload: Record<string, unknown>
): Promise<OtpSession> {
  const data = await postJson("/api/user/profile/otp", { purpose, ...payload });
  return {
    token: data.otpToken,
    destination: data.destination,
    devCode: data.devCode,
  };
}

async function verifyOtp(
  purpose: "profile" | "email" | "password" | "phone",
  session: OtpSession,
  code: string,
  extra?: Record<string, unknown>
) {
  return postJson("/api/user/verify-otp", {
    purpose,
    otpToken: session.token,
    code,
    ...extra,
  });
}

/** Muestra el número local peruano con espacios, sin perder el formato guardado. */
function formatPhoneDisplay(value: string): string {
  const digits = normalizePhoneNumber(value);
  if (!digits) return "";

  if (digits.startsWith("51") && digits.length === 11) {
    return `+51 ${digits.slice(2, 5)} ${digits.slice(5, 8)} ${digits.slice(8)}`;
  }

  return `+${digits}`;
}

function SectionHeader({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="mb-5 flex items-start gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] ring-1 ring-[#0F4C81]/10">
        {icon}
      </span>
      <div>
        <h2 className="text-[15px] font-extrabold tracking-tight text-[#0A1F2E]">
          {title}
        </h2>
        <p className="mt-0.5 text-[12px] leading-relaxed text-slate-500">
          {description}
        </p>
      </div>
    </div>
  );
}

function OtpPanel({
  destination,
  code,
  onCodeChange,
  onCancel,
  busy,
  devCode,
  confirmLabel,
}: {
  destination: string;
  code: string;
  onCodeChange: (value: string) => void;
  onCancel: () => void;
  busy: boolean;
  devCode?: string;
  confirmLabel: string;
}) {
  return (
    <div className="mt-5 rounded-2xl border border-[#0F4C81]/15 bg-[#F4F6F8] p-4">
      <p className="text-[12px] leading-relaxed text-slate-500">
        Enviamos un código de 6 dígitos a{" "}
        <strong className="font-semibold text-[#0A1F2E]">{destination}</strong>.
        Ingrésalo para confirmar el cambio.
      </p>

      <input
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        value={code}
        onChange={(event) =>
          onCodeChange(event.target.value.replace(/\D/g, "").slice(0, 6))
        }
        placeholder="000000"
        className="mt-3 w-full rounded-xl border border-[#0F4C81]/20 bg-white px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] text-[#0F4C81] outline-none transition-colors focus:border-[#0F4C81] focus:ring-1 focus:ring-[#0F4C81]"
        aria-label="Código de verificación"
      />

      {devCode && (
        <p className="mt-2 text-center text-[10px] text-slate-500">
          Modo desarrollo · código:{" "}
          <strong className="font-mono text-[#0F4C81]">{devCode}</strong>
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className={primaryButtonClass}>
          {busy ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <CheckCircle2 className="h-4 w-4" />
          )}
          {confirmLabel}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="text-[11px] font-bold uppercase tracking-widest text-slate-500 transition-colors hover:text-[#0F4C81]"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}

export default function ProfileForm({ initial }: { initial: InitialProfile }) {
  const { update } = useSession();
  const [saved, setSaved] = useState(initial);

  // Los datos se muestran en modo lectura. El OTP solo se pide cuando el
  // usuario pulsa "Cambiar" y confirma una modificación.
  const [editingProfile, setEditingProfile] = useState(false);
  const [editingEmail, setEditingEmail] = useState(false);

  const [name, setName] = useState(initial.name);
  const [documentId, setDocumentId] = useState(initial.documentId);

  const [phone, setPhone] = useState(initial.phone);
  const [editingPhone, setEditingPhone] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const phoneInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingPhone) {
      phoneInputRef.current?.focus();
    }
  }, [editingPhone]);

  const [newEmail, setNewEmail] = useState("");
  const [email, setEmail] = useState(initial.email);

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [profileOtp, setProfileOtp] = useState<OtpSession | null>(null);
  const [emailOtp, setEmailOtp] = useState<OtpSession | null>(null);
  const [passwordOtp, setPasswordOtp] = useState<OtpSession | null>(null);
  const [phoneOtp, setPhoneOtp] = useState<OtpSession | null>(null);

  const [profileCode, setProfileCode] = useState("");
  const [emailCode, setEmailCode] = useState("");
  const [passwordCode, setPasswordCode] = useState("");
  const [phoneCode, setPhoneCode] = useState("");

  const [busy, setBusy] = useState<string | null>(null);

  const handleProfileSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (profileOtp) {
      setBusy("profile:verify");
      try {
        const data = await verifyOtp("profile", profileOtp, profileCode);
        const updated = data.user as InitialProfile;
        setSaved((prev) => ({
          ...prev,
          name: updated.name ?? name,
          documentId: updated.documentId ?? documentId,
        }));
        setName(updated.name ?? name);
        setDocumentId(updated.documentId ?? documentId);
        setProfileOtp(null);
        setProfileCode("");
        setEditingProfile(false);
        try {
          await update({
            name: updated.name ?? name,
            documentId: updated.documentId ?? documentId,
          });
        } catch {
          // El perfil ya está guardado; el token se refresca en el próximo inicio.
        }
        toast.success("Tus datos personales se actualizaron.");
      } catch (error: any) {
        toast.error(error.message);
      } finally {
        setBusy(null);
      }
      return;
    }

    const cleanName = name.trim();
    const cleanDocument = documentId.trim();

    if (cleanName.length < 2) {
      toast.error("El nombre debe tener al menos 2 caracteres.");
      return;
    }
    if (!DOCUMENT_RE.test(cleanDocument)) {
      toast.error("Ingresa un DNI o pasaporte válido (5 a 20 caracteres).");
      return;
    }

    if (cleanName === saved.name && cleanDocument === saved.documentId) {
      setEditingProfile(false);
      toast.info("No modificaste ningún dato.");
      return;
    }

    setBusy("profile:request");
    try {
      const session = await requestOtp("profile", {
        name: cleanName,
        documentId: cleanDocument,
      });
      setProfileOtp(session);
      setProfileCode("");
      toast.success("Código enviado a tu correo.");
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setBusy(null);
    }
  };

  const resetProfileChange = () => {
    setEditingProfile(false);
    setName(saved.name);
    setDocumentId(saved.documentId);
    setProfileOtp(null);
    setProfileCode("");
  };

  const resetEmailChange = () => {
    setEditingEmail(false);
    setNewEmail("");
    setEmailOtp(null);
    setEmailCode("");
  };

  const resetPhoneChange = () => {
    setEditingPhone(false);
    setNewPhone("");
    setPhoneOtp(null);
    setPhoneCode("");
  };

  const handlePhoneSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (phoneOtp) {
      setBusy("phone:verify");
      try {
        const data = await verifyOtp("phone", phoneOtp, phoneCode);
        const updated = data.user as { phone?: string | null };
        const nextPhone = updated.phone ?? normalizePhoneNumber(newPhone);

        setPhone(nextPhone);
        setSaved((prev) => ({ ...prev, phone: nextPhone }));
        resetPhoneChange();
        try {
          await update({ phone: nextPhone });
        } catch {
          // El número ya está guardado; el token se refresca en el próximo inicio.
        }
        toast.success("Tu número de WhatsApp se actualizó.");
      } catch (error: any) {
        toast.error(error.message);
      } finally {
        setBusy(null);
      }
      return;
    }

    const normalized = normalizePhoneNumber(newPhone);

    if (!isValidPhoneNumber(normalized)) {
      toast.error("Ingresa un número de WhatsApp válido (ej. 987 654 321).");
      return;
    }

    if (normalized === normalizePhoneNumber(phone)) {
      toast.error("El nuevo número debe ser distinto al actual.");
      return;
    }

    setBusy("phone:request");
    try {
      const session = await requestOtp("phone", { newPhone: normalized });
      setPhoneOtp(session);
      setPhoneCode("");
      toast.success(`Código enviado a ${session.destination}.`);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setBusy(null);
    }
  };

  const handleEmailSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (emailOtp) {
      setBusy("email:verify");
      try {
        await verifyOtp("email", emailOtp, emailCode);
        toast.success("Correo actualizado. Inicia sesión con tu nuevo correo.");
        setEmailOtp(null);
        setEmailCode("");
        setTimeout(() => {
          void signOut({ callbackUrl: "/login" }).catch(() => {
            window.location.href = "/login";
          });
        }, 1400);
      } catch (error: any) {
        toast.error(error.message);
      } finally {
        setBusy(null);
      }
      return;
    }

    const cleanEmail = newEmail.trim().toLowerCase();

    if (!EMAIL_RE.test(cleanEmail)) {
      toast.error("Ingresa un correo electrónico válido.");
      return;
    }
    if (cleanEmail === email.toLowerCase()) {
      toast.error("El nuevo correo debe ser distinto al actual.");
      return;
    }

    setBusy("email:request");
    try {
      const session = await requestOtp("email", { newEmail: cleanEmail });
      setEmailOtp(session);
      setEmailCode("");
      toast.success(`Código enviado a ${session.destination}.`);
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setBusy(null);
    }
  };

  const handlePasswordSubmit = async (event: React.FormEvent) => {
    event.preventDefault();

    if (passwordOtp) {
      setBusy("password:verify");
      try {
        await verifyOtp("password", passwordOtp, passwordCode, { newPassword });
        setPasswordOtp(null);
        setPasswordCode("");
        setNewPassword("");
        setConfirmPassword("");
        toast.success("Tu contraseña se actualizó correctamente.");
      } catch (error: any) {
        toast.error(error.message);
      } finally {
        setBusy(null);
      }
      return;
    }

    if (!isValidPassword(newPassword)) {
      toast.error(PASSWORD_ERROR_MESSAGE);
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Las contraseñas no coinciden.");
      return;
    }

    setBusy("password:request");
    try {
      const session = await requestOtp("password", { newPassword });
      setPasswordOtp(session);
      setPasswordCode("");
      toast.success("Código enviado a tu correo actual.");
    } catch (error: any) {
      toast.error(error.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#F4F6F8] font-sans text-[#0A1F2E]">
      {/* DETALLES DE MARCA */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[#0F4C81]/10 blur-[100px]" />
        <div className="absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-[#C5A059]/10 blur-[100px]" />
      </div>

      <header className="relative z-10 border-b border-[#E2E8F0] bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-4xl items-center justify-between px-4 sm:px-6">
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

          <Link
            href="/mi-cuenta"
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 transition-colors hover:text-[#0F4C81]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Mi cuenta
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-6">
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#0F4C81]">
            Portal del cliente
          </p>
          <h1 className="mt-1 font-display text-4xl uppercase tracking-wide text-[#0A1F2E]">
            Mi Perfil
          </h1>
          <div className="mt-3 flex items-center gap-2" aria-hidden="true">
            <span className="h-px w-8 bg-[#C5A059]/60" />
            <span className="h-1 w-1 rounded-full bg-[#C5A059]" />
            <span className="h-px w-8 bg-[#C5A059]/60" />
          </div>
          <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-slate-500">
            Tus datos personales están protegidos. Los cambios sensibles se
            confirman con un código de 6 dígitos enviado a tu correo.
          </p>
        </div>

        {/* RESUMEN */}
        <section className="mb-5 grid gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_18px_50px_-35px_rgba(15,76,129,0.45)] sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Nombre
            </p>
            <p className="mt-1 truncate text-[14px] font-semibold text-[#0A1F2E]">
              {saved.name || "Sin registrar"}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              DNI / Pasaporte
            </p>
            <p className="mt-1 truncate text-[14px] font-semibold text-[#0A1F2E]">
              {saved.documentId || "Sin registrar"}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              WhatsApp
            </p>
            <p className="mt-1 truncate text-[14px] font-semibold text-[#0A1F2E]">
              {formatPhoneDisplay(phone) || "Sin registrar"}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Correo
            </p>
            <p className="mt-1 truncate text-[14px] font-semibold text-[#0A1F2E]">
              {email}
            </p>
          </div>
        </section>

        <div className="space-y-5">
          {/* DATOS PRIVADOS */}
          <form
            onSubmit={handleProfileSubmit}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_18px_50px_-35px_rgba(15,76,129,0.45)] sm:p-6"
          >
            <SectionHeader
              icon={<User className="h-5 w-5" />}
              title="Datos privados"
              description="Solo pediremos un código de confirmación cuando modifiques tu nombre o documento."
            />

            {!editingProfile ? (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ReadOnlyField
                    label="Nombre completo"
                    value={saved.name || "Sin registrar"}
                  />
                  <ReadOnlyField
                    label="DNI / Pasaporte"
                    value={saved.documentId || "Sin registrar"}
                  />
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setName(saved.name);
                      setDocumentId(saved.documentId);
                      setEditingProfile(true);
                    }}
                    className={secondaryButtonClass}
                  >
                    <Pencil className="h-4 w-4" />
                    Cambiar
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Nombre completo
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      disabled={Boolean(profileOtp)}
                      placeholder="Ej: Juan Pérez"
                      className={inputClass}
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      DNI / Pasaporte
                    </label>
                    <input
                      type="text"
                      value={documentId}
                      onChange={(event) => setDocumentId(event.target.value)}
                      disabled={Boolean(profileOtp)}
                      placeholder="Ej: 71234567"
                      className={inputClass}
                      required
                    />
                  </div>
                </div>

                {profileOtp ? (
                  <OtpPanel
                    destination={profileOtp.destination}
                    code={profileCode}
                    onCodeChange={setProfileCode}
                    onCancel={resetProfileChange}
                    busy={busy === "profile:verify"}
                    devCode={profileOtp.devCode}
                    confirmLabel="Confirmar datos"
                  />
                ) : (
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={Boolean(busy)}
                      className={primaryButtonClass}
                    >
                      {busy === "profile:request" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <ShieldCheck className="h-4 w-4" />
                      )}
                      Enviar código
                    </button>
                    <button
                      type="button"
                      onClick={resetProfileChange}
                      disabled={Boolean(busy)}
                      className="text-[11px] font-bold uppercase tracking-widest text-slate-500 transition-colors hover:text-[#0F4C81]"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </>
            )}
          </form>

          {/* WHATSAPP */}
          <form
            onSubmit={handlePhoneSubmit}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_18px_50px_-35px_rgba(15,76,129,0.45)] sm:p-6"
          >
            <SectionHeader
              icon={<Phone className="h-5 w-5" />}
              title="WhatsApp de contacto"
              description="Lo usamos para enviarte tus tickets. El cambio se confirma con un código enviado a tu correo actual."
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Número actual
                </label>
                <div className="flex items-stretch gap-2">
                  <div className="flex h-[46px] min-w-0 flex-1 items-center rounded-xl border border-[#E2E8F0] bg-[#F4F6F8] px-4 text-[14px] font-medium text-slate-600">
                    <span className="truncate">
                      {phone ? formatPhoneDisplay(phone) : "Sin registrar"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPhone(true);
                      setNewPhone("");
                      setPhoneOtp(null);
                      setPhoneCode("");
                    }}
                    disabled={Boolean(phoneOtp) || Boolean(busy)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#0F4C81]/20 px-4 text-[11px] font-bold uppercase tracking-widest text-[#0F4C81] transition-colors hover:bg-[#0F4C81]/5 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Cambiar
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Nuevo número de WhatsApp
                </label>
                <input
                  ref={phoneInputRef}
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={newPhone}
                  onChange={(event) => setNewPhone(event.target.value)}
                  disabled={!editingPhone || Boolean(phoneOtp)}
                  placeholder={editingPhone ? "Ej: 987 654 321" : "Pulsa Cambiar para editar"}
                  className={inputClass}
                  required={editingPhone}
                />
                <p className="mt-1.5 text-[10px] text-slate-400">
                  {editingPhone
                    ? "Puedes escribirlo con o sin el código de país +51."
                    : "El campo se habilita al pulsar Cambiar."}
                </p>
              </div>
            </div>

            {phoneOtp ? (
              <OtpPanel
                destination={phoneOtp.destination}
                code={phoneCode}
                onCodeChange={setPhoneCode}
                onCancel={resetPhoneChange}
                busy={busy === "phone:verify"}
                devCode={phoneOtp.devCode}
                confirmLabel="Confirmar número"
              />
            ) : editingPhone ? (
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={Boolean(busy)}
                  className={primaryButtonClass}
                >
                  {busy === "phone:request" ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ShieldCheck className="h-4 w-4" />
                  )}
                  Enviar código
                </button>
                <button
                  type="button"
                  onClick={resetPhoneChange}
                  disabled={Boolean(busy)}
                  className="text-[11px] font-bold uppercase tracking-widest text-slate-500 transition-colors hover:text-[#0F4C81]"
                >
                  Cancelar
                </button>
              </div>
            ) : null}
          </form>

          {/* CORREO */}
          <form
            onSubmit={handleEmailSubmit}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_18px_50px_-35px_rgba(15,76,129,0.45)] sm:p-6"
          >
            <SectionHeader
              icon={<Mail className="h-5 w-5" />}
              title="Correo electrónico"
              description="Solo pediremos un código cuando decidas cambiar tu correo de acceso."
            />

            {!editingEmail ? (
              <>
                <ReadOnlyField label="Correo actual" value={email} />
                <div className="mt-5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setNewEmail("");
                      setEditingEmail(true);
                    }}
                    className={secondaryButtonClass}
                  >
                    <Pencil className="h-4 w-4" />
                    Cambiar
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ReadOnlyField label="Correo actual" value={email} />
                  <div>
                    <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Nuevo correo
                    </label>
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(event) => setNewEmail(event.target.value)}
                      disabled={Boolean(emailOtp)}
                      placeholder="nuevo@ejemplo.com"
                      className={inputClass}
                      required
                    />
                  </div>
                </div>

                {emailOtp ? (
                  <OtpPanel
                    destination={emailOtp.destination}
                    code={emailCode}
                    onCodeChange={setEmailCode}
                    onCancel={resetEmailChange}
                    busy={busy === "email:verify"}
                    devCode={emailOtp.devCode}
                    confirmLabel="Confirmar correo"
                  />
                ) : (
                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      type="submit"
                      disabled={Boolean(busy)}
                      className={primaryButtonClass}
                    >
                      {busy === "email:request" ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Mail className="h-4 w-4" />
                      )}
                      Verificar nuevo correo
                    </button>
                    <button
                      type="button"
                      onClick={resetEmailChange}
                      disabled={Boolean(busy)}
                      className="text-[11px] font-bold uppercase tracking-widest text-slate-500 transition-colors hover:text-[#0F4C81]"
                    >
                      Cancelar
                    </button>
                  </div>
                )}
              </>
            )}
          </form>

          {/* CONTRASEÑA */}
          <form
            onSubmit={handlePasswordSubmit}
            className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_18px_50px_-35px_rgba(15,76,129,0.45)] sm:p-6"
          >
            <SectionHeader
              icon={<KeyRound className="h-5 w-5" />}
              title="Contraseña"
              description="El código de confirmación se envía a tu correo actual."
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Nueva contraseña
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(event) => setNewPassword(event.target.value)}
                    disabled={Boolean(passwordOtp)}
                    placeholder="••••••••"
                    className={`${inputClass} pl-9`}
                    required
                  />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Repite la contraseña
                </label>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  disabled={Boolean(passwordOtp)}
                  placeholder="••••••••"
                  className={inputClass}
                  required
                />
              </div>
            </div>

            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
              {PASSWORD_ERROR_MESSAGE}
            </p>

            {passwordOtp ? (
              <OtpPanel
                destination={passwordOtp.destination}
                code={passwordCode}
                onCodeChange={setPasswordCode}
                onCancel={() => {
                  setPasswordOtp(null);
                  setPasswordCode("");
                }}
                busy={busy === "password:verify"}
                devCode={passwordOtp.devCode}
                confirmLabel="Confirmar contraseña"
              />
            ) : (
              <button
                type="submit"
                disabled={Boolean(busy)}
                className={`mt-5 ${primaryButtonClass}`}
              >
                {busy === "password:request" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <KeyRound className="h-4 w-4" />
                )}
                Cambiar contraseña
              </button>
            )}
          </form>
        </div>

        <p className="mt-8 text-center text-[11px] text-slate-400">
          Hotel GHL Lago Titicaca — Sistema de Ticketing
        </p>
      </main>
    </div>
  );
}
