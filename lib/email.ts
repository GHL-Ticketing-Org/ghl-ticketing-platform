// lib/email.ts
// ============================================================
// RECIBO DE COMPRA PARA CORREO (versión texto plano)
//
// Misma información que el recibo de WhatsApp (lib/whatsapp.ts),
// pero sin emojis ni formato *negrita* porque el correo usa su
// propia plantilla HTML corporativa.
//
// Se usa como alternativa `text` del correo y como resumen dentro
// de la plantilla HTML de app/actions/email.ts.
// ============================================================

export type EmailMoney =
  | number
  | string
  | { toNumber: () => number }
  | null
  | undefined;

export function parseEmailMoney(value: EmailMoney): number {
  if (value === null || value === undefined) return 0;

  if (typeof value === "object") {
    try {
      const parsed = value.toNumber();
      return Number.isFinite(parsed) ? parsed : 0;
    } catch {
      return 0;
    }
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function formatEmailMoney(value: EmailMoney): string {
  return `S/ ${parseEmailMoney(value).toFixed(2)}`;
}

export interface EmailReceiptItem {
  quantity: number;
  /** Nombre visible: "Entrada VIP", "Consumo", etc. */
  name?: string | null;
  unitPrice?: EmailMoney;
  subtotal?: EmailMoney;
}

export interface EmailReceiptInput {
  buyerName?: string | null;
  items: EmailReceiptItem[];
  total: EmailMoney;
  amountPaid: EmailMoney;
  isFreeEntry?: boolean;
}

export interface EmailReceiptSummary {
  buyerName: string;
  items: Array<{ quantity: number; label: string; unitPrice: number }>;
  total: number;
  amountPaid: number;
  pendingBalance: number;
  paidPercent: number;
  isPaidInFull: boolean;
}

/** Normaliza el recibo para reutilizarlo en texto y en la plantilla HTML. */
export function getEmailReceiptSummary(
  input: EmailReceiptInput
): EmailReceiptSummary {
  const total = Math.max(parseEmailMoney(input.total), 0);
  const amountPaid = Math.min(
    Math.max(parseEmailMoney(input.amountPaid), 0),
    total
  );
  const pendingBalance = Math.max(total - amountPaid, 0);
  const paidPercent =
    total > 0
      ? Math.min(100, Math.round((amountPaid / total) * 100))
      : 100;

  const items = input.items
    .filter((item) => Number(item.quantity) > 0)
    .map((item) => {
      const quantity = Number(item.quantity);
      const unitPrice =
        item.unitPrice !== undefined && item.unitPrice !== null
          ? parseEmailMoney(item.unitPrice)
          : parseEmailMoney(item.subtotal) / Math.max(quantity, 1);

      return {
        quantity,
        label:
          item.name?.trim() ||
          (input.isFreeEntry ? "Consumo" : "Entrada"),
        unitPrice,
      };
    });

  return {
    buyerName: input.buyerName?.trim() || "cliente",
    items,
    total,
    amountPaid,
    pendingBalance,
    paidPercent,
    isPaidInFull: pendingBalance <= 0.009,
  };
}

/** Recibo en texto plano para el campo `text` del correo. */
export function buildEmailReceiptText(input: EmailReceiptInput): string {
  const summary = getEmailReceiptSummary(input);

  const itemLines =
    summary.items.length > 0
      ? summary.items.map(
          (item) =>
            `- ${item.quantity}x ${item.label} (${formatEmailMoney(
              item.unitPrice
            )})`
        )
      : ["- Tu compra"];

  const lines = [
    `¡Hola ${summary.buyerName}!`,
    "",
    "Aquí está el resumen de tu compra:",
    ...itemLines,
    "",
    `Total: ${formatEmailMoney(summary.total)}`,
    `Pagado: ${formatEmailMoney(summary.amountPaid)} (${summary.paidPercent}%)`,
    `Saldo pendiente: ${formatEmailMoney(summary.pendingBalance)}`,
    "",
  ];

  if (summary.isPaidInFull) {
    lines.push(
      "¡Felicidades! Tu pago está completo. Disfruta tu evento.",
      ""
    );
  }

  return lines.join("\n");
}
