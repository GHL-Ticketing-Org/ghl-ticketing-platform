// components/auth/ForgotPasswordModal.tsx
// ============================================================
// MODAL DE RECUPERACIÓN AUTÓNOMA DE CONTRASEÑA
// El cliente ingresa su correo y recibe un enlace de un solo uso.
// No interviene el administrador y no se revela si el correo existe.
// ============================================================

"use client";

import { useActionState } from "react";
import { CheckCircle2, Loader2, Mail, ShieldCheck } from "lucide-react";
import {
  requestPasswordReset,
  type PasswordResetState,
} from "@/app/actions/account";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface ForgotPasswordModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ForgotPasswordModal({
  open,
  onOpenChange,
}: ForgotPasswordModalProps) {
  const [state, formAction, pending] = useActionState<
    PasswordResetState,
    FormData
  >(requestPasswordReset, {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xl sm:max-w-md">
        <DialogHeader>
          <div className="mb-1 inline-flex w-fit rounded-xl bg-[#0F4C81]/10 p-2.5 text-[#0F4C81]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <DialogTitle className="font-display text-xl font-black text-[#0A1F2E]">
            Recupera tu contraseña
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Escribe el correo con el que compraste o creaste tu cuenta. Te
            enviaremos un enlace seguro para crear una nueva contraseña.
          </DialogDescription>
        </DialogHeader>

        {state.success ? (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              {state.message}
            </div>
            <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-none border-t-0 bg-transparent p-0 pt-2">
              <Button
                type="button"
                onClick={() => onOpenChange(false)}
                className="h-11 w-full rounded-xl bg-[#0F4C81] text-xs font-bold uppercase tracking-widest text-white hover:bg-[#0A1F2E]"
              >
                Entendido
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form action={formAction} className="space-y-4">
            <div>
              <label
                htmlFor="forgot-email"
                className="mb-2 block text-[10px] font-bold uppercase tracking-widest text-gray-600"
              >
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  id="forgot-email"
                  type="email"
                  name="email"
                  required
                  autoFocus
                  placeholder="tu-correo@ejemplo.com"
                  className="h-11 rounded-xl border-[#E2E8F0] bg-[#F4F6F8] pl-9 text-sm"
                />
              </div>
            </div>

            {state.error && (
              <div className="rounded-lg bg-rose-50 px-3 py-2 text-[11px] font-medium text-rose-600">
                {state.error}
              </div>
            )}

            <p className="text-[11px] leading-relaxed text-slate-400">
              Por seguridad, no confirmamos si un correo está registrado. El
              enlace vence en 1 hora y solo puede usarse una vez.
            </p>

            <DialogFooter className="mx-0 mb-0 gap-2 rounded-b-none border-t-0 bg-transparent p-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={pending}
                className="h-11 flex-1 rounded-xl border-gray-200 bg-white text-xs font-bold uppercase tracking-widest text-slate-600"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={pending}
                className="h-11 flex-1 gap-2 rounded-xl bg-[#0F4C81] text-xs font-bold uppercase tracking-widest text-white hover:bg-[#0A1F2E]"
              >
                {pending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /> Enviando...
                  </>
                ) : (
                  <>
                    <Mail className="h-4 w-4" /> Enviar enlace
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
