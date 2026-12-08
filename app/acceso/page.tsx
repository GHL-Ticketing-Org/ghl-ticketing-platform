// app/acceso/page.tsx
// ============================================================
// ACCESO — SELECTOR DE PERFIL (CLIENTE / STAFF)
// La vista animada vive en AccesoView (Client Component) para
// poder usar framer-motion manteniendo el metadata del servidor.
// ============================================================

import AccesoView from "./AccesoView";

export const metadata = {
  title: "Acceso al Sistema | GHL Lago Titicaca Ticketing",
  description:
    "Portal de acceso para clientes y personal autorizado de eventos del GHL Hotel Lago Titicaca.",
};

export default function AccesoPage() {
  return (
    <div className="relative min-h-screen bg-[#F4F6F8] overflow-hidden text-[#0A1F2E]">
      {/* ESFERAS DE LUZ */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[40vw] h-[40vw] bg-[#0F4C81] rounded-full blur-[120px] opacity-10 pointer-events-none"></div>
        <div className="absolute bottom-[-10%] right-[-10%] w-[30vw] h-[30vw] bg-[#C5A059] rounded-full blur-[120px] opacity-10 pointer-events-none"></div>
      </div>

      <AccesoView />
    </div>
  );
}
