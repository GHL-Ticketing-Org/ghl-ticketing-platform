// app/lab/home-light/page.tsx
import { prisma } from "@/lib/prisma";
import HomeLightPage from "./HomeLightPage"; // <-- Importamos el componente correcto

export const dynamic = "force-dynamic";

export default async function Page() {
  // Buscamos los eventos publicados
  const events = await prisma.event.findMany({
    where: { status: "PUBLISHED" },
    orderBy: { createdAt: "desc" },
  });

  // Le pasamos los eventos al componente de cliente
  return <HomeLightPage events={events} />;
}