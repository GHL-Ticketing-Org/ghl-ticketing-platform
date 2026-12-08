// components/ticketing/EventAvailabilityWatcher.tsx
"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

interface EventAvailabilityWatcherProps {
  slug: string;
  /** Firma inicial del estado (status + agotado) renderizado en el servidor. */
  initialKey: string;
}

/**
 * Mantiene la página pública del evento sincronizada sin recargar:
 * consulta periódicamente si el evento sigue agotado o fue reactivado
 * y, si cambió, refresca el Server Component para mostrar/ocultar el
 * banner de "Entradas Agotadas" y habilitar el botón de compra.
 */
export default function EventAvailabilityWatcher({
  slug,
  initialKey,
}: EventAvailabilityWatcherProps) {
  const router = useRouter();
  const lastKey = useRef(initialKey);

  useEffect(() => {
    let active = true;

    const check = async () => {
      if (!active || document.visibilityState === "hidden") return;

      try {
        const res = await fetch(
          `/api/events/${encodeURIComponent(slug)}/availability`,
          { cache: "no-store" }
        );
        if (!res.ok) return;

        const data = await res.json();
        const key = `${data.status}|${Boolean(data.isSoldOut)}`;

        if (key !== lastKey.current) {
          lastKey.current = key;
          router.refresh();
        }
      } catch {
        // Silencioso: si falla la consulta la página sigue funcionando.
      }
    };

    const interval = window.setInterval(check, 15000);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [slug, router]);

  return null;
}
