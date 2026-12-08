// app/mi-cuenta/perfil/page.tsx
// ============================================================
// PERFIL SEGURO DEL CLIENTE
// Cambios sensibles protegidos con OTP al correo.
// ============================================================

import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import ProfileForm from "@/components/portal/ProfileForm";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Mi Perfil | GHL Lago Titicaca",
  description: "Administra tus datos personales de forma segura.",
};

export default async function PerfilPage() {
  let session;
  try {
    session = await auth();
  } catch {
    redirect("/login?callbackUrl=/mi-cuenta/perfil");
  }

  if (!session?.user?.id) {
    redirect("/login?callbackUrl=/mi-cuenta/perfil");
  }

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      name: true,
      email: true,
      phone: true,
      documentId: true,
    },
  });

  if (!user) {
    redirect("/mi-cuenta");
  }

  return (
    <ProfileForm
      initial={{
        name: user.name ?? "",
        email: user.email,
        phone: user.phone ?? "",
        documentId: user.documentId ?? "",
      }}
    />
  );
}
