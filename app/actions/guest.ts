// app/actions/guest.ts
"use server";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { buildOrderUrl } from "@/lib/access-tokens";

export interface GuestLookupState {
  error?: string;
}

export async function lookupGuestOrder(
  _prevState: GuestLookupState,
  formData: FormData
): Promise<GuestLookupState> {
  void _prevState;

  const code = String(formData.get("code") ?? "").trim().toUpperCase();
  const email = String(formData.get("email") ?? "").trim();

  if (!code || !email) {
    return { error: "Ingresa tu código de orden y el correo de compra." };
  }

  const order = await prisma.order.findFirst({
    where: {
      code,
      buyerEmail: { equals: email, mode: "insensitive" },
    },
    select: { code: true },
  });

  if (!order) {
    return { error: "No encontramos una orden con ese código y correo." };
  }

  redirect(buildOrderUrl(order.code));
}
