// app/scanner/ScannerClient.tsx
"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { Html5Qrcode, Html5QrcodeScannerState } from "html5-qrcode";
import { signOut } from "next-auth/react";
import { processScan } from "@/app/actions/scan";
import LimaClock from "@/components/LimaClock";
import { getLimaDate } from "@/lib/dates";
import { compactOrderCode } from "@/lib/order-code";
import { shouldShowZoneLabel } from "@/lib/zone-display";
import { CheckCircle2, XCircle, AlertTriangle, ScanLine, LogOut, RotateCcw, Zap, Percent } from "lucide-react";
import { buildVideoConstraints, computeQrBoxSize, canUseCamera, getCameraPermissionState, applyContinuousFocus, describeCameraError } from "@/lib/camera";

type ScanStatus = "VALID" | "USED" | "INVALID" | "NOT_FOUND" | "CANCELLED" | "ERROR";

/** Tiempo en pantalla del resultado (solo nombre y zona). */
const AUTO_RESET_SECONDS = 5;

type ScanTicketInfo = {
  code: string;
  orderCode?: string;
  zoneName: string;
  accessModel?: string;
  eventZoneCount?: number;
  ownerName: string;
  scannedAt?: string | Date;
  isCollaboratorOrder?: boolean;
  isDiscountOrder?: boolean;
  discountAmount?: number;
};

// Singleton AudioContext para evitar exceder el límite de navegadores móviles
let sharedAudioCtx: AudioContext | null = null;
function playBeep(freq: number, dur = 0.15) {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume();
    }
    const osc = sharedAudioCtx.createOscillator();
    const g = sharedAudioCtx.createGain();
    osc.connect(g);
    g.connect(sharedAudioCtx.destination);
    osc.frequency.value = freq;
    osc.type = "sine";
    g.gain.setValueAtTime(0.25, sharedAudioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, sharedAudioCtx.currentTime + dur);
    osc.start();
    osc.stop(sharedAudioCtx.currentTime + dur);
  } catch {}
}

