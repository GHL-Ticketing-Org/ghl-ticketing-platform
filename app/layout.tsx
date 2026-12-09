// app/layout.tsx
import type { Metadata, Viewport } from "next";
import { Bebas_Neue, Inter, Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, Loader2 } from "lucide-react";
import "./globals.css";
import ClientLayout from "./ClientLayout"; // <-- ESTO ES VITAL
import Preloader from "@/components/Preloader";

const bebas = Bebas_Neue({ weight: "400", subsets: ["latin"], variable: "--font-bebas", display: "swap" });
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", display: "swap" });
// Serif editorial para el logotipo y los acentos premium del sitio público.
const playfair = Playfair_Display({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
  variable: "--font-playfair",
  display: "swap",
});

export const metadata: Metadata = {
  title: "GHL Lago Titicaca | Ticketing Premium",
  description: "Asegura tu lugar en los eventos más exclusivos.",
  // Favicon e iconos de instalación generados desde el símbolo "ghl" de
  // public/images/logo-ghl-transparente.png (sin el texto inferior, para que
  // se lea nítido en tamaños pequeños). Versiones 2x (64/128 px) incluidas
  // para pantallas HiDPI; Apple usa fondo blanco porque iOS no admite
  // transparencia en el icono de inicio.
  icons: {
    icon: [
      { url: "/images/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
      { url: "/images/icons/favicon-64x64.png", sizes: "64x64", type: "image/png" },
      { url: "/images/icons/favicon-128x128.png", sizes: "128x128", type: "image/png" },
      { url: "/images/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/images/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/images/icons/apple-touch-icon-180x180.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  // Chrome (Google Translate) reescribe nodos de texto antes de hidratar y
  // provoca un hydration mismatch que deja la página sin interactividad.
  // Safari no traduce automáticamente, por eso el fallo solo se veía allí.
  other: {
    google: "notranslate",
  },
};

// El chrome del navegador móvil usa el fondo del sitio (noche), nunca el
// azul por defecto: acompaña al Preloader sin añadir una franja de color.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#09090B",
};

// CSS crítico inline: se aplica en el PRIMER pintado, sin esperar a la hoja
// de estilos. Garantiza (1) que el Preloader ya cubre la pantalla y (2) que
// ninguna barra de carga superior de Next.js/nprogress pueda asomar.
const CRITICAL_CSS = `
.preloader-root{position:fixed;inset:0;z-index:100000;pointer-events:none}
.preloader-surface{position:fixed;inset:0;background-color:#f4f1ea;color:#0b1938}
html:has(.preloader-root){background-color:#f4f1ea}
#nprogress,.nprogress,nextjs-toploader,[class*="toploader"],[id*="nprogress"],#__next-build-watcher{display:none!important;opacity:0!important}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" translate="no" suppressHydrationWarning data-scroll-behavior="smooth" className={`${inter.variable} ${bebas.variable} ${jakarta.variable} ${playfair.variable}`}>
      <body className="flex flex-col min-h-screen bg-background text-text-main font-sans antialiased">
        {/* Primer frame = Preloader. El CSS crítico va inline para que la
            marca cubra la pantalla antes de cualquier otro pintado. */}
        <style dangerouslySetInnerHTML={{ __html: CRITICAL_CSS }} />
        {/* El preloader se retira si no hay JS (sin animación de salida). */}
        <noscript>
          <style>{`.preloader-root{display:none!important}`}</style>
        </noscript>
        {/* Preloader de marca: solo en la carga inicial. Las navegaciones
            internas las anima View Transitions (app/template.tsx). */}
        <Preloader />
        {/* AQUÍ ENVUELVES CON CLIENTLAYOUT */}
        <ClientLayout>{children}</ClientLayout>
        <Toaster
          position="top-center"
          theme="light"
          closeButton
          icons={{
            success: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
            error: <AlertCircle className="h-4 w-4 text-rose-500" />,
            warning: <AlertTriangle className="h-4 w-4 text-amber-500" />,
            info: <Info className="h-4 w-4 text-blue-500" />,
            loading: <Loader2 className="h-4 w-4 animate-spin text-slate-400" />,
          }}
          toastOptions={{
            style: {
              background: "#FFFFFF",
              color: "#0B1938",
              border: "1px solid #E2E8F0",
              borderRadius: "14px",
              boxShadow: "0 12px 32px -20px rgba(11,25,56,0.35)",
            },
            classNames: {
              title: "text-[13px] font-semibold text-[#0B1938]",
              description: "text-[12px] text-slate-500",
              actionButton: "!bg-[#1D5BFF] !text-white",
              cancelButton: "!bg-white !text-slate-600 !border !border-gray-200",
              closeButton: "!bg-white !border !border-gray-200 !text-slate-400",
            },
          }}
        />
      </body>
    </html>
  );
}