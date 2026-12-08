// app/coordinador/CoordinadorStats.tsx
"use client";

import { Clock, CheckCircle2, Ticket } from "lucide-react";
import StatCard from "@/components/admin/StatCard";

interface Props {
  pendingCount: number;
  paidCount: number;
  totalOrders: number;
}

export default function CoordinadorStats({
  pendingCount,
  paidCount,
  totalOrders,
}: Props) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-6 mb-6 sm:mb-8">
      <StatCard
        title="Por Confirmar"
        value={String(pendingCount)}
        icon={Clock}
        accent="amber"
        hint="Pagos pendientes de validación"
      />
      <StatCard
        title="Confirmadas"
        value={String(paidCount)}
        icon={CheckCircle2}
        accent="emerald"
        hint="Órdenes pagadas y verificadas"
      />
      <StatCard
        title="Total Órdenes"
        value={String(totalOrders)}
        icon={Ticket}
        accent="cobalt"
        hint="Órdenes en los eventos disponibles"
      />
    </div>
  );
}
