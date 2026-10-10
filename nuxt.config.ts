import { fileURLToPath } from 'node:url'
import tailwindcss from '@tailwindcss/vite'

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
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
