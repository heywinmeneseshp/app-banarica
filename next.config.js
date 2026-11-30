/** @type {import('next').NextConfig} */

const nextConfig = {
  reactStrictMode: true,
  // Permite compilar en otra carpeta (NEXT_DIST_DIR) sin tocar la .next del servidor de desarrollo.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  swcMinify: true,
  // Necesario para el build de Docker (ver Dockerfile): genera .next/standalone,
  // una carpeta autocontenida con solo lo necesario para correr `node server.js`
  // sin arrastrar todo node_modules a la imagen final. No afecta el deploy en
  // Vercel, que lo ignora.
  output: 'standalone',
  images: {
    domains: ['placeimg.com', 'banarica.com'], // Para permitir imágenes de esos dominios
  },
  transpilePackages: ['@react-pdf/renderer'],
};

// Cache del service worker: el de next-pwa, sin el de "cross-origin". Los datos de la API
// (otro dominio) ya los guarda la capa offline de axios (src/utils/offline) en IndexedDB; el
// cache de next-pwa (1 h, 32 respuestas) daria resultados mezclados con los de esa capa.
const runtimeCaching = require('next-pwa/cache').filter((c) => c.options?.cacheName !== 'cross-origin');

const withPWA = require('next-pwa')({
  dest: 'public',
  runtimeCaching,
  // Pantalla que se muestra si sin internet se abre una pagina que nunca se visito con conexion.
  fallbacks: { document: '/_offline' },
  // Por defecto next-pwa recarga la pagina al volver la conexion: borraria un formulario a medio llenar.
  reloadOnOnline: false,
  disable: process.env.NODE_ENV === 'development', // ✅ desactiva el PWA en desarrollo
  register: true,
  skipWaiting: true, // Opcional: hace que el SW tome control inmediatamente en producción
});

module.exports = withPWA(nextConfig);
