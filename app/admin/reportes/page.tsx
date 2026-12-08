// app/admin/reportes/page.tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  Calendar,
  Filter,
  Calculator,
  Loader2,
  FileSpreadsheet,
  FileText,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";

interface EventItem {
  id: string;
  slug?: string;
  title: string;
  startsAt: string;
  endsAt?: string;
  type?: string;
  accessModel?: string;
  maxCapacity?: number;
  status?: string;
  _count?: {
    orders: number;
    zones: number;
    products: number;
  };
}

export default function AdminReportsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [selectedEventId, setSelectedEventId] = useState<string>("");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [downloadingAction, setDownloadingAction] = useState<string | null>(null);
  const [generatingCierre, setGeneratingCierre] = useState(false);

  useEffect(() => {
    fetch("/api/admin/events/list")
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        setEvents(list);
        if (list.length > 0 && !selectedEventId) {
          setSelectedEventId(list[0].id);
        }
      })
      .catch((err) => console.error("[reportes] Error cargando eventos:", err))
      .finally(() => setLoadingEvents(false));
  }, []);

  const triggerDownload = (url: string, actionKey: string) => {
    setDownloadingAction(actionKey);
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => setDownloadingAction(null), 2500);
  };

  const handleDownloadExcel = (eventId: string) => {
    if (!eventId) return;
    const url = `/api/admin/export/excel?eventId=${encodeURIComponent(eventId)}`;
    triggerDownload(url, `${eventId}-excel`);
  };

  const handleDownloadPdf = (eventId: string) => {
    if (!eventId) return;
    const url = `/api/admin/export/pdf?eventId=${encodeURIComponent(eventId)}`;
    triggerDownload(url, `${eventId}-pdf`);
  };

  const handleCustomExport = (type: "excel" | "pdf") => {
    if (!selectedEventId) {
      alert("Por favor seleccione un evento.");
      return;
    }
    const params = new URLSearchParams();
    params.append("eventId", selectedEventId);
    if (startDate) params.append("startDate", startDate);
    if (endDate) params.append("endDate", endDate);

    const endpoint = type === "excel" ? "/api/admin/export/excel" : "/api/admin/export/pdf";
    triggerDownload(`${endpoint}?${params.toString()}`, `custom-${type}`);
  };

  const handleCierreCaja = () => {
    setGeneratingCierre(true);
    const params = new URLSearchParams();
    if (selectedEventId) params.append("eventId", selectedEventId);
    if (startDate) params.append("dateFrom", startDate);
    if (endDate) params.append("dateTo", endDate);

    triggerDownload(`/api/admin/export/cierre-caja?${params.toString()}`, "cierre-caja");
    setTimeout(() => setGeneratingCierre(false), 2000);
  };

  return (
    <div className="p-6 md:p-10 max-w-6xl mx-auto">
      {/* NAVEGACIÓN Y ENCABEZADO */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <Link
            href="/admin"
            className="text-xs font-bold text-slate-500 hover:text-[#1D5BFF] uppercase tracking-wider flex items-center gap-1.5 mb-3 transition-all duration-200"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Volver al Panel
          </Link>
          <div className="flex items-center gap-2 mb-1">
            <span className="bg-blue-50 text-[#1D5BFF] border border-blue-200 font-bold text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded">
              Hotel GHL Lago Titicaca
            </span>
            <span className="bg-amber-50 text-amber-700 border border-amber-200 font-bold text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded">
              Gerencia y Contabilidad
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-black text-[#0B1938] uppercase tracking-tight">
            Reportes Ejecutivos y Liquidación
          </h1>
          <p className="text-slate-500 mt-1 font-medium text-xs sm:text-sm">
            Generación oficial de informes ejecutivos en PDF y libros contables de 3 hojas en Excel (.xlsx).
          </p>
        </div>
      </div>

      <div className="space-y-8">
        {/* SECCIÓN 1: TABLA PRINCIPAL DE REPORTES POR EVENTO (TAREA 1 Y 2) */}
        <div className="bg-white border border-gray-200 rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between pb-5 border-b border-gray-200 gap-3 mb-6">
            <div>
              <h2 className="text-lg font-display font-black text-[#0B1938] uppercase tracking-wide flex items-center gap-2">
                <FileSpreadsheet className="w-5 h-5 text-[#1D5BFF]" />
                Reportes Oficiales por Evento
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Descargue directamente el libro contable de 3 hojas (Resumen, Órdenes, Tickets) o el PDF ejecutivo con membrete institucional.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="inline-block w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
              <span>Datos en tiempo real (Supabase + Google Sheets)</span>
            </div>
          </div>

          {loadingEvents ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-3">
              <Loader2 className="w-6 h-6 animate-spin text-[#1D5BFF]" />
              <span className="text-xs tracking-wider uppercase">Cargando eventos disponibles...</span>
            </div>
          ) : events.length === 0 ? (
            <div className="py-10 text-center text-slate-500 text-sm">
              No se encontraron eventos activos en la base de datos.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-slate-500 uppercase tracking-wider text-[11px] bg-gray-50">
                    <th className="p-3.5 font-bold">Evento</th>
                    <th className="p-3.5 font-bold">Modelo / Tipo</th>
                    <th className="p-3.5 font-bold">Fecha</th>
                    <th className="p-3.5 font-bold text-center">Aforo</th>
                    <th className="p-3.5 font-bold text-center">Estado</th>
                    <th className="p-3.5 font-bold text-right pr-4">Acciones de Descarga</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {events.map((ev) => {
                    const isExcelLoading = downloadingAction === `${ev.id}-excel`;
                    const isPdfLoading = downloadingAction === `${ev.id}-pdf`;
                    const isKermes = ev.accessModel === "FREE_ENTRY";

                    return (
                      <tr
                        key={ev.id}
                        className="hover:bg-gray-50 transition-all duration-200"
                      >
                        <td className="p-3.5">
                          <div className="font-bold text-[#0B1938] text-sm">
                            {ev.title}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                            ID: {ev.id}
                          </div>
                        </td>

                        <td className="p-3.5">
                          <div className="font-bold text-[#1D5BFF]">
                            {isKermes ? "Kermés / Consumo" : "Concierto / Show"}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {ev.type || "EVENTO"} • {ev.accessModel || "TICKETED"}
                          </div>
                        </td>

                        <td className="p-3.5 text-slate-600">
                          {ev.startsAt
                            ? new Date(ev.startsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima",
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                              })
                            : "Fecha no definida"}
                        </td>

                        <td className="p-3.5 text-center font-bold text-slate-700">
                          {ev.maxCapacity ? ev.maxCapacity.toLocaleString("es-PE") : "-"}
                        </td>

                        <td className="p-3.5 text-center">
                          <span className="inline-block px-2 py-0.5 text-[10px] font-bold rounded tracking-wider uppercase bg-blue-50 text-blue-700 border border-blue-200">
                            {ev.status || "ACTIVO"}
                          </span>
                        </td>

                        <td className="p-3.5 text-right pr-4">
                          <div className="inline-flex items-center gap-2">
                            {/* BOTÓN DESCARGAR EXCEL */}
                            <Button
                              onClick={() => handleDownloadExcel(ev.id)}
                              disabled={isExcelLoading}
                              title="Descargar libro Excel con 3 hojas: Resumen, Órdenes y Tickets"
                              className="h-auto px-3 py-2 text-[11px] font-bold uppercase tracking-wider"
                            >
                              {isExcelLoading ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Generando...</span>
                                </>
                              ) : (
                                <>
                                  <FileSpreadsheet className="w-3.5 h-3.5" />
                                  <span>Descargar Excel</span>
                                </>
                              )}
                            </Button>

                            {/* BOTÓN DESCARGAR PDF */}
                            <Button
                              variant="outline"
                              onClick={() => handleDownloadPdf(ev.id)}
                              disabled={isPdfLoading}
                              title="Descargar informe ejecutivo en PDF para Gerencia y Contabilidad"
                              className="h-auto px-3 py-2 text-[11px] font-bold uppercase tracking-wider border-gray-200 text-slate-700 hover:text-[#1D5BFF] hover:border-[#1D5BFF]/40"
                            >
                              {isPdfLoading ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Generando...</span>
                                </>
                              ) : (
                                <>
                                  <FileText className="w-3.5 h-3.5" />
                                  <span>Descargar PDF</span>
                                </>
                              )}
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* NOTA DE ESPECIFICACIÓN TÉCNICA */}
          <div className="mt-6 pt-4 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-[11px] text-slate-500">
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#1D5BFF] shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#0B1938]">Estructura del Excel (.xlsx):</strong> Incluye 3 hojas estructuradas (Resumen con KPIs y desglose, Órdenes con trazabilidad contable, y Tickets con comprador y acompañante).
              </div>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong className="text-[#0B1938]">Estructura del PDF Ejecutivo:</strong> Membrete corporativo GHL, resumen de recaudación y base imponible SUNAT, desglose por Zona (Concierto) o Productos (Kermés) y firmas de validación.
              </div>
            </div>
          </div>
        </div>

        {/* SECCIÓN 2: TARJETA DESTACADA — CIERRE DE CAJA Y LIQUIDACIÓN FISCAL */}
        <div className="bg-white border border-amber-200 p-6 sm:p-8 rounded-2xl shadow-sm relative overflow-hidden">
          <div className="flex items-start gap-4 mb-6">
            <div className="bg-amber-50 border border-amber-200 p-3 rounded-xl">
              <Calculator className="w-6 h-6 text-amber-600" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-display font-black text-[#0B1938] uppercase tracking-wide">
                  Cierre de Caja y Liquidación Fiscal
                </h2>
                <span className="bg-amber-50 text-amber-700 border border-amber-200 font-black text-[10px] uppercase tracking-widest px-2.5 py-0.5 rounded-full">
                  SUNAT / IGV 18%
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 mt-1 leading-relaxed">
                Genera un libro contable completo con las <strong>Ventas Totales</strong>, desglose de <strong>Base Imponible</strong>, cálculo de <strong>IGV (18%)</strong>, y la ocupación exacta de aforo por zona.
              </p>
            </div>
          </div>

          <div className="bg-gray-50 border border-gray-200 p-4 rounded-xl mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-slate-400 uppercase text-[10px] font-bold block mb-1">Cálculo Fiscal</span>
              <p className="font-bold text-[#0B1938]">Total = Base + 18% IGV</p>
            </div>
            <div>
              <span className="text-slate-400 uppercase text-[10px] font-bold block mb-1">Aforo Contabilizado</span>
              <p className="font-bold text-[#0B1938]">Por Zona y Capacidad</p>
            </div>
            <div>
              <span className="text-slate-400 uppercase text-[10px] font-bold block mb-1">Formato</span>
              <p className="font-bold text-[#1D5BFF]">Excel .xlsx Oficial</p>
            </div>
          </div>

          <Button
            onClick={handleCierreCaja}
            disabled={generatingCierre}
            className="w-full h-auto py-3.5 text-xs font-bold uppercase tracking-widest gap-2.5"
          >
            {generatingCierre ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Generando Liquidación...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Generar Cierre de Caja en Excel (.xlsx)
              </>
            )}
          </Button>
        </div>

        {/* SECCIÓN 3: FILTRADO AVANZADO POR RANGO DE FECHAS */}
        <div className="bg-white border border-gray-200 p-6 sm:p-8 rounded-2xl shadow-sm space-y-6">
          <div className="flex items-center gap-2.5 border-b border-gray-200 pb-4">
            <Filter className="w-5 h-5 text-[#1D5BFF]" />
            <h3 className="font-display font-black text-[#0B1938] text-base uppercase tracking-wider">
              Exportación con Filtro por Rango de Fechas
            </h3>
          </div>

          {/* Selector de Evento */}
          <div>
            <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
              Seleccionar Evento
            </label>
            <select
              value={selectedEventId}
              onChange={(e) => setSelectedEventId(e.target.value)}
              className="w-full bg-white border border-gray-200 p-3.5 text-slate-800 outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 rounded-xl text-sm transition-all duration-200"
            >
              <option value="">-- Selecciona un evento --</option>
              {events.map((ev) => (
                <option key={ev.id} value={ev.id}>
                  {ev.title} ({ev.startsAt ? new Date(ev.startsAt).toLocaleDateString("es-PE", { timeZone: "America/Lima" }) : ""})
                </option>
              ))}
            </select>
          </div>

          {/* Rango de Fechas */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-400" /> Fecha Desde (Opcional)
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full bg-white border border-gray-200 p-3.5 text-slate-800 outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 rounded-xl text-sm transition-all duration-200"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-2">
                <Calendar className="w-4 h-4 text-slate-400" /> Fecha Hasta (Opcional)
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full bg-white border border-gray-200 p-3.5 text-slate-800 outline-none focus:border-[#1D5BFF] focus:ring-2 focus:ring-[#1D5BFF]/10 rounded-xl text-sm transition-all duration-200"
              />
            </div>
          </div>

          {/* Botones de Exportación Avanzada */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <Button
              onClick={() => handleCustomExport("excel")}
              disabled={!selectedEventId || downloadingAction === "custom-excel"}
              className="w-full h-auto py-3.5 text-xs font-bold uppercase tracking-widest gap-2"
            >
              {downloadingAction === "custom-excel" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generando Excel...
                </>
              ) : (
                <>
                  <FileSpreadsheet className="w-4 h-4" />
                  Descargar Excel Filtrado (.xlsx)
                </>
              )}
            </Button>

            <Button
              variant="outline"
              onClick={() => handleCustomExport("pdf")}
              disabled={!selectedEventId || downloadingAction === "custom-pdf"}
              className="w-full h-auto py-3.5 text-xs font-bold uppercase tracking-widest gap-2 border-gray-200 text-slate-700 hover:text-[#1D5BFF] hover:border-[#1D5BFF]/40"
            >
              {downloadingAction === "custom-pdf" ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generando PDF...
                </>
              ) : (
                <>
                  <FileText className="w-4 h-4" />
                  Descargar PDF Ejecutivo
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
