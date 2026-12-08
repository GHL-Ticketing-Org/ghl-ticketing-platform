// app/admin/usuarios/page.tsx
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  MailCheck,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  adminUpdateStaffPasswords,
  generateTempPassword,
  getAdminRecoveryEmail,
  requestAdminOtp,
  updateAdminRecoveryEmail,
  verifyAdminOtp,
} from "@/app/actions/users";
import { isValidPassword, PASSWORD_ERROR_MESSAGE, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface StaffUser {
  id: string;
  name: string | null;
  email: string;
  isActive: boolean;
  createdAt: string;
  role: { name: string };
}

interface TempCredential {
  password: string;
  expiresAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
  };
}

type TabKey = "staff" | "consumers";
type OtpKind = "staff" | "temp";

const STAFF_ROLES = ["SUPERADMIN", "COORDINATOR", "SCANNER", "WAITER"];

const roleBadgeClasses: Record<string, string> = {
  SUPERADMIN: "bg-violet-50 text-violet-700 border-violet-200",
  COORDINATOR: "bg-blue-50 text-blue-700 border-blue-200",
  SCANNER: "bg-amber-50 text-amber-700 border-amber-200",
  WAITER: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CONSUMER: "bg-slate-100 text-slate-600 border-slate-200",
};

const roleLabels: Record<string, string> = {
  SUPERADMIN: "Admin",
  COORDINATOR: "Coordinador",
  SCANNER: "Scanner",
  WAITER: "Mozo",
  CONSUMER: "Cliente",
};

const OTP_PURPOSE: Record<OtpKind, "staff-password" | "temp-password"> = {
  staff: "staff-password",
  temp: "temp-password",
};

interface OtpFlow {
  kind: OtpKind;
  step: "otp" | "action" | "result";
  token: string;
  destination: string;
  code: string;
  error: string | null;
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString("es-PE", { timeZone: "America/Lima",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export default function UsersPage() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>("staff");
  const [query, setQuery] = useState("");

  // Alta de staff
  const [passwordValue, setPasswordValue] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [newRole, setNewRole] = useState("SCANNER");

  // Correo de recuperación del admin
  const [recoveryEmail, setRecoveryEmail] = useState<string | null>(null);
  const [recoveryLoaded, setRecoveryLoaded] = useState(false);
  const [showRecoveryModal, setShowRecoveryModal] = useState(false);
  const [recoveryDraft, setRecoveryDraft] = useState("");
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [savingRecovery, setSavingRecovery] = useState(false);
  const [pendingOtp, setPendingOtp] = useState<{
    kind: OtpKind;
    user?: StaffUser;
  } | null>(null);

  // Flujo OTP (masivo y protegido por correo del admin)
  const [otpFlow, setOtpFlow] = useState<OtpFlow | null>(null);
  const [startingOtp, setStartingOtp] = useState(false);
  const [target, setTarget] = useState("all");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [savingAction, setSavingAction] = useState(false);
  const [tempTarget, setTempTarget] = useState<StaffUser | null>(null);
  const [tempCredential, setTempCredential] = useState<TempCredential | null>(
    null
  );
  const [copied, setCopied] = useState(false);

  const loadUsers = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      if (!res.ok) throw new Error("No se pudo cargar la lista de usuarios.");
      const data = await res.json();
      setUsers(Array.isArray(data) ? data : []);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    let active = true;

    getAdminRecoveryEmail()
      .then((result) => {
        if (!active) return;
        if ("recoveryEmail" in result) {
          setRecoveryEmail(result.recoveryEmail ?? null);
        }
      })
      .catch(() => {
        // La configuración se puede hacer manualmente desde el banner.
      })
      .finally(() => {
        if (active) setRecoveryLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  const staffUsers = useMemo(
    () => users.filter((user) => STAFF_ROLES.includes(user.role.name)),
    [users]
  );

  const consumerUsers = useMemo(
    () => users.filter((user) => user.role.name === "CONSUMER"),
    [users]
  );

  const filteredStaff = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return staffUsers;
    return staffUsers.filter(
      (user) =>
        user.email.toLowerCase().includes(term) ||
        (user.name ?? "").toLowerCase().includes(term)
    );
  }, [staffUsers, query]);

  const filteredConsumers = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return consumerUsers;
    return consumerUsers.filter(
      (user) =>
        user.email.toLowerCase().includes(term) ||
        (user.name ?? "").toLowerCase().includes(term)
    );
  }, [consumerUsers, query]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);
    setPasswordError(null);

