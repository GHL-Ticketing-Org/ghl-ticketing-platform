// components/ticketing/EventProductGrid.tsx
"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { ChevronDown, Plus, ShoppingBag } from "lucide-react";

const CheckoutModal = dynamic(() => import("./CheckoutModal"));

export type EventProductCard = {
  id: string;
  name: string;
  description?: string;
  price: number;
  stock: number;
};

export type EventProductSection = {
  key: string;
  label: string;
  products: EventProductCard[];
};

interface EventProductGridProps {
  sections: EventProductSection[];
  eventId: string;
  eventTitle: string;
  accessModel: "TICKETED" | "FREE_ENTRY" | "RESERVATION";
  zones: any[];
  products: any[];
  whatsappNumber?: string;
  allowFullPayment?: boolean;
  allowCustomPayment?: boolean;
  minCustomPaymentPercent?: number;
  allowSplitPayment?: boolean;
  allowPayAtEvent?: boolean;
  requireAccountingValidation?: boolean;
  hasCollaboratorCode?: boolean;
  hasPublicDiscountCode?: boolean;
}

/**
 * Menú de productos del evento (Kermés).
 * - Cada estación aparece una sola vez como título de grupo.
 * - Móvil: lista compacta (nombre + precio en una línea, “+” a la derecha).
 * - Escritorio: tarjeta completa con stock y CTA.
 * - La descripción real se despliega con un chevron; si no existe,
 *   se muestra "Descripción no disponible".
 */
