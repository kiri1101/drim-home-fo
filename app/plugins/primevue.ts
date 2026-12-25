import PrimeVue from 'primevue/config'
import ConfirmationService from 'primevue/confirmationservice'
import ToastService from 'primevue/toastservice'

/**
 * PrimeVue 4.5.5 (MIT), unstyled: it supplies behaviour — focus containment,
 * Escape, scroll locking, focus return — and every pixel comes from our tokens
 * through pass-through classes. Components are imported where they are used,
 * never registered globally. Pinned exactly: npm's `latest` is the
 * commercially licensed 5.x (test/unit/licences.test.ts).
 */
export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.vueApp.use(PrimeVue, { unstyled: true })
  nuxtApp.vueApp.use(ConfirmationService)
  nuxtApp.vueApp.use(ToastService)
})