    const formData = new FormData(e.currentTarget);
    const password = String(formData.get("password") ?? "");

    if (!isValidPassword(password)) {
      setPasswordError(PASSWORD_ERROR_MESSAGE);
      setLoading(false);
      return;
    }

    const payload = {
      name: formData.get("name"),
      email: formData.get("email"),
      password,
      roleName: formData.get("role"),
    };

    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Error al crear el usuario.");
      } else {
        setSuccess("Usuario creado correctamente.");
        (document.getElementById("form-crear-usuario") as HTMLFormElement)?.reset();
        setPasswordValue("");
        setPasswordError(null);
        setNewRole("SCANNER");
        setShowForm(false);
        await loadUsers();
      }
    } catch (err) {
      setError("Error de conexión con el servidor.");
    } finally {
      setLoading(false);
    }
  }

  // ------------------ OTP ------------------
  async function startOtp(kind: OtpKind, user?: StaffUser) {
    setStartingOtp(true);
    setError(null);
    setSuccess(null);
    setActionError(null);
    setTarget("all");
    setNewPassword("");
    setConfirmPassword("");
    setTempCredential(null);
    setCopied(false);
    setTempTarget(user ?? null);

    try {
      const result = await requestAdminOtp(OTP_PURPOSE[kind]);

      // El backend exige un recoveryEmail configurado. En lugar del
      // input de 6 dígitos, pedimos el correo y reintentamos el envío.
      if ("code" in result && result.code === "RECOVERY_EMAIL_REQUIRED") {
        setPendingOtp({ kind, user });
        openRecoveryModal(result.error);
        return;
      }

      if ("error" in result && result.error) {
        setError(result.error);
        return;
      }

      if (!("otpToken" in result) || !result.otpToken) {
        setError("No se pudo iniciar la verificación.");
        return;
      }

      setOtpFlow({
        kind,
        step: "otp",
        token: result.otpToken,
        destination: result.destination,
        code: "",
        error: null,
      });
    } catch (err) {
      setError((err as Error).message || "No se pudo enviar el código.");
    } finally {
      setStartingOtp(false);
    }
  }

  function openRecoveryModal(message: string | null = null) {
    setRecoveryDraft(recoveryEmail ?? "");
    setRecoveryError(message);
    setShowRecoveryModal(true);
  }

  function closeRecoveryModal() {
    if (savingRecovery) return;
    setShowRecoveryModal(false);
    setRecoveryError(null);
    setPendingOtp(null);
  }

  async function handleSaveRecovery(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRecoveryError(null);

    const email = recoveryDraft.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setRecoveryError("Ingresa un correo de recuperación válido.");
      return;
    }

    setSavingRecovery(true);

    try {
      const result = await updateAdminRecoveryEmail(email);

      if ("error" in result && result.error) {
        setRecoveryError(result.error);
        return;
      }

      const saved =
        ("recoveryEmail" in result && result.recoveryEmail) || email;
      setRecoveryEmail(saved);
      setRecoveryLoaded(true);
      setShowRecoveryModal(false);
      setRecoveryError(null);

      const pending = pendingOtp;
      setPendingOtp(null);

      if (pending) {
        // Reintenta el OTP automáticamente con el correo recién guardado.
        await startOtp(pending.kind, pending.user);
      } else {
        setSuccess(`Correo de recuperación actualizado a ${saved}.`);
      }
    } catch (err) {
      setRecoveryError(
        (err as Error).message || "No se pudo guardar el correo."
      );
    } finally {
      setSavingRecovery(false);
    }
  }

  function closeOtpModal(force = false) {
    if (savingAction && !force) return;
    setOtpFlow(null);
    setActionError(null);
    setNewPassword("");
    setConfirmPassword("");
    setTempTarget(null);
    setTempCredential(null);
    setCopied(false);
  }

  async function handleVerifyCode(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!otpFlow) return;

    if (!/^\d{6}$/.test(otpFlow.code)) {
      setOtpFlow({ ...otpFlow, error: "Ingresa el código de 6 dígitos." });
      return;
    }

    setSavingAction(true);

    try {
      const result = await verifyAdminOtp(
        otpFlow.token,
        otpFlow.code,
        OTP_PURPOSE[otpFlow.kind]
      );

      if ("error" in result && result.error) {
        setOtpFlow({ ...otpFlow, error: result.error });
        return;
      }

      // Cliente: el OTP validado autoriza UNA contraseña temporal
      // para UNA persona. Se muestra una sola vez.
      if (otpFlow.kind === "temp") {
        if (!tempTarget) {
          setOtpFlow({
            ...otpFlow,
            error: "No se seleccionó ningún cliente.",
          });
          return;
        }

        const generated = await generateTempPassword(
          tempTarget.id,
          otpFlow.token,
          otpFlow.code
        );

        if ("error" in generated && generated.error) {
          setOtpFlow({ ...otpFlow, error: generated.error });
          return;
        }

        if (!("password" in generated) || !generated.password) {
          setOtpFlow({
            ...otpFlow,
            error: "No se pudo generar la contraseña temporal.",
          });
          return;
        }

        setTempCredential({
          password: generated.password,
          expiresAt: generated.expiresAt,
          user: generated.user,
        });
        setOtpFlow({ ...otpFlow, step: "result", error: null });
        return;
      }

      setOtpFlow({ ...otpFlow, step: "action", error: null });
    } catch (err) {
      setOtpFlow({
        ...otpFlow,
        error: (err as Error).message || "No se pudo verificar el código.",
      });
    } finally {
      setSavingAction(false);
    }
  }

  async function handleUpdateStaffPasswords(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!otpFlow) return;

    setActionError(null);

    if (!isValidPassword(newPassword)) {
      setActionError(PASSWORD_ERROR_MESSAGE);
      return;
    }

    if (newPassword !== confirmPassword) {
      setActionError("Las contraseñas no coinciden.");
      return;
    }

    setSavingAction(true);

    try {
      const result = await adminUpdateStaffPasswords({
        otpToken: otpFlow.token,
        code: otpFlow.code,
        newPassword,
        targetUserId: target === "all" ? undefined : target,
      });

      if ("error" in result && result.error) {
        setActionError(result.error);
        return;
      }

      const count = "count" in result ? result.count : 0;
      const label =
        target === "all"
          ? `Se actualizó la contraseña de ${count} usuario(s) del staff.`
          : "Contraseña del usuario actualizada correctamente.";

      setSuccess(label);
      closeOtpModal(true);
      await loadUsers();
    } catch (err) {
      setActionError(
        (err as Error).message || "No se pudieron actualizar las contraseñas."
      );
    } finally {
      setSavingAction(false);
    }
  }

  async function copyTempPassword() {
    if (!tempCredential) return;

    try {
      await navigator.clipboard.writeText(tempCredential.password);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Si el navegador bloquea el portapapeles, la clave sigue visible.
    }
  }

  const modalTitle =
    otpFlow?.step === "otp"
      ? "Verificación de seguridad"
      : otpFlow?.step === "result"
        ? "Contraseña temporal generada"
        : "Nueva contraseña para staff";

  const tempExpiryLabel = tempCredential
    ? new Date(tempCredential.expiresAt).toLocaleTimeString("es-PE", { timeZone: "America/Lima",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;

  return (
    <div className="p-6 md:p-10 max-w-[1600px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
        <div>
          <h1 className="text-3xl sm:text-4xl font-display font-black text-[#0B1938] uppercase tracking-tight">
            Gestión de Personal
          </h1>
          <p className="text-slate-500 mt-2 font-medium">
            Staff y clientes separados, con operaciones de contraseña protegidas por
            código al correo del administrador.
          </p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setActiveTab("staff");
            setShowForm((open) => !open);
          }}
          className="h-11 gap-2 rounded-xl bg-[#1D5BFF] px-5 text-xs font-bold uppercase tracking-widest text-white shadow-sm transition-all duration-200 hover:bg-[#1749D6] hover:shadow-md"
        >
          {showForm ? <X className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
          {showForm ? "Cancelar" : "Nuevo Usuario"}
        </Button>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-600 shadow-sm">
          <AlertCircle className="w-5 h-5" /> {error}
        </div>
      )}

      {success && (
        <div className="mb-6 flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-bold text-emerald-700 shadow-sm">
          <CheckCircle2 className="w-5 h-5" /> {success}
        </div>
      )}

      {/* CORREO DE RECUPERACIÓN DEL ADMIN */}
      <div
        className={cn(
          "mb-6 flex flex-col gap-3 rounded-2xl border p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between",
          recoveryEmail
            ? "border-emerald-200 bg-emerald-50/60"
            : "border-amber-200 bg-amber-50"
        )}
      >
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
              recoveryEmail
                ? "bg-emerald-100 text-emerald-700"
                : "bg-amber-100 text-amber-700"
            )}
          >
            <MailCheck className="h-4 w-4" />
          </span>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
              Correo de recuperación (OTP)
            </p>
            <p className="mt-0.5 text-sm font-bold text-[#0B1938]">
              {!recoveryLoaded
                ? "Cargando..."
                : recoveryEmail || "No configurado"}
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {recoveryEmail
                ? "Los códigos de seguridad se enviarán a este correo."
                : "Configúralo para poder recibir los códigos de seguridad."}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => openRecoveryModal()}
          className="h-10 shrink-0 gap-2 rounded-xl border-gray-200 bg-white px-4 text-[10px] font-bold uppercase tracking-wider text-slate-700 shadow-sm transition-all duration-200 hover:border-[#1D5BFF]/40 hover:text-[#1D5BFF]"
        >
          <MailCheck className="h-4 w-4" />
          {recoveryEmail ? "Cambiar correo" : "Configurar correo"}
        </Button>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(value) => {
          setActiveTab(value as TabKey);
          setQuery("");
        }}
      >
        <TabsList className="mb-6 h-12! w-full gap-1 rounded-2xl border border-gray-200 bg-gray-50 p-1 shadow-sm sm:w-fit">
          <TabsTrigger
            value="staff"
            className="h-full gap-2 rounded-xl px-5 text-[11px] font-bold uppercase tracking-wider text-slate-500 data-active:bg-white data-active:text-[#0B1938] data-active:shadow-sm"
          >
            <ShieldCheck className="h-4 w-4" />
            Staff ({staffUsers.length})
          </TabsTrigger>
          <TabsTrigger
            value="consumers"
            className="h-full gap-2 rounded-xl px-5 text-[11px] font-bold uppercase tracking-wider text-slate-500 data-active:bg-white data-active:text-[#0B1938] data-active:shadow-sm"
          >
            <Users className="h-4 w-4" />
            Clientes ({consumerUsers.length})
          </TabsTrigger>
        </TabsList>

        {/* ================= TAB STAFF ================= */}
        <TabsContent value="staff" className="space-y-8">
          {showForm && (
            <div className="max-w-2xl rounded-3xl border border-gray-200 bg-white p-8 shadow-sm">
              <form
                id="form-crear-usuario"
                onSubmit={handleSubmit}
                className="space-y-5"
              >
                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Nombre Completo
                  </label>
                  <Input
                    name="name"
                    placeholder="Ej: Juan Pérez"
                    required
                    className="h-12 rounded-xl border-gray-200 bg-white font-medium text-slate-800 placeholder:text-slate-400 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Correo Electrónico
                  </label>
                  <Input
                    name="email"
                    type="email"
                    placeholder="ejemplo@ghl.com"
                    required
                    className="h-12 rounded-xl border-gray-200 bg-white font-medium text-slate-800 placeholder:text-slate-400 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Contraseña *
                  </label>
                  <Input
                    name="password"
                    type="password"
                    placeholder="Ej: ClaveSegura#2026"
                    required
                    minLength={8}
                    value={passwordValue}
                    onChange={(e) => {
                      const value = e.target.value;
                      setPasswordValue(value);
                      setPasswordError(
                        value.length === 0 || isValidPassword(value)
                          ? null
                          : PASSWORD_ERROR_MESSAGE
                      );
                    }}
                    aria-invalid={passwordError ? true : undefined}
                    className={cn(
                      "h-12 rounded-xl bg-white font-medium text-slate-800 placeholder:text-slate-400 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10",
                      passwordError
                        ? "border-red-300 bg-red-50/40"
                        : "border-gray-200"
                    )}
                  />
                  <p
                    className={`mt-1.5 text-[11px] font-medium ${
                      passwordError ? "text-red-600" : "text-slate-400"
                    }`}
                  >
                    {passwordError ||
                      "Obligatoria: 8+ caracteres, al menos una mayúscula, una minúscula, un número y un carácter especial."}
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Rol del Usuario
                  </label>
                  <Select
                    value={newRole}
                    onValueChange={(value) => setNewRole(value ?? "SCANNER")}
                  >
                    <SelectTrigger className="h-12 w-full rounded-xl border-gray-200 bg-white px-3.5 font-medium text-slate-800">
                      <SelectValue placeholder="Selecciona un rol" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl border border-gray-200 bg-white p-1 shadow-lg">
                      <SelectItem value="SCANNER" className="rounded-lg py-2">
                        📱 Scanner (Puerta)
                      </SelectItem>
                      <SelectItem value="WAITER" className="rounded-lg py-2">
                        🍽️ Mozo (Salón)
                      </SelectItem>
                      <SelectItem value="COORDINATOR" className="rounded-lg py-2">
                        👔 Coordinador (Admin)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  <input type="hidden" name="role" value={newRole} />
                </div>

                <Button
                  type="submit"
                  disabled={loading}
                  className="mt-4 h-12 w-full gap-2 rounded-xl bg-[#1D5BFF] text-xs font-bold uppercase tracking-widest text-white shadow-sm transition-all duration-200 hover:bg-[#1749D6] hover:shadow-md disabled:opacity-50"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Creando...
                    </>
                  ) : (
                    <>
                      <UserPlus className="w-5 h-5" /> Crear Usuario
                    </>
                  )}
                </Button>
              </form>
            </div>
          )}

          <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-gray-200 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#0B1938]">
                  Staff del sistema
                </h2>
                <p className="text-xs text-slate-400">
                  {staffUsers.length} usuario{staffUsers.length === 1 ? "" : "s"} de
                  staff · Admins, coordinadores, scanners y mozos
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative w-full sm:w-64">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <Input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Buscar staff..."
                    aria-label="Buscar staff"
                    className="h-10 rounded-xl border-gray-200 bg-white pl-9 text-xs text-slate-800 placeholder:text-slate-400 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10 sm:text-sm"
                  />
                </div>
                <Button
                  type="button"
                  onClick={() => startOtp("staff")}
                  disabled={startingOtp}
                  className="h-10 gap-2 rounded-xl bg-[#0B1938] px-4 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm transition-all duration-200 hover:bg-[#16294f] hover:shadow-md disabled:opacity-60"
                >
                  {startingOtp ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  Cambiar Contraseña de Staff
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-[10px] uppercase tracking-widest text-slate-500">
                    <th className="p-5 font-bold">Nombre</th>
                    <th className="p-5 font-bold">Correo</th>
                    <th className="p-5 font-bold">Rol</th>
                    <th className="p-5 font-bold">Estado</th>
                    <th className="p-5 font-bold">Creado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loadingUsers ? (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-sm text-slate-500">
                        Cargando usuarios...
                      </td>
                    </tr>
                  ) : filteredStaff.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-sm text-slate-500">
                        {staffUsers.length === 0
                          ? "No hay usuarios de staff registrados aún."
                          : "No se encontraron usuarios con ese criterio."}
                      </td>
                    </tr>
                  ) : (
                    filteredStaff.map((user) => (
                      <tr
                        key={user.id}
                        className="transition-all duration-200 hover:bg-gray-50"
                      >
                        <td className="p-5 text-sm font-bold text-[#0B1938]">
                          {user.name || "Sin nombre"}
                        </td>
                        <td className="p-5 text-sm text-slate-600">{user.email}</td>
                        <td className="p-5">
                          <span
                            className={`rounded-full border px-3 py-1 text-[10px] font-bold ${
                              roleBadgeClasses[user.role.name] ??
                              roleBadgeClasses.CONSUMER
                            }`}
                          >
                            {roleLabels[user.role.name] ?? user.role.name}
                          </span>
                        </td>
                        <td className="p-5">
                          <span
                            className={`rounded-full border px-3 py-1 text-[10px] font-bold ${
                              user.isActive
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-slate-100 text-slate-500"
                            }`}
                          >
                            {user.isActive ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        <td className="p-5 text-sm text-slate-500">
                          {formatDate(user.createdAt)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* ================= TAB CLIENTES ================= */}
        <TabsContent value="consumers" className="space-y-8">
          <div className="overflow-hidden rounded-3xl border border-gray-200 bg-white shadow-sm">
            <div className="flex flex-col gap-3 border-b border-gray-200 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-sm font-bold text-[#0B1938]">Clientes</h2>
                <p className="text-xs text-slate-400">
                  {consumerUsers.length} cliente
                  {consumerUsers.length === 1 ? "" : "s"} con rol CONSUMER
                </p>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar cliente..."
                  aria-label="Buscar cliente"
                  className="h-10 rounded-xl border-gray-200 bg-white pl-9 text-xs text-slate-800 placeholder:text-slate-400 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10 sm:text-sm"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50 text-[10px] uppercase tracking-widest text-slate-500">
                    <th className="p-5 font-bold">Nombre</th>
                    <th className="p-5 font-bold">Correo</th>
                    <th className="p-5 font-bold">Rol</th>
                    <th className="p-5 font-bold">Estado</th>
                    <th className="p-5 font-bold">Registrado</th>
                    <th className="p-5 text-right font-bold">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loadingUsers ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-sm text-slate-500">
                        Cargando clientes...
                      </td>
                    </tr>
                  ) : filteredConsumers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-sm text-slate-500">
                        {consumerUsers.length === 0
                          ? "No hay clientes registrados aún."
                          : "No se encontraron clientes con ese criterio."}
                      </td>
                    </tr>
                  ) : (
                    filteredConsumers.map((user) => (
                      <tr
                        key={user.id}
                        className="transition-all duration-200 hover:bg-gray-50"
                      >
                        <td className="p-5 text-sm font-bold text-[#0B1938]">
                          {user.name || "Sin nombre"}
                        </td>
                        <td className="p-5 text-sm text-slate-600">{user.email}</td>
                        <td className="p-5">
                          <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-[10px] font-bold text-slate-600">
                            Cliente
                          </span>
                        </td>
                        <td className="p-5">
                          <span
                            className={`rounded-full border px-3 py-1 text-[10px] font-bold ${
                              user.isActive
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-slate-200 bg-slate-100 text-slate-500"
                            }`}
                          >
                            {user.isActive ? "Activo" : "Inactivo"}
                          </span>
                        </td>
                        <td className="p-5 text-sm text-slate-500">
                          {formatDate(user.createdAt)}
                        </td>
                        <td className="p-5 text-right">
                          <Button
                            type="button"
                            onClick={() => startOtp("temp", user)}
                            disabled={startingOtp}
                            title={`Generar contraseña temporal para ${user.email}`}
                            className="h-9 gap-2 rounded-xl bg-[#0B1938] px-3 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm transition-all duration-200 hover:bg-[#16294f] hover:shadow-md disabled:opacity-60"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                            Generar Temporal
                          </Button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {/* ================= MODAL CORREO DE RECUPERACIÓN ================= */}
      <Dialog
        open={showRecoveryModal}
        onOpenChange={(open) => {
          if (!open) closeRecoveryModal();
        }}
      >
        <DialogContent className="admin-theme rounded-2xl border border-gray-200 bg-white p-6 shadow-xl sm:max-w-md">
          <DialogHeader>
            <div className="mb-1 inline-flex w-fit rounded-xl bg-[#1D5BFF]/10 p-2.5 text-[#1D5BFF]">
              <MailCheck className="h-5 w-5" />
            </div>
            <DialogTitle className="font-display text-xl font-black text-[#0B1938]">
              Correo de recuperación
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              Los códigos OTP de operaciones sensibles se enviarán a este correo.
              Debe ser un correo real al que tengas acceso.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveRecovery} className="space-y-4">
            <div>
              <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                Correo de recuperación
              </label>
              <Input
                type="email"
                value={recoveryDraft}
                onChange={(e) => {
                  setRecoveryDraft(e.target.value);
                  setRecoveryError(null);
                }}
                required
                autoFocus
                placeholder="admin@tudominio.com"
                className="h-12 rounded-xl border-gray-200 bg-white font-medium text-slate-900 placeholder:text-slate-400 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10"
              />
            </div>

            {pendingOtp && (
              <p className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-[11px] font-semibold text-blue-700">
                Al guardar, reenviaremos automáticamente el código de
                verificación.
              </p>
            )}

            {recoveryError && (
              <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-600">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {recoveryError}
              </div>
            )}

            <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-none border-t-0 bg-transparent p-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => closeRecoveryModal()}
                disabled={savingRecovery}
                className="h-11 flex-1 rounded-xl border-gray-200 bg-white text-xs font-bold uppercase tracking-widest text-slate-600"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={savingRecovery}
                className="h-11 flex-1 gap-2 rounded-xl bg-[#1D5BFF] text-xs font-bold uppercase tracking-widest text-white hover:bg-[#1749D6]"
              >
                {savingRecovery ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Guardando...
                  </>
                ) : (
                  <>
                    <MailCheck className="h-4 w-4" /> Guardar correo
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* ================= MODAL OTP / ACCIÓN ================= */}
      <Dialog
        open={otpFlow !== null}
        onOpenChange={(open) => {
          if (!open) closeOtpModal();
        }}
      >
        <DialogContent
          className={cn(
            "admin-theme max-h-[90vh] overflow-y-auto rounded-2xl border border-gray-200 bg-white p-6 shadow-xl",
            otpFlow?.step === "result" ? "sm:max-w-2xl" : "sm:max-w-md"
          )}
        >
          <DialogHeader>
            <div className="mb-1 inline-flex w-fit rounded-xl bg-[#1D5BFF]/10 p-2.5 text-[#1D5BFF]">
              {otpFlow?.step === "otp" ? (
                <MailCheck className="h-5 w-5" />
              ) : (
                <KeyRound className="h-5 w-5" />
              )}
            </div>
            <DialogTitle className="font-display text-xl font-black text-[#0B1938]">
              {modalTitle}
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              {otpFlow?.step === "otp" && (
                <>
                  Enviamos un código de 6 dígitos a{" "}
                  <span className="font-semibold text-[#0B1938]">
                    {otpFlow.destination}
                  </span>
                  . Vence en 10 minutos.
                </>
              )}
              {otpFlow?.step === "action" && otpFlow.kind === "staff" && (
                <>
                  Elige si el cambio aplica a todo el staff o a un usuario
                  específico. La contraseña se guardará con hash bcrypt.
                </>
              )}
              {otpFlow?.step === "result" && (
                <>
                  Copia la contraseña ahora: no se volverá a mostrar y vence en
                  5 minutos. La contraseña original del cliente no se modifica.
                </>
              )}
            </DialogDescription>
          </DialogHeader>

          {otpFlow?.step === "otp" && (
            <form onSubmit={handleVerifyCode} className="space-y-4">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Código de verificación
                </label>
                <Input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  autoFocus
                  value={otpFlow.code}
                  onChange={(e) => {
                    const value = e.target.value.replace(/\D/g, "").slice(0, 6);
                    setOtpFlow({ ...otpFlow, code: value, error: null });
                  }}
                  placeholder="000000"
                  className="h-14 rounded-xl border-gray-200 bg-white text-center font-mono text-2xl font-black tracking-[0.5em] text-[#0B1938] placeholder:text-slate-300 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10"
                />
              </div>

              {otpFlow.error && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-600">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {otpFlow.error}
                </div>
              )}

              <button
                type="button"
                onClick={() => startOtp(otpFlow.kind, tempTarget ?? undefined)}
                disabled={startingOtp}
                className="text-[11px] font-bold uppercase tracking-wider text-[#1D5BFF] transition-all duration-200 hover:text-[#1749D6] disabled:opacity-50"
              >
                Reenviar código
              </button>

              <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-none border-t-0 bg-transparent p-0 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => closeOtpModal()}
                  disabled={savingAction}
                  className="h-11 flex-1 rounded-xl border-gray-200 bg-white text-xs font-bold uppercase tracking-widest text-slate-600"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={savingAction}
                  className="h-11 flex-1 gap-2 rounded-xl bg-[#1D5BFF] text-xs font-bold uppercase tracking-widest text-white hover:bg-[#1749D6]"
                >
                  {savingAction ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Verificando...
                    </>
                  ) : (
                    "Verificar código"
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}

          {otpFlow?.step === "action" && otpFlow.kind === "staff" && (
            <form onSubmit={handleUpdateStaffPasswords} className="space-y-4">
              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Aplicar a
                </label>
                <Select
                  value={target}
                  onValueChange={(value) => setTarget(value ?? "all")}
                >
                  <SelectTrigger className="h-11 w-full rounded-xl border-gray-200 bg-white px-3.5 text-sm font-medium text-slate-800">
                    <SelectValue placeholder="Selecciona el alcance" />
                  </SelectTrigger>
                  <SelectContent className="rounded-xl border border-gray-200 bg-white p-1 shadow-lg">
                    <SelectItem value="all" className="rounded-lg py-2">
                      Todo el staff ({staffUsers.length})
                    </SelectItem>
                    {staffUsers.map((user) => (
                      <SelectItem
                        key={user.id}
                        value={user.id}
                        className="rounded-lg py-2"
                      >
                        {user.name || user.email} ·{" "}
                        {roleLabels[user.role.name] ?? user.role.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Nueva contraseña
                </label>
                <Input
                  type="password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    setActionError(null);
                  }}
                  required
                  minLength={8}
                  autoFocus
                  placeholder="Ej: ClaveSegura#2026"
                  className="h-12 rounded-xl border-gray-200 bg-white font-medium text-slate-800 placeholder:text-slate-400 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-bold uppercase tracking-wider text-slate-500">
                  Confirmar contraseña
                </label>
                <Input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    setActionError(null);
                  }}
                  required
                  minLength={8}
                  placeholder="Repite la nueva contraseña"
                  className="h-12 rounded-xl border-gray-200 bg-white font-medium text-slate-800 placeholder:text-slate-400 focus-visible:border-[#1D5BFF] focus-visible:ring-2 focus-visible:ring-[#1D5BFF]/10"
                />
              </div>

              <p className="text-[11px] font-medium text-slate-400">
                Mínimo 8 caracteres, una mayúscula, una minúscula, un número y un
                carácter especial.
              </p>

              {actionError && (
                <div className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-600">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {actionError}
                </div>
              )}

              <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-none border-t-0 bg-transparent p-0 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => closeOtpModal()}
                  disabled={savingAction}
                  className="h-11 flex-1 rounded-xl border-gray-200 bg-white text-xs font-bold uppercase tracking-widest text-slate-600"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={savingAction}
                  className="h-11 flex-1 gap-2 rounded-xl bg-[#1D5BFF] text-xs font-bold uppercase tracking-widest text-white hover:bg-[#1749D6]"
                >
                  {savingAction ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> Guardando...
                    </>
                  ) : (
                    <>
                      <KeyRound className="h-4 w-4" /> Actualizar
                    </>
                  )}
                </Button>
              </DialogFooter>
            </form>
          )}

          {otpFlow?.step === "result" && tempCredential && (
            <div className="space-y-4">
              <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Contraseña temporal generada para{" "}
                  <strong>{tempCredential.user.name || tempCredential.user.email}</strong>.
                  Vence a las <strong>{tempExpiryLabel}</strong> (5 minutos).
                </span>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-[#F8FAFC] p-5">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-500">
                  Contraseña temporal
                </p>
                <div className="mt-2 flex items-center justify-between gap-3">
                  <p className="select-all font-mono text-2xl font-black tracking-wider text-[#0B1938]">
                    {tempCredential.password}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={copyTempPassword}
                    className="h-9 shrink-0 gap-2 rounded-xl border-gray-200 bg-white text-[10px] font-bold uppercase tracking-wider text-slate-600"
                  >
                    {copied ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Copiada
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /> Copiar
                      </>
                    )}
                  </Button>
                </div>
                <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
                  Compártela solo con el cliente. Es de un solo uso y no cambia su
                  contraseña original.
                </p>
              </div>

              <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-none border-t-0 bg-transparent p-0 pt-2">
                <Button
                  type="button"
                  onClick={() => closeOtpModal()}
                  className="h-11 w-full rounded-xl bg-[#1D5BFF] text-xs font-bold uppercase tracking-widest text-white hover:bg-[#1749D6]"
                >
                  Entendido
                </Button>
              </DialogFooter>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
