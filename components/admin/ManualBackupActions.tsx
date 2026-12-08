// components/admin/ManualBackupActions.tsx
// ============================================================
// RESPALDO MANUAL — deshabilitado hasta confirmar el pago.
//
// Después de que el coordinador pulsa "Confirmar Pago" (y la app ya
// disparó el envío automático), el staff puede:
//  1. Copiar el mensaje completo (Recibo + Enlace) en un solo bloque.
//  2. Copiar solo el enlace correcto según el estado del pago
//     (orden/reserva si es parcial, ticket si está pagado al 100%).
//  3. Descargar el ticket en PDF real (/api/ticket/[code]/pdf) para
//     enviarlo manualmente al cliente si el WhatsApp falló. Si la orden
//     no tiene tickets con QR, se abre el enlace seguro de la orden.
// ============================================================
"use client";

import { useState } from "react";
import { Copy, Download, LifeBuoy, Link2 } from "lucide-react";
import { toast } from "sonner";

export interface ManualBackupTicket {
  code: string;
  label: string;
  /** Ruta relativa del ticket con su token de acceso. */
  url: string;
}

interface ManualBackupActionsProps {
  orderCode: string;
  /** Mensaje completo (Recibo + Enlace), idéntico al enviado por WhatsApp. */
  message: string;
  /** Ruta relativa de la orden/reserva (enlace para pagos parciales). */
  orderUrl: string;
  tickets: ManualBackupTicket[];
  /**
   * false mientras la orden siga pendiente: los 3 botones se muestran
   * en gris y no responden. Se habilita tras confirmar el pago.
   */
  enabled: boolean;
  /** true si el pago todavía es parcial (el enlace correcto es la orden). */
  isPartial: boolean;
}

async function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  // Fallback para contextos no seguros (http sin localhost).
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  const copied = document.execCommand("copy");
  textarea.remove();
  if (!copied) throw new Error("No se pudo copiar al portapapeles.");
}

function absoluteUrl(path: string): string {
  try {
    return new URL(path, window.location.origin).toString();
  } catch {
    return `${window.location.origin}${path}`;
  }
}

const BUTTON_CLASS =
  "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 transition-colors hover:border-[#1D5BFF]/40 hover:text-[#1D5BFF] min-h-[44px] disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400 disabled:hover:border-slate-200 disabled:hover:text-slate-400 disabled:opacity-70";

export default function ManualBackupActions({
  orderCode,
  message,
  orderUrl,
  tickets,
  enabled,
  isPartial,
}: ManualBackupActionsProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);

  const selectedTicket = tickets[selectedIndex] ?? null;
  // En pagos parciales el enlace correcto es la orden/reserva. Cuando la
  // orden está pagada al 100% el enlace es el del ticket seleccionado.
  const linkPath = isPartial ? orderUrl : selectedTicket?.url ?? orderUrl;
  const ticketPath = selectedTicket?.url ?? orderUrl;
  // Descarga directa del PDF del ticket seleccionado (ruta del panel).
  const ticketPdfHref = selectedTicket
    ? `/api/ticket/${encodeURIComponent(selectedTicket.code)}/pdf`
    : null;
  const ticketPdfFilename = selectedTicket
    ? `Ticket-${selectedTicket.code}.pdf`
    : undefined;

  const handleCopyMessage = async () => {
    if (!enabled) return;

    if (!message?.trim()) {
      toast.error("El mensaje todavía no está disponible.");
      return;
    }

    try {
      await copyToClipboard(message);
      toast.success("Mensaje completo copiado al portapapeles");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo copiar el mensaje."
      );
    }
  };

  const handleCopyLink = async () => {
    if (!enabled) return;

    try {
      await copyToClipboard(absoluteUrl(linkPath));
      toast.success(
        isPartial
          ? "Enlace de la reserva copiado al portapapeles"
          : "Enlace del ticket copiado al portapapeles"
      );
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo copiar el enlace."
      );
    }
  };

  const handleOpenTicket = () => {
    if (!enabled) return;

    try {
      const opened = window.open(
        absoluteUrl(ticketPath),
        "_blank",
        "noopener,noreferrer"
      );

      if (!opened) {
        throw new Error(
          "El navegador bloqueó la nueva pestaña. Permite las ventanas emergentes e inténtalo de nuevo."
        );
      }

      toast.success("Ticket abierto. Guárdalo como imagen o PDF desde el navegador.");
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "No se pudo abrir el ticket."
      );
    }
  };

  return (
    <section
      aria-label="Opciones de respaldo manual"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <div className="rounded-xl bg-slate-100 p-2 text-slate-500 shrink-0">
          <LifeBuoy className="w-5 h-5" />
        </div>
        <div>
          <h3 className="text-sm font-display font-black uppercase tracking-wider text-[#0B1938]">
            Respaldo Manual
          </h3>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            {enabled
              ? "El primer envío ya se realizó. Si el cliente no recibió el mensaje, comparte el acceso manualmente con el mismo texto."
              : "Se habilita automáticamente al confirmar la orden (pago o reserva) y realizar el primer envío."}
          </p>
        </div>
      </div>

      {tickets.length > 1 && (
        <div className="mt-4">
          <label
            htmlFor={`manual-ticket-${orderCode}`}
            className="block text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-1.5"
          >
            Ticket para el enlace / descarga
          </label>
          <select
            id={`manual-ticket-${orderCode}`}
            value={selectedIndex}
            onChange={(event) => setSelectedIndex(Number(event.target.value))}
            disabled={!enabled}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 outline-none focus:border-[#1D5BFF] disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
          >
            {tickets.map((ticket, index) => (
              <option key={ticket.code} value={index}>
                {ticket.label} — {ticket.code}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={handleCopyMessage}
          disabled={!enabled}
          className={BUTTON_CLASS}
        >
          <Copy className="w-4 h-4" />
          Copiar Mensaje Completo
        </button>

        <button
          type="button"
          onClick={handleCopyLink}
          disabled={!enabled}
          className={BUTTON_CLASS}
        >
          <Link2 className="w-4 h-4" />
          {isPartial ? "Copiar Enlace de Reserva" : "Copiar Solo Enlace"}
        </button>

        {ticketPdfHref ? (
          enabled ? (
            <a
              href={ticketPdfHref}
              download={ticketPdfFilename}
              className={BUTTON_CLASS}
              onClick={() => toast.success("Descargando el ticket en PDF...")}
            >
              <Download className="w-4 h-4" />
              Descargar Ticket PDF
            </a>
          ) : (
            <button type="button" disabled className={BUTTON_CLASS}>
              <Download className="w-4 h-4" />
              Descargar Ticket PDF
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={handleOpenTicket}
            disabled={!enabled}
            className={BUTTON_CLASS}
            title="Esta orden no tiene tickets con QR; se abrirá el enlace seguro."
          >
            <Download className="w-4 h-4" />
            Descargar Ticket
          </button>
        )}
      </div>

      {tickets.length === 0 && (
        <p className="mt-3 text-[11px] leading-relaxed text-slate-400 font-medium">
          Esta orden no tiene tickets con QR. Se usará el enlace seguro de la
          orden.
        </p>
      )}

      {tickets.length > 1 && (
        <p className="mt-3 text-[11px] leading-relaxed text-slate-400 font-medium">
          El mensaje copiado incluye los {tickets.length} enlaces. El enlace y
          la descarga corresponden al ticket seleccionado.
        </p>
      )}
    </section>
  );
}
