// components/admin/HoverLift.tsx
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface HoverLiftProps {
  children: ReactNode;
  className?: string;
}

/**
 * Envoltorio para aplicar un "lift" suave con CSS puro (sin librerías
 * de animación) a bloques que viven en Server Components, p. ej. la
 * tabla de órdenes recientes. Rendimiento: solo transform + shadow.
 */
export default function HoverLift({ children, className }: HoverLiftProps) {
  return (
    <section
      className={cn(
        "transition-all duration-200 hover:-translate-y-1 hover:shadow-md",
        className
      )}
    >
      {children}
    </section>
  );
}
