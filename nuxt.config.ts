import tailwindcss from '@tailwindcss/vite'

/**
 * The map style is configuration, never a literal (drim-home-fo#3). Phase B
 * default: OpenFreeMap's no-key vector style. Read at build time because the
 * CSP must list the same origin.
 */
const mapStyleUrl = process.env.NUXT_PUBLIC_MAP_STYLE_URL ?? 'https://tiles.openfreemap.org/styles/positron'
const mapOrigin = new URL(mapStyleUrl).origin

/**
 * Where listing photos load from: Laravel's public storage, straight from the
 * browser rather than through this server (spec §1). Read at build time,
 * because the CSP must list it, with the same caveat as the map origin
 * (drim-home-fo#33). It must be the origin of the backend's APP_URL.
 */
const mediaOrigin = new URL(process.env.NUXT_MEDIA_ORIGIN ?? 'http://localhost:8000').origin

const UPLOAD_CEILING = 25 * 1024 * 1024

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  modules: ['nuxt-security'],
  devtools: { enabled: true },
  // Both are required: the plugin compiles Tailwind, the css entry loads the
  // sheet. Either alone produces no CSS and no error.
  css: ['~/assets/css/main.css'],
  vite: { plugins: [tailwindcss()] },
  runtimeConfig: {
    // Server only. NUXT_API_BASE, NUXT_API_TIMEOUT_MS and NUXT_TRUST_PROXY override them when the server starts.
    apiBase: 'http://localhost:8000',
    apiTimeoutMs: 8000,
    uploadTimeoutMs: 60000,
    // Believe X-Forwarded-For only behind a reverse proxy we run (production's nginx).
    trustProxy: false,
    // Server only (spec §3). NUXT_SESSION_PASSWORD seals the account session; NUXT_SITE_ORIGIN
    // is this site's own origin. A production server refuses to start without either
    // (server/plugins/required-config.ts), so these defaults only ever serve `npm run dev`.
    sessionPassword: '',
    siteOrigin: 'http://localhost:3000',
    public: { mapStyleUrl, uploads: { photoMaxMb: 20, documentMaxMb: 5, photoMinEdge: 800 }, photoPollMs: 4000, photoPollMaxMs: 30000 },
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
        // Listing photos come from Laravel's public storage (spec §1).
        'img-src': ["'self'", 'data:', 'blob:', mediaOrigin],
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
  routeRules: {
    '/api/identity': { security: { requestSizeLimiter: { maxUploadFileRequestInBytes: UPLOAD_CEILING } } },
    '/api/agent/properties/*/photos': { security: { requestSizeLimiter: { maxUploadFileRequestInBytes: UPLOAD_CEILING } } },
    '/listings': { redirect: '/agent/republier' },
    '/nouveau-mot-de-passe': { security: { headers: { referrerPolicy: 'no-referrer' } } },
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
