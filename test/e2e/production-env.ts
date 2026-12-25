/**
 * What a production build refuses to start without (`server/plugins/required-config.ts`).
 * The e2e servers are production builds, so each file calls this before `setup()`
 * spawns its server, with the port it fixes, because the site origin names it.
 * A secret set by CI is kept; any other value is test-only.
 */
export function useProductionEnv(port: number): string {
  process.env.NUXT_SESSION_PASSWORD ||= 'e2e-only-session-secret-not-for-production-use'
  process.env.NUXT_SITE_ORIGIN = `http://127.0.0.1:${port}`
  return process.env.NUXT_SITE_ORIGIN
}
