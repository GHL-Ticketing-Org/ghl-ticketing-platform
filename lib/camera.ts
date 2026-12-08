// lib/camera.ts
// ============================================================
// Configuración compartida de cámara para los escáneres QR.
//
// IMPORTANTE: las constraints iniciales deben ser mínimas. Algunos
// Chrome móviles rechazan el stream (y no muestran el prompt de
// permiso) si se envían constraints avanzadas como `focusMode`.
// El foco continuo se aplica DESPUÉS de obtener el stream, de forma
// best-effort, cuando el dispositivo lo soporta.
// ============================================================

type FocusConstraintSet = MediaTrackConstraintSet & {
  focusMode?: "continuous" | "single-shot" | "manual";
};

/**
 * Constraints mínimas para pedir la cámara trasera. Es el mismo formato
 * que funcionaba antes: `{ facingMode: "environment" }`.
 */
export function buildVideoConstraints(): MediaTrackConstraints {
  return { facingMode: "environment" };
}

/** Recuadro de escaneo responsivo (px) según el viewport. */
export function computeQrBoxSize(): number {
  const smallestSide = Math.min(window.innerWidth, window.innerHeight);
  return Math.max(180, Math.min(260, Math.floor(smallestSide * 0.7)));
}

/** true si el navegador puede abrir la cámara en este contexto. */
export function canUseCamera(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    (typeof window === "undefined" || window.isSecureContext)
  );
}

/** Estado del permiso de cámara cuando el navegador lo expone. */
export async function getCameraPermissionState(): Promise<
  "granted" | "denied" | "prompt" | "unknown"
> {
  try {
    if (!navigator.permissions?.query) return "unknown";
    const status = await navigator.permissions.query({
      name: "camera" as PermissionName,
    });
    return status.state as "granted" | "denied" | "prompt";
  } catch {
    return "unknown";
  }
}

/**
 * Aplica foco continuo al track ya activo. No debe usarse antes de
 * `getUserMedia`: es un ajuste opcional para mejorar el enfoque.
 */
export async function applyContinuousFocus(containerId: string): Promise<void> {
  try {
    const video = document.querySelector<HTMLVideoElement>(
      `#${containerId} video`
    );
    const stream = video?.srcObject as MediaStream | null;
    const track = stream?.getVideoTracks?.()[0];
    if (!track?.applyConstraints) return;

    const capabilities = track.getCapabilities?.() as
      | (MediaTrackCapabilities & { focusMode?: string[] })
      | undefined;
    if (
      Array.isArray(capabilities?.focusMode) &&
      !capabilities.focusMode.includes("continuous")
    ) {
      return;
    }

    await track.applyConstraints({
      advanced: [{ focusMode: "continuous" } as FocusConstraintSet],
    });
  } catch {
    // El foco continuo es una mejora opcional: si falla, la cámara sigue.
  }
}

/** Mensaje accionable para el overlay de error de cámara. */
export function describeCameraError(error: unknown): string {
  if (!canUseCamera()) {
    return "La cámara requiere HTTPS (o localhost) y un navegador compatible. Abre el sitio con HTTPS y vuelve a intentar.";
  }

  const name = (error as { name?: string })?.name ?? "";
  const message = (error as { message?: string })?.message ?? "";

  if (
    name === "NotAllowedError" ||
    name === "PermissionDeniedError" ||
    /permission|denied|notallowed/i.test(message)
  ) {
    return "Permiso de cámara bloqueado. En Chrome: toca el candado junto a la dirección → Permisos → Cámara → Permitir, y recarga la página.";
  }

  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No se encontró una cámara en este dispositivo.";
  }

  if (name === "NotReadableError" || name === "TrackStartError") {
    return "La cámara está ocupada por otra aplicación. Ciérrala y vuelve a intentar.";
  }

  if (
    name === "OverconstrainedError" ||
    name === "ConstraintNotSatisfiedError"
  ) {
    return "La cámara no soporta la configuración solicitada. Vuelve a intentar.";
  }

  return "No se pudo iniciar la cámara. Revisa los permisos del navegador.";
}
