// app/mozos/MozosClient.tsx
"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Html5Qrcode, Html5QrcodeScannerState } from "html5-qrcode";
import {
  Utensils,
  MapPin,
  LogOut,
  CheckCircle2,
  RotateCcw,
  AlertCircle,
  AlertTriangle,
  CheckSquare,
  RefreshCw,
  ShieldCheck,
  ShieldOff,
  ClipboardList,
  PackageCheck,
  Sparkles,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { getOrderDetails, deliverProduct } from "../actions/mozos";
import LimaClock from "@/components/LimaClock";
import { formatPeruDateShort, getLimaDate, getPeruParts } from "@/lib/dates";
import { compactOrderCode } from "@/lib/order-code";
import { shouldShowZoneLabel } from "@/lib/zone-display";
import {
  buildVideoConstraints,
  computeQrBoxSize,
  canUseCamera,
  getCameraPermissionState,
  applyContinuousFocus,
  describeCameraError,
} from "@/lib/camera";

function formatClock(iso?: string) {
  if (!iso) return "";
  return getLimaDate(iso);
}

/** Hora exacta en formato 24h (America/Lima) para entregas. */
function formatDeliveryTime(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const p = getPeruParts(date);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Fecha corta dd/mm/yyyy de la entrega (America/Lima). */
function formatDeliveryDate(iso?: string) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return formatPeruDateShort(date);
}

/** Refresco silencioso de la comanda para ver entregas de otros mozos. */
const LIVE_REFRESH_MS = 6000;

export default function MozosClient({ session }: { session: any }) {
  const [modoEscaner, setModoEscaner] = useState(true);
  const [scanResult, setScanResult] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [delivering, setDelivering] = useState<string | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });

  const destroyScanner = async () => {
    if (scannerRef.current) {
      try {
        const state = scannerRef.current.getState();
        if (state === Html5QrcodeScannerState.SCANNING || state === Html5QrcodeScannerState.PAUSED) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch (e) {
        console.warn("[mozos] error al detener cámara:", e);
      }
      scannerRef.current = null;
    }
    const container = document.getElementById("qr-reader-mozos");
    if (container) {
      container.innerHTML = "";
    }
  };

  const reiniciarEscaner = useCallback(async () => {
    setModoEscaner(false);
    setError(null);
    setScanResult(null);
    processingRef.current = false;
    await destroyScanner();
    setTimeout(() => {
      setModoEscaner(true);
    }, 100);
  }, []);

  const iniciarEscaner = useCallback(async () => {
    const readerElement = document.getElementById("qr-reader-mozos");
    if (!readerElement) return;

    // Evita fallos silenciosos por contexto inseguro o navegador sin soporte.
    if (!canUseCamera()) {
      setError(describeCameraError(null));
      setLoading(false);
      return;
    }

    const permission = await getCameraPermissionState();
    if (permission === "denied") {
      setError(describeCameraError({ name: "NotAllowedError" }));
      setLoading(false);
      return;
    }

    await destroyScanner();

    const scanner = new Html5Qrcode("qr-reader-mozos", {
      verbose: false,
      experimentalFeatures: {
        useBarCodeDetectorIfSupported: true,
      },
    });
    scannerRef.current = scanner;

    const boxSize = computeQrBoxSize();

    try {
      await scanner.start(
        buildVideoConstraints(),
        {
          fps: 25,
          qrbox: { width: boxSize, height: boxSize },
          aspectRatio: 1.0,
        },
        async (decodedText) => {
          const now = Date.now();
          if (processingRef.current) return;
          if (lastScanRef.current.code === decodedText && now - lastScanRef.current.at < 2500) return;

          processingRef.current = true;
          lastScanRef.current = { code: decodedText, at: now };
          // Limpia la comanda anterior antes de consultar la nueva orden.
          setScanResult(null);
          setError(null);

          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate(40);
          }
          setLoading(true);

          try {
            await scanner.stop();
            scanner.clear();
            scannerRef.current = null;
          } catch (e) {
            console.warn("[mozos] Error deteniendo stream tras lectura:", e);
          }

          try {
            const result = await getOrderDetails(decodedText);
            if (!result.success) {
              setError(result.message || "Ticket no válido o aún no validado en puerta.");
              setTimeout(() => {
                processingRef.current = false;
                setLoading(false);
                reiniciarEscaner();
              }, 2000);
            } else {
              setScanResult(result.data);
              setModoEscaner(false);
              setLoading(false);
            }
          } catch (err: any) {
            setError(err?.message || "Error al leer el ticket.");
            setLoading(false);
            processingRef.current = false;
            setTimeout(() => {
              reiniciarEscaner();
            }, 2000);
          }
        },
        () => {}
      );

      // Foco continuo best-effort tras obtener el stream.
      setTimeout(() => void applyContinuousFocus("qr-reader-mozos"), 300);
    } catch (err: any) {
      console.error("[mozos] Error al iniciar cámara:", err);
      setError(describeCameraError(err));
      setLoading(false);
    }
  }, [reiniciarEscaner]);

  useEffect(() => {
    if (modoEscaner) {
      iniciarEscaner();
    }
    return () => {
      destroyScanner();
    };
  }, [modoEscaner, iniciarEscaner]);

  useEffect(() => {
    if (modoEscaner || !scanResult?.orderCode) return;

    let cancelled = false;

    const refresh = async () => {
      if (cancelled) return;
      if (document.visibilityState !== "visible") return;
      if (processingRef.current || delivering) return;
      const token = lastScanRef.current.code;
      if (!token) return;

      try {
        const res = await getOrderDetails(token, { silent: true });
        if (!cancelled && res.success) {
          setScanResult(res.data);
        }
      } catch {
        // Un refresco fallido no debe interrumpir la entrega en curso.
      }
    };

    const intervalId = setInterval(refresh, LIVE_REFRESH_MS);
    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [modoEscaner, scanResult?.orderCode, delivering]);

  const handleDeliver = async (itemId: string, quantity: number) => {
    setDelivering(itemId);
    try {
      const res = await deliverProduct(
        itemId,
        quantity,
        lastScanRef.current.code
      );
      if (res.success) {
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          navigator.vibrate([40, 30, 40]);
        }
        const newData = await getOrderDetails(lastScanRef.current.code, {
          silent: true,
        });
        if (newData.success) {
          setScanResult(newData.data);
        }
      } else {
        alert(res.message);
      }
    } catch (e: any) {
      alert("Error registrando entrega: " + e.message);
    } finally {
      setDelivering(null);
    }
  };

  const deliveryItems = (scanResult?.items ?? []).filter(
    (item: any) => item.type !== "TICKET"
  );
  const pendingDeliveryItems = deliveryItems.filter(
    (item: any) => item.pendingQuantity > 0
  );
  const pendingUnits = pendingDeliveryItems.reduce(
    (acc: number, item: any) => acc + item.pendingQuantity,
    0
  );

  // Historial cronológico de todas las entregas de la orden.
  const deliveryHistory = deliveryItems
    .flatMap((item: any) =>
      (item.deliveryLogs ?? []).map((log: any) => ({
        id: log.id as string,
        name: item.name as string,
        quantity: log.quantity as number,
        deliveredAt: log.deliveredAt as string,
      }))
    )
    .sort(
      (a: any, b: any) =>
        new Date(a.deliveredAt).getTime() - new Date(b.deliveredAt).getTime()
    );

  // La zona solo se muestra si el evento tiene entradas realmente distintas.
  const zoneVisible = shouldShowZoneLabel({
    zoneName: scanResult?.zoneName,
    zoneCount: scanResult?.eventZoneCount,
    accessModel: scanResult?.accessModel,
    isFreeEntry: scanResult?.isKermes,
  });

  return (
    <div className="flex min-h-screen w-full flex-col bg-[#F4F6FA] text-[#0B1938] select-none">
      {/* La app usa un body oscuro global; en mozos forzamos una superficie
          clara para que el overscroll y la barra de scroll no muestren negro. */}
      <style>{`
        html, body {
          background-color: #F4F6FA !important;
          color-scheme: light;
        }
        ::-webkit-scrollbar-track {
          background: #F4F6FA !important;
        }
        ::-webkit-scrollbar-thumb {
          background: #CBD5E1;
        }
      `}</style>
      {/* HEADER MOZOS */}
      {modoEscaner && (
        <header className="w-full max-w-md mx-auto flex justify-between items-center px-4 py-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#C5A059]/10 border border-[#C5A059]/20 flex items-center justify-center">
              <Utensils className="w-4 h-4 text-[#C5A059]" />
            </div>
            <div>
              <h1 className="text-sm font-display font-black text-[#0B1938] uppercase tracking-wider leading-none">
                Atención Mozos
              </h1>
              <p className="text-[11px] font-bold text-slate-500 mt-0.5 leading-none">
                {session?.user?.name || "Staff"}
              </p>
              <LimaClock className="mt-1 block text-[10px] font-mono font-bold text-slate-400 leading-none" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="flex items-center gap-1.5 text-slate-500 hover:text-red-600 text-xs font-bold uppercase transition-colors px-3 py-1.5 rounded-lg active:scale-95"
          >
            <LogOut className="w-4 h-4" /> Salir
          </button>
        </header>
      )}

      {/* VISTA ESCÁNER */}
      {modoEscaner && (
        <main className="flex-1 flex flex-col items-center justify-center px-4 pb-6">
          <div className="w-full max-w-sm max-h-[58vh] bg-white border border-gray-200 rounded-3xl overflow-hidden relative aspect-square shadow-sm flex items-center justify-center">
            <div id="qr-reader-mozos" className="w-full h-full" />

            {loading && (
              <div className="absolute inset-0 bg-white/90 flex flex-col items-center justify-center z-20 backdrop-blur-sm animate-in fade-in duration-100">
                <div className="w-12 h-12 rounded-full border-4 border-[#0F4C81] border-t-transparent animate-spin mb-3" />
                <p className="text-[#0F4C81] font-black text-sm uppercase tracking-widest animate-pulse">
                  Consultando Comanda...
                </p>
              </div>
            )}
          </div>

          {error && (
            <div className="w-full max-w-sm mt-4 bg-red-50 border border-red-200 rounded-2xl p-4 text-red-700 text-center flex items-center justify-center gap-2.5 text-xs font-bold">
              <AlertCircle className="w-5 h-5 shrink-0 text-red-500" />
              <span>{error}</span>
            </div>
          )}

          <div className="w-full max-w-sm mt-5 space-y-2.5">
            <button
              type="button"
              onClick={reiniciarEscaner}
              className="w-full bg-[#0F4C81] hover:bg-[#C5A059] active:scale-98 text-white font-black uppercase tracking-widest text-xs py-4 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-lg min-h-[48px]"
            >
              <RotateCcw className="w-4 h-4" /> Re-alinear Escáner
            </button>
            <p className="text-slate-500 text-[11px] text-center font-medium">
              Escanea la pulsera o entrada del cliente para entregar su consumo.
            </p>
          </div>
        </main>
      )}

      {/* VISTA DE ENTREGA DE PRODUCTOS — DOS ZONAS SEPARADAS */}
      {!modoEscaner && scanResult && (
        <div className="flex w-full flex-1 flex-col">
          {/* HEADER COMPACTO — siempre visible */}
          <header className="shrink-0 border-b border-slate-200 bg-white/90 backdrop-blur">
            <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:px-4">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#C5A059]/20 bg-[#C5A059]/10">
                  <Utensils className="h-4 w-4 text-[#C5A059]" />
                </div>
                <div className="min-w-0">
                  <h1 className="truncate text-sm font-display font-black uppercase leading-tight tracking-wider">
                    Atención Mozos
                  </h1>
                  <div className="mt-0.5 flex min-w-0 items-center gap-1.5">
                    <p className="truncate text-[11px] font-bold leading-tight text-slate-500">
                      {scanResult.eventTitle}
                    </p>
                    <span
                      title={`Orden ${scanResult.orderCode}`}
                      className="inline-flex shrink-0 items-center rounded-full border border-[#C5A059]/40 bg-[#C5A059]/10 px-2 py-0.5 font-mono text-[10px] font-black leading-tight tracking-tight text-[#0F4C81]"
                    >
                      <span className="hidden md:inline">
                        Orden {scanResult.orderCode}
                      </span>
                      <span className="md:hidden">
                        Orden {compactOrderCode(scanResult.orderCode)}
                      </span>
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <LimaClock className="hidden text-[11px] font-mono font-bold text-slate-400 sm:block" />
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  aria-label="Cerrar sesión"
                  className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 active:scale-95"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </header>

          <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-3 p-3 pb-6 landscape:flex-row sm:p-4 lg:flex-row lg:gap-5 lg:p-5">
            {/* ══════════ ZONA 1 · RESUMEN (scroll interno propio) ══════════ */}
            <section className="flex w-full flex-col overflow-hidden rounded-3xl border border-[#0F4C81]/10 bg-white shadow-[0_18px_40px_-28px_rgba(11,25,56,0.45)] landscape:flex-1 lg:w-[42%] lg:flex-none">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#0F4C81]/10 bg-[#0F4C81]/[0.035] px-3 py-2.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0F4C81] text-[11px] font-black text-white shadow-sm">
                    1
                  </span>
                  <ClipboardList className="h-4 w-4 shrink-0 text-[#0F4C81]" />
                  <h2 className="truncate text-[11px] font-black uppercase tracking-widest text-[#0F4C81]">
                    Resumen del pedido
                  </h2>
                </div>
                <span className="shrink-0 rounded-full border border-[#0F4C81]/10 bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-[#0F4C81]/70">
                  {deliveryItems.length} ítem{deliveryItems.length === 1 ? "" : "s"}
                </span>
              </div>

              {/* Cliente y zona — ancho fijo, no consume el scroll de la lista */}
              <div className="shrink-0 border-b border-[#0F4C81]/8 px-3 py-2.5 sm:px-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#C5A059]">
                      Cliente verificado
                    </p>
                    <p className="mt-0.5 truncate text-lg font-display font-black leading-tight text-[#0B1938]">
                      {scanResult.ownerName}
                    </p>
                  </div>
                  {scanResult.refreshedAt && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#0F4C81]/5 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-slate-400">
                      <RefreshCw className="h-2.5 w-2.5" />
                      {formatClock(scanResult.refreshedAt)}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {scanResult.isCollaboratorOrder && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-800">
                      <Sparkles className="h-3 w-3" /> Colaborador
                    </span>
                  )}
                  {zoneVisible && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-[#C5A059]/30 bg-[#C5A059]/10 px-2.5 py-1 text-[10px] font-bold text-[#A9822F]">
                      <MapPin className="h-3 w-3" /> Zona: {scanResult.zoneName}
                    </span>
                  )}
                  {scanResult.isKermes ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-sky-700">
                      <ShieldCheck className="h-3 w-3" /> Voucher de consumo
                    </span>
                  ) : scanResult.requireSecurityScan === false ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-amber-700">
                      <ShieldOff className="h-3 w-3" /> Sin control de seguridad
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                      <ShieldCheck className="h-3 w-3" /> Validado en puerta
                    </span>
                  )}
                </div>
              </div>

              {/* Lista de productos — 5 ítems visibles; luego scroll interno */}
              <div className="min-h-0 max-h-[21rem] flex-1 space-y-2 overflow-y-auto px-3 py-3 sm:px-4">
                {deliveryItems.length === 0 ? (
                  <div className="rounded-2xl border-2 border-dashed border-[#0F4C81]/15 bg-[#0F4C81]/[0.02] p-4 text-center">
                    <p className="text-xs font-black uppercase tracking-wider text-[#0F4C81]">
                      Sin consumos asociados
                    </p>
                    <p className="mt-1 text-[11px] font-bold text-slate-400">
                      La orden {scanResult.orderCode} no tiene productos registrados.
                    </p>
                  </div>
                ) : (
                  deliveryItems.map((item: any) => {
                    const entregado = item.pendingQuantity <= 0;
                    const lastTime = formatDeliveryTime(
                      item.lastDelivery?.deliveredAt
                    );
                    const lastDate = formatDeliveryDate(
                      item.lastDelivery?.deliveredAt
                    );

                    return (
                      <div
                        key={item.id}
                        className="flex h-[56px] items-center gap-2.5 rounded-2xl border border-[#0F4C81]/8 bg-white px-3 shadow-[0_1px_0_rgba(11,25,56,0.03)]"
                      >
                        {/* Punto de estado: verde = entregado, dorado = pendiente */}
                        <span
                          role="img"
                          aria-label={entregado ? "Entregado" : "Pendiente"}
                          title={entregado ? "Entregado" : "Pendiente"}
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ring-4 ${
                            entregado
                              ? "bg-[#1E8E5A] ring-[#1E8E5A]/15"
                              : "bg-[#C5A059] ring-[#C5A059]/20"
                          }`}
                        />
                        <div className="min-w-0 flex-1">
                          <p
                            className="truncate text-[13px] font-bold leading-tight text-[#0B1938]"
                            title={`${item.quantity}x ${item.name}`}
                          >
                            <span className="mr-1.5 text-[11px] font-black text-[#0F4C81]">
                              {item.quantity}x
                            </span>
                            {item.name}
                          </p>
                          <p className="mt-1 truncate text-[10px] font-semibold leading-none text-slate-500">
                            {entregado && lastTime ? (
                              <>
                                Entregado a las{" "}
                                <span className="font-black text-[#1E8E5A]">
                                  {lastTime}
                                </span>{" "}
                                · {lastDate}
                              </>
                            ) : item.deliveredQuantity > 0 && lastTime ? (
                              <>
                                Parcial {item.deliveredQuantity}/{item.quantity}
                                {" · "}
                                <span className="font-black text-[#A9822F]">
                                  {lastTime}
                                </span>{" "}
                                · {lastDate}
                              </>
                            ) : (
                              <>Por entregar: {item.pendingQuantity} de {item.quantity}</>
                            )}
                          </p>
                        </div>
                        {entregado && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#1E8E5A]" />
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Historial de entregas — compacto y con scroll horizontal */}
              {deliveryHistory.length > 0 && (
                <div className="shrink-0 border-t border-[#0F4C81]/10 bg-[#0F4C81]/[0.025] px-3 py-2.5 sm:px-4">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-[#0F4C81]">
                      Historial de entregas
                    </p>
                    <span className="text-[9px] font-bold uppercase tracking-wide text-slate-400">
                      {deliveryHistory.length} registro
                      {deliveryHistory.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain pb-0.5">
                    {deliveryHistory.map((log: any) => (
                      <span
                        key={log.id}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#0F4C81]/10 bg-white px-2.5 py-1 text-[10px] font-semibold text-slate-600 shadow-sm"
                      >
                        <span className="font-black text-[#0F4C81]">
                          {formatDeliveryTime(log.deliveredAt)}
                        </span>
                        <span className="text-[#C5A059]">•</span>
                        {log.quantity}x {log.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* ══════════ ZONA 2 · ENTREGA (fija, siempre visible) ══════════ */}
            <section className="flex w-full flex-col overflow-hidden rounded-3xl border border-[#C5A059]/35 bg-white shadow-[0_18px_40px_-28px_rgba(197,160,89,0.55)] landscape:flex-1 lg:flex-1">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#C5A059]/25 bg-[#C5A059]/10 px-3 py-2.5 sm:px-4">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gradient-to-b from-[#D4B06A] to-[#C5A059] text-[11px] font-black text-[#0B1938] shadow-sm">
                    2
                  </span>
                  <PackageCheck className="h-4 w-4 shrink-0 text-[#A9822F]" />
                  <h2 className="truncate text-[11px] font-black uppercase tracking-widest text-[#0F4C81]">
                    Zona de entrega
                  </h2>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wide ${
                    pendingUnits > 0
                      ? "bg-[#0F4C81] text-white shadow-sm"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {pendingUnits > 0
                    ? `${pendingUnits} por entregar`
                    : "Todo entregado"}
                </span>
              </div>

              {/* Alerta de saldo — fija junto a los botones de entrega */}
              {scanResult.hasPendingBalance && (
                <div className="shrink-0 border-b border-[#8B1E2D]/40 bg-[#8B1E2D] px-3 py-2">
                  <p className="flex items-center justify-center gap-1.5 text-center text-[11px] font-black uppercase leading-snug tracking-wide text-white sm:text-xs">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    Saldo pendiente: S/{" "}
                    {Number(scanResult.pendingBalance ?? 0).toFixed(2)} — cobrar
                    antes de entregar
                  </p>
                </div>
              )}

              <div className="space-y-2.5 p-3 sm:p-4">
                {deliveryItems.length === 0 ? (
                  <p className="rounded-xl bg-[#0F4C81]/[0.03] px-3 py-3 text-center text-[11px] font-bold text-slate-500">
                    No hay consumos para entregar.
                  </p>
                ) : (
                  deliveryItems.map((item: any) => {
                    const entregado = item.pendingQuantity <= 0;
                    const saldoPendiente = !!scanResult.hasPendingBalance;
                    const lastTime = formatDeliveryTime(
                      item.lastDelivery?.deliveredAt
                    );
                    const lastDate = formatDeliveryDate(
                      item.lastDelivery?.deliveredAt
                    );

                    if (entregado) {
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled
                          className="flex min-h-[64px] w-full cursor-not-allowed items-center gap-3 rounded-2xl border border-slate-200 bg-slate-100/80 px-4 py-3 text-left text-slate-500"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/70">
                            <CheckCircle2 className="h-5 w-5 text-[#1E8E5A]" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-black uppercase tracking-wide text-slate-600">
                              Entregado ✅
                            </span>
                            <span className="mt-0.5 block text-[11px] font-bold leading-snug">
                              {item.quantity}x {item.name}
                            </span>
                            {lastTime && (
                              <span className="mt-0.5 block text-[10px] font-semibold leading-snug text-slate-500">
                                Entregado a las {lastTime} · {lastDate}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    }

                    if (saldoPendiente) {
                      return (
                        <button
                          key={item.id}
                          type="button"
                          disabled
                          className="flex min-h-[64px] w-full cursor-not-allowed items-center gap-3 rounded-2xl border border-[#8B1E2D]/20 bg-[#8B1E2D]/5 px-4 py-3 text-left text-[#8B1E2D]"
                        >
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#8B1E2D]/10">
                            <AlertTriangle className="h-5 w-5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-black uppercase tracking-wide">
                              No entregar · saldo pendiente
                            </span>
                            <span className="mt-0.5 block text-[11px] font-bold leading-snug">
                              {item.pendingQuantity}x {item.name}
                            </span>
                          </span>
                        </button>
                      );
                    }

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          handleDeliver(item.id, item.pendingQuantity)
                        }
                        disabled={delivering === item.id}
                        className="group flex min-h-[64px] w-full items-center gap-3 rounded-2xl border border-[#A9822F]/30 bg-gradient-to-b from-[#D9B771] to-[#C5A059] px-4 py-3 text-left text-[#0B1938] shadow-[0_10px_22px_-14px_rgba(197,160,89,0.95)] transition-all duration-150 hover:from-[#DFC07E] hover:to-[#CBA65F] hover:shadow-[0_12px_26px_-14px_rgba(197,160,89,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C81] focus-visible:ring-offset-2 active:scale-[0.98] active:from-[#B8934C] active:to-[#AB8742] disabled:cursor-wait disabled:opacity-60"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/35 transition-colors group-active:bg-white/45">
                          <CheckSquare className="h-5 w-5" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[15px] font-black leading-snug">
                            {delivering === item.id
                              ? "Registrando entrega..."
                              : `Entregar ${item.pendingQuantity}x ${item.name}${
                                  item.deliveredQuantity > 0
                                    ? ` (falta ${item.pendingQuantity})`
                                    : ""
                                }`}
                          </span>
                          {item.deliveredQuantity > 0 && (
                            <span className="mt-0.5 block text-[10px] font-semibold leading-snug text-[#0B1938]/70">
                              Ya entregado: {item.deliveredQuantity} de{" "}
                              {item.quantity}
                              {lastTime ? ` · ${lastTime}` : ""}
                            </span>
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </section>
          </main>

          {/* PIE FIJO — acción principal siempre accesible */}
          <footer className="shrink-0 border-t border-[#0F4C81]/10 bg-white/95 px-3 pt-2.5 pb-[max(0.65rem,env(safe-area-inset-bottom))] shadow-[0_-10px_28px_-22px_rgba(11,25,56,0.55)] backdrop-blur sm:px-4">
            <div className="mx-auto w-full max-w-6xl">
              <button
                type="button"
                onClick={reiniciarEscaner}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border border-[#0F4C81]/15 bg-[#0F4C81] py-3.5 text-xs font-black uppercase tracking-widest text-white shadow-[0_10px_24px_-14px_rgba(15,76,129,0.85)] transition-all duration-150 hover:border-[#C5A059]/40 hover:bg-[#C5A059] hover:text-[#0B1938] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F4C81] focus-visible:ring-offset-2 active:scale-[0.98]"
              >
                <RotateCcw className="h-4 w-4" /> Escanear Siguiente Cliente
              </button>
            </div>
          </footer>
        </div>
      )}
    </div>
  );
}