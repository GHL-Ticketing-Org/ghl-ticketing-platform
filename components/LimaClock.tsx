"use client";

import { useEffect, useState } from "react";
import { getLimaDate } from "@/lib/dates";

/**
 * Reloj de pared en America/Lima con formato dd/mm/yyyy HH:mm:ss.
 * Se monta vacío en SSR para evitar desajustes de hidratación.
 */
export default function LimaClock({ className = "" }: { className?: string }) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span className={className} suppressHydrationWarning>
      {now ? getLimaDate(now) : "--/--/---- --:--:--"}
    </span>
  );
}
