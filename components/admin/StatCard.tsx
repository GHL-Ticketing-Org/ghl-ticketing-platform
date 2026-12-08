// components/admin/StatCard.tsx
"use client";

import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export type StatTone = "positive" | "negative" | "neutral";
export type StatAccent = "cobalt" | "emerald" | "navy" | "amber";

interface StatCardProps {
  title: string;
  value: string;
  trend?: string;
  trendTone?: StatTone;
  icon: LucideIcon;
  accent?: StatAccent;
  hint?: string;
  sparkline?: number[];
}

const ACCENTS: Record<StatAccent, { icon: string; line: string }> = {
  cobalt: { icon: "bg-[#1D5BFF]/10 text-[#1D5BFF]", line: "#1D5BFF" },
  emerald: { icon: "bg-[#10B981]/10 text-[#10B981]", line: "#10B981" },
  navy: { icon: "bg-[#0B1938]/[0.06] text-[#0B1938]", line: "#0B1938" },
  amber: { icon: "bg-amber-500/10 text-amber-500", line: "#F59E0B" },
};

const TREND_TONES: Record<StatTone, string> = {
  positive: "bg-emerald-50 text-emerald-700",
  negative: "bg-rose-50 text-rose-600",
  neutral: "bg-slate-100 text-slate-500",
};

function Sparkline({ data, color }: { data: number[]; color: string }) {
  const reduceMotion = useReducedMotion();

  if (data.length < 2) return null;

  const max = Math.max(...data);
  const min = Math.min(...data);
  const range = max - min || 1;
  const coords = data.map((value, index) => {
    const x = (index / (data.length - 1)) * 120;
    const y = 28 - ((value - min) / range) * 22;
    return { x, y };
  });
  const points = coords
    .map(({ x, y }) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ");
  const pathD = coords
    .map(
      ({ x, y }, index) =>
        `${index === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`
    )
    .join(" ");

  return (
    <svg
      viewBox="0 0 120 32"
      preserveAspectRatio="none"
      className="mt-3 h-8 w-full"
      style={{ color }}
      aria-hidden="true"
    >
      <polygon points={`0,32 ${points} 120,32`} fill="currentColor" opacity="0.08" />
      <motion.path
        d={pathD}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduceMotion ? false : { pathLength: 0, opacity: 0.35 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={
          reduceMotion
            ? { duration: 0 }
            : { duration: 1.2, ease: "easeOut", delay: 0.2 }
        }
      />
    </svg>
  );
}

export default function StatCard({
  title,
  value,
  trend,
  trendTone = "neutral",
  icon: Icon,
  accent = "cobalt",
  hint,
  sparkline,
}: StatCardProps) {
  const accentStyle = ACCENTS[accent];
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      whileHover={reduceMotion ? undefined : { y: -5, transition: { duration: 0.2 } }}
      className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-[0_1px_2px_rgba(11,25,56,0.04),0_10px_30px_-18px_rgba(11,25,56,0.18)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className={cn("grid h-10 w-10 place-items-center rounded-xl", accentStyle.icon)}>
          <Icon className="h-5 w-5" />
        </div>
        {trend && (
          <span
            className={cn(
              "rounded-full px-2 py-1 text-[10px] font-semibold tracking-tight",
              TREND_TONES[trendTone]
            )}
          >
            {trend}
          </span>
        )}
      </div>

      <p className="mt-4 text-[12px] font-medium text-slate-500">{title}</p>
      <p className="mt-1 text-[26px] font-bold leading-none tracking-tight text-[#0B1938] tabular-nums">
        {value}
      </p>
      {hint && <p className="mt-1.5 text-[11px] text-slate-400">{hint}</p>}

      {sparkline && <Sparkline data={sparkline} color={accentStyle.line} />}
    </motion.div>
  );
}