export default function EventProductGrid({
  sections,
  eventId,
  eventTitle,
  accessModel,
  zones,
  products,
  whatsappNumber,
  allowFullPayment,
  allowCustomPayment,
  minCustomPaymentPercent,
  allowSplitPayment,
  allowPayAtEvent,
  requireAccountingValidation,
  hasCollaboratorCode,
  hasPublicDiscountCode,
}: EventProductGridProps) {
  const [openDescriptions, setOpenDescriptions] = useState<
    Record<string, boolean>
  >({});

  const toggleDescription = (id: string) => {
    setOpenDescriptions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-10">
      {sections.map((section) => (
        <div key={section.key}>
          {/* Título de la estación: se muestra una sola vez para todo el grupo */}
          <div className="mb-4 flex items-center gap-3">
            <div className="rounded-full border border-white/25 bg-white/10 p-2">
              <ShoppingBag className="h-4 w-4 text-[#C5A059]" />
            </div>
            <h3 className="font-display text-xl font-black uppercase tracking-wide text-white">
              {section.label}
            </h3>
            <span className="h-px flex-1 bg-white/15" />
          </div>

          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 md:gap-6 lg:grid-cols-3">
            {section.products.map((product) => {
              const isOpen = openDescriptions[product.id] ?? false;
              const hasStock = product.stock > 0;
              const descriptionId = `product-description-${product.id}`;
              const stockLabel =
                product.stock >= 9999
                  ? "Disponible"
                  : hasStock
                  ? `${product.stock} disponibles`
                  : "Agotado";

              return (
                <div
                  key={product.id}
                  className="group/product overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm transition-all duration-300 md:rounded-2xl md:shadow-xl md:hover:-translate-y-1 md:hover:shadow-2xl"
                >
                  <div className="flex items-center gap-1 px-3 py-1.5 md:block md:p-0">
                    {/* Toda la fila/tarjeta abre el modal de compra */}
                    <CheckoutModal
                      eventId={eventId}
                      eventTitle={eventTitle}
                      accessModel={accessModel}
                      allowFullPayment={allowFullPayment}
                      allowCustomPayment={allowCustomPayment}
                      minCustomPaymentPercent={minCustomPaymentPercent}
                      allowSplitPayment={allowSplitPayment}
                      allowPayAtEvent={allowPayAtEvent}
                      requireAccountingValidation={requireAccountingValidation}
                      hasCollaboratorCode={hasCollaboratorCode}
                      hasPublicDiscountCode={hasPublicDiscountCode}
                      zones={zones}
                      products={products}
                      whatsappNumber={whatsappNumber}
                      triggerAriaLabel={`Agregar ${product.name} al pedido`}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 py-1.5 text-left transition-colors active:scale-[0.99] md:block md:w-full md:p-5 lg:p-6"
                    >
                      {/* MÓVIL: una sola línea, compacta */}
                      <div className="flex min-w-0 flex-1 items-center justify-between gap-3 md:hidden">
                        <div className="flex min-w-0 items-center gap-2">
                          <h4 className="truncate text-sm font-bold text-gray-900">
                            {product.name}
                          </h4>
                          {!hasStock && (
                            <span className="shrink-0 rounded-full bg-red-50 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-red-600">
                              Agotado
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2.5">
                          <p className="font-display text-sm font-black text-[#C5A059]">
                            S/ {product.price.toFixed(2)}
                          </p>
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-full text-white shadow-sm ${
                              hasStock ? "bg-[#0F4C81]" : "bg-gray-400"
                            }`}
                          >
                            <Plus className="h-4 w-4" />
                          </span>
                        </div>
                      </div>

                      {/* ESCRITORIO: tarjeta completa */}
                      <div className="hidden md:block">
                        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
                          <div className="flex min-w-0 items-center gap-3.5">
                            <div className="shrink-0 rounded-full border border-[#0F4C81]/10 bg-[#0F4C81]/5 p-2">
                              <ShoppingBag className="h-5 w-5 text-[#0F4C81]" />
                            </div>
                            <h4 className="min-w-0 break-words text-base font-bold text-gray-900">
                              {product.name}
                            </h4>
                          </div>
                          <p className="shrink-0 font-display text-lg font-black text-[#C5A059]">
                            S/ {product.price.toFixed(2)}
                          </p>
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-3">
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
                              hasStock
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-red-200 bg-red-50 text-red-600"
                            }`}
                          >
                            {stockLabel}
                          </span>
                          <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-widest text-[#0F4C81] transition-colors group-hover/product:text-[#C5A059]">
                            Agregar
                            <Plus className="h-3.5 w-3.5" />
                          </span>
                        </div>
                      </div>
                    </CheckoutModal>

                    {/* Chevron móvil: despliega la descripción */}
                    <button
                      type="button"
                      onClick={() => toggleDescription(product.id)}
                      aria-expanded={isOpen}
                      aria-controls={descriptionId}
                      aria-label={
                        isOpen
                          ? `Ocultar descripción de ${product.name}`
                          : `Ver descripción de ${product.name}`
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#0F4C81] transition-transform duration-200 active:scale-95 md:hidden"
                    >
                      <ChevronDown
                        className={`h-4 w-4 transition-transform duration-300 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>

                  {/* Descripción real del producto (acordeón) */}
                  <div
                    className={`${
                      isOpen ? "block" : "hidden"
                    } border-t border-gray-100 px-3 pb-3 pt-2 md:block md:px-5 md:pb-4 md:pt-3 lg:px-6`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDescription(product.id)}
                      aria-expanded={isOpen}
                      aria-controls={descriptionId}
                      className="hidden w-full items-center justify-between gap-2 text-left text-[11px] font-black uppercase tracking-wider text-[#0F4C81] md:flex"
                    >
                      <span>Descripción</span>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 transition-transform duration-300 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                    <div
                      id={descriptionId}
                      className={`grid transition-all duration-300 ${
                        isOpen
                          ? "grid-rows-[1fr] opacity-100"
                          : "grid-rows-[0fr] opacity-0"
                      }`}
                    >
                      <div className="overflow-hidden">
                        <p className="whitespace-pre-line break-words pt-1 text-xs leading-relaxed text-gray-600 md:pt-2 sm:text-sm">
                          {product.description || "Descripción no disponible"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
