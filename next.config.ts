// next.config.ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Compresión gzip/brotli automática para assets
  compress: true,

  // Next.js (App Router) no tiene un "Top Loader" propio: la única barra
  // superior posible vendría de un componente de terceros. No hay ninguno
  // instalado y app/layout.tsx deja además un guard CSS. Aquí desactivamos
  // el indicador/badge de desarrollo para que no asome ningún chrome de Next.
  devIndicators: false,

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.supabase.co',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
    ],
    // Formatos modernos de compresión: AVIF (máxima compresión) y WebP
    formats: ['image/avif', 'image/webp'],
    // Puntos de quiebre optimizados para móviles (375px iPhone/Android) hasta pantallas 2K
    deviceSizes: [375, 414, 640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Caché de imágenes transformadas por 30 días en el CDN de Next.js
    minimumCacheTTL: 2592000,
  },

  experimental: {
    agentUpgrade: "security",
    serverActions: {
      bodySizeLimit: '10mb',
    },
  },

  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
