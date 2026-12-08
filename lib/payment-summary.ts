// lib/payment-summary.ts
// ============================================================
// RESUMEN FINANCIERO COMPARTIDO (Sheets, Excel, PDF y vistas de orden).
//
// Unifica cómo se interpretan los pagos totales, del 50% y personalizados:
//  + Monto pagado real (lo que entró a la cuenta).
//  + Saldo pendiente por cobrar.
//  + Etiqueta legible del tipo de pago.
// ============================================================

export type PaymentType = "FULL" | "HALF" | "CUSTOM" | "EVENT";

export type MoneyLike =
  | number
  | string
  | { toNumber: () => number }
  | null
  | undefined;

export interface PaymentSummary {
  total: number;
  amountPaid: number;
  pendingBalance: number;
  paymentType: PaymentType;
  initialPaymentAmount: number;
  paymentLabel: string;
  paidPercent: number;
  initialPercent: number;
  isPartial: boolean;
}

export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function toMoneyNumber(value: MoneyLike): number {
  if (value === null || value === undefined) return 0;
  if (typeof value === "object") {
    const n = value.toNumber();
    return Number.isFinite(n) ? n : 0;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function resolvePaymentType(order: {
  paymentType?: string | null;
  paymentPlan?: string | null;
}): PaymentType {
  const raw = order.paymentType ?? order.paymentPlan ?? "FULL";
  return raw === "HALF" || raw === "CUSTOM" || raw === "EVENT" ? raw : "FULL";
}

/** Etiqueta legible de la regla de escaneo configurada en el evento. */
export function formatSecurityScanRequirement(
  requireSecurityScan: boolean | null | undefined
): "Sí" | "No" {
  return requireSecurityScan === false ? "No" : "Sí";
}

/**
 * Quién validó el ticket en puerta a partir de los scanType registrados.
 * Seguridad = SCANNER, Mozo = WAITER. Sin escaneos = Pendiente.
 */
export function resolveDoorValidation(
  scanTypes: Array<string | null | undefined>
): "Seguridad" | "Mozo" | "Seguridad / Mozo" | "Pendiente" {
  const hasSecurity = scanTypes.includes("SECURITY");
  const hasWaiter = scanTypes.includes("WAITER");
  if (hasSecurity && hasWaiter) return "Seguridad / Mozo";
  if (hasSecurity) return "Seguridad";
  if (hasWaiter) return "Mozo";
  return "Pendiente";
}

/**
 * Monto del primer pago acordado. Para CUSTOM usamos el valor guardado
 * en checkout; si faltara (datos legados), el mínimo del 20%.
 */
export function resolveInitialPaymentAmount(
  order: {
    initialPaymentAmount?: MoneyLike;
    amountPaid?: MoneyLike;
  },
  paymentType: PaymentType,
  total: number
): number {
  if (paymentType === "HALF") return roundMoney(total / 2);
  if (paymentType === "EVENT") return 0;
  if (paymentType === "CUSTOM") {
    const stored = toMoneyNumber(order.initialPaymentAmount);
    if (stored > 0) return roundMoney(Math.min(stored, total));
    const paid = toMoneyNumber(order.amountPaid);
    if (paid > 0) return roundMoney(Math.min(paid, total));
    return roundMoney(total * 0.2);
  }
  return total;
}

export function getPaymentSummary(order: {
  total: MoneyLike;
  amountPaid?: MoneyLike;
  initialPaymentAmount?: MoneyLike;
  paymentType?: string | null;
  paymentPlan?: string | null;
  status?: string | null;
}): PaymentSummary {
  const total = roundMoney(toMoneyNumber(order.total));
  const paymentType = resolvePaymentType(order);
  const initialPaymentAmount = resolveInitialPaymentAmount(
    order,
    paymentType,
    total
  );

  const status = order.status ?? "";
  const rawPaid = toMoneyNumber(order.amountPaid);

  // Compatibilidad con datos legados: una orden PAID está cobrada al 100%
  // y una PENDING_BALANCE con adelanto (HALF/CUSTOM) ya recibió el monto
  // inicial acordado. Nunca se asume que una orden PENDING_BALANCE está
  // pagada por completo: el saldo SIEMPRE es total - amountPaid.
  let amountPaid =
    status === "PAID"
      ? total
      : status === "PENDING_BALANCE" &&
        (paymentType === "HALF" || paymentType === "CUSTOM")
      ? Math.max(rawPaid, initialPaymentAmount)
      : rawPaid;

  amountPaid = roundMoney(Math.min(Math.max(amountPaid, 0), total));
  const pendingBalance = roundMoney(Math.max(total - amountPaid, 0));

  const paidPercent = total > 0 ? Math.round((amountPaid / total) * 100) : 0;
  const initialPercent =
    total > 0 ? Math.round((initialPaymentAmount / total) * 100) : 0;

  const paymentLabel =
    paymentType === "FULL"
      ? "Pago Total"
      : paymentType === "HALF"
      ? "Adelanto 50%"
      : paymentType === "EVENT"
      ? "Pago 100% en evento"
      : `Personalizado ${initialPercent}%`;

  return {
    total,
    amountPaid,
    pendingBalance,
    paymentType,
    initialPaymentAmount,
    paymentLabel,
    paidPercent,
    initialPercent,
    isPartial: paymentType !== "FULL",
  };
}