// ✅ Recibe la sesión como prop
export default function ScannerClient({ session }: { session: any }) {
  const [modoEscaner, setModoEscaner] = useState(true);
  const [scanResult, setScanResult] = useState<{
    status: ScanStatus;
    message: string;
    ticketInfo?: ScanTicketInfo;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [autoResetTimer, setAutoResetTimer] = useState<number>(AUTO_RESET_SECONDS);
  const [scanAt, setScanAt] = useState<Date | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const processingRef = useRef(false);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: "", at: 0 });
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const destroyScanner = async () => {
    if (scannerRef.current) {
      try {
        const state = scannerRef.current.getState();
        if (state === Html5QrcodeScannerState.SCANNING || state === Html5QrcodeScannerState.PAUSED) {
          await scannerRef.current.stop();
        }
        scannerRef.current.clear();
      } catch (e) {
        console.warn("[scanner] Advertencia al detener cámara:", e);
      }
      scannerRef.current = null;
    }
    const container = document.getElementById("qr-reader");
    if (container) {
      container.innerHTML = "";
    }
  };

  const reiniciarCamara = useCallback(async () => {
    if (timerIntervalRef.current) {
      clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    setModoEscaner(false);
    setScanResult(null);
    setScanAt(null);
    setCameraError(null);
    processingRef.current = false;
    await destroyScanner();
    setTimeout(() => {
      setModoEscaner(true);
    }, 100);
  }, []);

  const iniciarEscaner = useCallback(async () => {
    const readerElement = document.getElementById("qr-reader");
    if (!readerElement) return;

    // No intentar getUserMedia en contextos donde el navegador lo bloqueará
    // silenciosamente (HTTP en LAN, navegador sin soporte).
    if (!canUseCamera()) {
      setCameraError(describeCameraError(null));
      return;
    }

    const permission = await getCameraPermissionState();
    if (permission === "denied") {
      setCameraError(
        describeCameraError({ name: "NotAllowedError" })
      );
      return;
    }

    await destroyScanner();

    const scanner = new Html5Qrcode("qr-reader", {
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
          if (lastScanRef.current.code === decodedText && now - lastScanRef.current.at < 3000) return;

          processingRef.current = true;
          lastScanRef.current = { code: decodedText, at: now };
          // Evita que se rendericen datos de la orden escaneada anteriormente.
          setScanResult(null);
          setCameraError(null);

          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            navigator.vibrate(40);
          }
          setLoading(true);

          try {
            await scanner.stop();
            scanner.clear();
            scannerRef.current = null;
          } catch (e) {
            console.warn("[scanner] Error deteniendo stream tras lectura:", e);
          }

          let result: any;
          try {
            // El servidor obtiene el actor desde la sesión; el cliente no lo envía.
            result = await processScan(decodedText);
          } catch (err: any) {
            result = { status: "ERROR", message: err?.message ?? "Error inesperado de comunicación" };
          }

          setLoading(false);

          if (result.status === "VALID") {
            playBeep(880, 0.12);
            setTimeout(() => playBeep(1320, 0.15), 100);
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              navigator.vibrate([60, 40, 60]);
            }
          } else if (result.status === "USED") {
            playBeep(440, 0.35);
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              navigator.vibrate([200, 100, 200]);
            }
          } else {
            playBeep(220, 0.4);
            if (typeof navigator !== "undefined" && "vibrate" in navigator) {
              navigator.vibrate([300, 100, 300]);
            }
          }

          const t = result.ticket;

          setScanAt(new Date());
          setScanResult({
            status: result.status,
            message: result.message,
            ticketInfo: t
              ? {
                  code: t.code,
                  orderCode: t.order?.code,
                  zoneName: t.zone?.name ?? "",
                  accessModel: t.order?.event?.accessModel,
                  eventZoneCount: result.eventZoneCount,
                  ownerName: t.ownerName ?? "Sin nombre",
                  scannedAt: t.scannedAt,
                  isCollaboratorOrder: t.order?.isCollaboratorOrder === true,
                  isDiscountOrder:
                    Boolean(t.order?.discountCode) &&
                    Number(t.order?.discountAmount ?? 0) > 0,
                  discountAmount: Number(t.order?.discountAmount ?? 0),
                }
              : undefined,
          });

          setModoEscaner(false);

          setAutoResetTimer(AUTO_RESET_SECONDS);
          timerIntervalRef.current = setInterval(() => {
            setAutoResetTimer((prev) => {
              if (prev <= 1) {
                if (timerIntervalRef.current) clearInterval(timerIntervalRef.current);
                reiniciarCamara();
                return 0;
              }
              return prev - 1;
            });
          }, 1000);
        },
        () => {}
      );

      // Foco continuo best-effort DESPUÉS de obtener el stream. Pedirlo en
      // las constraints iniciales impedía el prompt en algunos Chrome móvil.
      setTimeout(() => void applyContinuousFocus("qr-reader"), 300);
    } catch (err: any) {
      console.error("[scanner] Error iniciando cámara:", err);
      setCameraError(describeCameraError(err));
      setLoading(false);
    }
  }, [reiniciarCamara]);

  useEffect(() => {
    let isMounted = true;

    if (modoEscaner) {
      const initTimer = setTimeout(async () => {
        if (!isMounted) return;
        await iniciarEscaner();
      }, 150);

      return () => {
        isMounted = false;
        clearTimeout(initTimer);
        destroyScanner();
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
          timerIntervalRef.current = null;
        }
      };
    }

    return () => {
      isMounted = false;
      destroyScanner();
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
        timerIntervalRef.current = null;
      }
    };
  }, [modoEscaner, iniciarEscaner]);

  // La zona solo se muestra si el evento tiene entradas realmente distintas.
  const showZone = scanResult?.ticketInfo
    ? shouldShowZoneLabel({
        zoneName: scanResult.ticketInfo.zoneName,
        zoneCount: scanResult.ticketInfo.eventZoneCount,
        accessModel: scanResult.ticketInfo.accessModel,
      })
    : false;
  const orderCode = scanResult?.ticketInfo?.orderCode ?? "";

  return (
    <div className="min-h-screen bg-[#F4F6FA] text-[#0B1938] flex flex-col select-none">
      {/* MODO ESCÁNER ACTIVO */}
      {modoEscaner && (
        <>
          <header className="w-full max-w-md mx-auto flex justify-between items-center px-4 py-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#C5A059]/10 border border-[#C5A059]/20 flex items-center justify-center">
                <ScanLine className="w-4 h-4 text-[#C5A059]" />
              </div>
              <div>
                <h1 className="text-sm font-display font-black text-[#0B1938] uppercase tracking-wider leading-none">
                  Control Acceso
                </h1>
                <p className="text-[11px] font-bold text-slate-500 mt-0.5 leading-none">
                  {session?.user?.name || "Seguridad"}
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

          <main className="flex-1 flex flex-col items-center justify-center px-4 pb-6">
            <div className="w-full max-w-sm max-h-[58vh] bg-white border border-gray-200 rounded-3xl overflow-hidden relative aspect-square shadow-sm flex items-center justify-center">
              <div id="qr-reader" className="w-full h-full" />

              {loading && (
                <div className="absolute inset-0 bg-white/90 flex flex-col items-center justify-center z-20 backdrop-blur-sm animate-in fade-in duration-100">
                  <div className="w-12 h-12 rounded-full border-4 border-[#0F4C81] border-t-transparent animate-spin mb-3" />
                  <p className="text-[#0F4C81] font-black text-sm uppercase tracking-widest animate-pulse">
                    Verificando Ticket...
                  </p>
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-red-50/95 p-6 text-center z-30">
                  <AlertTriangle className="w-10 h-10 text-red-500 mb-3" />
                  <p className="text-red-700 text-sm font-medium mb-4">{cameraError}</p>
                  <button
                    type="button"
                    onClick={reiniciarCamara}
                    className="bg-red-600 hover:bg-red-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider shadow-lg"
                  >
                    Reintentar
                  </button>
                </div>
              )}
            </div>

            <div className="w-full max-w-sm mt-5 space-y-2.5">
              <button
                type="button"
                onClick={reiniciarCamara}
                className="w-full bg-[#0F4C81] hover:bg-[#C5A059] active:scale-98 text-white font-black uppercase tracking-widest text-xs py-4 rounded-2xl flex items-center justify-center gap-2 transition-all shadow-lg min-h-[48px]"
              >
                <RotateCcw className="w-4 h-4" /> Re-alinear Cámara
              </button>
              <p className="text-slate-500 text-[11px] text-center font-medium">
                Apunta al código QR. La lectura es automática e inmediata.
              </p>
            </div>
          </main>
        </>
      )}

      {/* MODO RESULTADO VISUAL FULL-SCREEN */}
      {!modoEscaner && scanResult && (
        <div
          role="button"
          tabIndex={0}
          onClick={reiniciarCamara}
          onKeyDown={(e) => e.key === "Enter" && reiniciarCamara()}
          className={`flex-1 flex flex-col items-center justify-between gap-4 p-6 sm:p-8 overflow-y-auto cursor-pointer select-none transition-colors duration-200 animate-in fade-in duration-150 ${
            scanResult.status === "VALID"
              ? "bg-emerald-600 active:bg-emerald-700"
              : scanResult.status === "USED"
              ? "bg-amber-600 active:bg-amber-700"
              : "bg-rose-700 active:bg-rose-800"
          }`}
        >
          <div className="w-full flex justify-between items-center text-white/80 text-xs font-black uppercase tracking-widest pt-2">
            <span className="flex items-center gap-1.5">
              <Zap className="w-4 h-4" /> GHL Portería
            </span>
            <div className="flex items-center gap-2">
              {scanAt && (
                <span className="bg-black/20 px-3 py-1 rounded-full text-[10px] font-mono font-bold normal-case tracking-normal">
                  {getLimaDate(scanAt)}
                </span>
              )}
              <span className="bg-black/20 px-3 py-1 rounded-full text-[10px]">
                Toca la pantalla para continuar ({autoResetTimer}s)
              </span>
            </div>
          </div>

          <div className="flex flex-col items-center justify-center text-center my-auto max-w-sm w-full">
            {scanResult.status === "VALID" && (
              <CheckCircle2 className="w-20 h-20 sm:w-24 sm:h-24 text-white mb-3 drop-shadow-xl animate-in zoom-in-75 duration-200" />
            )}
            {scanResult.status === "USED" && (
              <AlertTriangle className="w-20 h-20 sm:w-24 sm:h-24 text-white mb-3 drop-shadow-xl animate-in zoom-in-75 duration-200" />
            )}
            {scanResult.status !== "VALID" && scanResult.status !== "USED" && (
              <XCircle className="w-20 h-20 sm:w-24 sm:h-24 text-white mb-3 drop-shadow-xl animate-in zoom-in-75 duration-200" />
            )}

            <h2 className="text-3xl sm:text-4xl font-display font-black text-white uppercase tracking-wider mb-2 leading-none drop-shadow-lg">
              {scanResult.status === "VALID"
                ? "ACCESO PERMITIDO"
                : scanResult.status === "USED"
                ? "YA FUE USADO"
                : "ACCESO DENEGADO"}
            </h2>

            <p className="text-white font-medium text-base sm:text-lg mb-4 drop-shadow-md">
              {scanResult.message}
            </p>

            {scanResult.ticketInfo && (
              <div className="bg-black/35 border border-white/25 rounded-2xl p-4 w-full text-center backdrop-blur-md shadow-2xl">
                <p className="text-white font-display font-black text-2xl uppercase tracking-wide">
                  {scanResult.ticketInfo.ownerName}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2">
                  {scanResult.ticketInfo.isCollaboratorOrder && (
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-400 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-[#0B1938] shadow-sm">
                      <Zap className="h-3.5 w-3.5" /> Colaborador
                    </div>
                  )}
                  {scanResult.ticketInfo.isDiscountOrder && (
                    <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-400 px-3 py-1 text-[11px] font-black uppercase tracking-widest text-[#0B1938] shadow-sm">
                      <Percent className="h-3.5 w-3.5" /> Descuento aplicado
                    </div>
                  )}
                </div>
                {showZone && (
                  <div className="mb-2 mt-2 inline-block rounded-full bg-white px-3 py-1 text-xs font-black uppercase tracking-widest text-black">
                    ZONA: {scanResult.ticketInfo.zoneName}
                  </div>
                )}
                {orderCode && (
                  <div className="mb-1 mt-2">
                    <span className="inline-flex max-w-full items-center rounded-full border border-[#C5A059]/60 bg-[#C5A059] px-3 py-1 font-mono text-[10px] font-black uppercase tracking-wide text-[#0B1938]">
                      <span className="hidden md:inline">Orden {orderCode}</span>
                      <span className="md:hidden">
                        Orden {compactOrderCode(orderCode)}
                      </span>
                    </span>
                  </div>
                )}
                <p className="mt-1 select-all font-mono text-xs text-white/70">
                  {scanResult.ticketInfo.code}
                </p>
                {scanResult.ticketInfo.scannedAt && (
                  <p className="text-white/80 text-[11px] font-mono font-bold mt-1">
                    {getLimaDate(scanResult.ticketInfo.scannedAt)}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="w-full max-w-sm pb-2">
            <div className="bg-white text-gray-900 font-black uppercase tracking-widest text-xs py-4 px-6 rounded-2xl shadow-2xl flex items-center justify-center gap-2 text-center pointer-events-none">
              <RotateCcw className="w-4 h-4" /> Toca para Escanear Siguiente
            </div>
          </div>
        </div>
      )}
    </div>
  );
}