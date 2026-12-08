// components/admin/DashboardStats.tsx
"use client";

import { useEffect, useRef, useState } from "react";
import { animate, motion, useReducedMotion } from "framer-motion";
import { Clock3, ScanLine, TrendingUp, Wallet } from "lucide-react";
import { formatPrice } from "@/lib/utils";
import StatCard, { type StatTone } from "./StatCard";

interface DashboardStatsProps {
  salesToday: number;
  salesTrend: string;
  salesTrendTone: StatTone;
  pendingOrders: number;
  scannedToday: number;
  attendanceLabel: string;
  totalRevenue: number;
  sparkline: number[];
}

/**
 * Anima un número desde su valor actual hasta `target`.
 * Solo vuelve a animar si cambia el target (no en cada re-render).
 */
function useCountUp(target: number, duration = 1.2) {
  const reduceMotion = useReducedMotion();
  const [display, setDisplay] = useState(0);
  const current = useRef(0);

  useEffect(() => {
    if (reduceMotion) {
      current.current = target;
      setDisplay(target);
      return;
    }

    const controls = animate(current.current, target, {
      duration,
      ease: "easeOut",
      onUpdate: (value) => {
        current.current = value;
        setDisplay(value);
      },
    });

    return () => controls.stop();
  }, [target, duration, reduceMotion]);

  return display;
}

export default function DashboardStats({
  salesToday,
  salesTrend,
  salesTrendTone,
  pendingOrders,
  scannedToday,
  attendanceLabel,
  totalRevenue,
  sparkline,
}: DashboardStatsProps) {
  const reduceMotion = useReducedMotion();

  const salesValue = useCountUp(salesToday);
  const pendingValue = useCountUp(pendingOrders);
  const scannedValue = useCountUp(scannedToday);
  const revenueValue = useCountUp(totalRevenue);

  const container = {
    hidden: {},
    show: {
      transition: { staggerChildren: 0.1, delayChildren: 0.05 },
    },
  };

  const item = {
    hidden: { opacity: 0, y: 16 },
    show: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.4, ease: "easeOut" as const },
    },
  };

  const groupProps = reduceMotion
    ? {}
    : { variants: container, initial: "hidden", animate: "show" };

  return (
    <motion.div
      {...groupProps}
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      <motion.div variants={reduceMotion ? undefined : item}>
        <StatCard
          title="Ventas de hoy"
          value={formatPrice(salesValue)}
          trend={salesTrend}
          trendTone={salesTrendTone}
          hint="vs. el día anterior"
          icon={Wallet}
          accent="cobalt"
          sparkline={sparkline}
        />
      </motion.div>

      <motion.div variants={reduceMotion ? undefined : item}>
        <StatCard
          title="Órdenes pendientes"
          value={String(Math.round(pendingValue))}
          trend="Por validar"
          trendTone="neutral"
          hint="requieren confirmación de pago"
          icon={Clock3}
          accent="amber"
        />
      </motion.div>

      <motion.div variants={reduceMotion ? undefined : item}>
        <StatCard
          title="Tickets escaneados"
          value={String(Math.round(scannedValue))}
          trend={attendanceLabel}
          trendTone="positive"
          hint="accesos validados hoy"
          icon={ScanLine}
          accent="emerald"
        />
      </motion.div>

      <motion.div variants={reduceMotion ? undefined : item}>
        <StatCard
          title="Recaudado histórico"
          value={formatPrice(revenueValue)}
          trend="Histórico"
          trendTone="neutral"
          hint="órdenes con estado PAID"
          icon={TrendingUp}
          accent="navy"
        />
      </motion.div>
    </motion.div>
  );
}
