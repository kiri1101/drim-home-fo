import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'

/**
 * The map style is configuration, never a literal (drim-home-fo#3). Phase B
 * default: OpenFreeMap's no-key vector style. Read at build time because the
 * CSP must list the same origin.
 */
const mapStyleUrl = process.env.NUXT_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/positron'
const mapOrigin = new URL(mapStyleUrl).origin

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  modules: ['nuxt-security'],
  devtools: { enabled: true },
  // Both are required: the plugin compiles Tailwind, the css entry loads the
  // sheet. Either alone produces no CSS and no error.
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },
  // Phase B: fixtures ship inside the server bundle, so a production build
  // serves them with no file-system path to configure. Removed at integration.
  nitro: {
    serverAssets: [{ baseName: 'fixtures', dir: fileURLToPath(new URL('./fixtures', import.meta.url)) }],
  },
  runtimeConfig: {
    // Server only. NUXT_API_BASE, NUXT_API_TIMEOUT_MS and NUXT_TRUST_PROXY override them when the server starts.
    apiBase: 'http://drim-home.test',
    apiTimeoutMs: 8000,
    // Believe X-Forwarded-For only behind a reverse proxy we run (production's nginx).
    trustProxy: false,
    public: { mapStyleUrl },
  },
  /*
   * drim-home-fo#6. Every value is explicit: the module's defaults would rate-
   * limit one browser loading a feed of images (150 requests / 5 min), upgrade
   * the browser tests' http:// requests to https://, and set a cross-origin
   * embedder policy the map does not need; corsHandler, xssValidator and
   * removeLoggers are decided below too. The CSP is enforced, not
   * report-only: test/browser/security.spec.ts proves no page violates it.
   */
  security: {
    rateLimiter: false, // rate limiting belongs at the edge and in Laravel
    corsHandler: false, // the default answers access-control-allow-origin: * everywhere; no cross-origin consumer exists
    xssValidator: false, // it 400s any text FilterXSS would alter ("Loyer < 100 000"); Vue escapes output, the CSP is enforced, Laravel validates input
    removeLoggers: false, // the default strips every console.* from the bundles; console is the only diagnostic channel until error tracking exists
    headers: {
      crossOriginEmbedderPolicy: 'unsafe-none',
      crossOriginOpenerPolicy: 'same-origin',
      crossOriginResourcePolicy: 'same-origin',
      referrerPolicy: 'strict-origin-when-cross-origin',
      xFrameOptions: 'DENY',
      strictTransportSecurity: { maxAge: 31536000, includeSubdomains: true },
      permissionsPolicy: { camera: [], microphone: [], geolocation: [], 'display-capture': [], fullscreen: [] },
      contentSecurityPolicy: {
        'default-src': ["'self'"],
        'base-uri': ["'none'"],
        'object-src': ["'none'"],
        'frame-ancestors': ["'none'"],
        'form-action': ["'self'"],
        'script-src': ["'self'", "'strict-dynamic'", "'nonce-{{nonce}}'"],
        'script-src-attr': ["'none'"],
        // Inline style attributes (aspect ratios, MapLibre's positioning) need this; script stays strict.
        'style-src': ["'self'", "'unsafe-inline'"],
        // The map's sprite and tiles are fetched, not loaded as <img>: no map origin here.
        'img-src': ["'self'", 'data:', 'blob:'],
        'font-src': ["'self'"],
        'connect-src': ["'self'", mapOrigin],
        // MapLibre's worker is a same-origin module worker (/_nuxt/maplibre-gl-worker.*.mjs);
        // it only goes through a blob: URL when the worker URL is cross-origin.
        'worker-src': ["'self'"],
        'child-src': ["'self'"],
        'upgrade-insecure-requests': false,
      },
    },
  },
  app: {
    head: {
      htmlAttrs: { lang: 'fr' },
      title: 'DrymHome',
      meta: [{ name: 'theme-color', content: '#FAF7F2' }],
      link: [
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/montserrat-latin.woff2', crossorigin: 'anonymous' },
        { rel: 'preload', as: 'font', type: 'font/woff2', href: '/fonts/fraunces-latin.woff2', crossorigin: 'anonymous' },
      ],
    },
  },
})
