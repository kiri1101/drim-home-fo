/** `nuxt.config.ts`'s default site origin: the one `npm run dev` serves. */
const DEVELOPMENT_SITE_ORIGIN = 'http://localhost:3000'

/**
 * A production server refuses to start without what accounts need (spec §3):
 * a session secret long enough to seal with, and the site's own origin, which
 * the CSRF guard compares requests against. Failing here, at startup, beats
 * failing on the first sign-in, or letting every state-changing request
 * through an origin check against the wrong site.
 *
 * Nitro writes `process.env.NODE_ENV` into the build, so every production
 * build checks, however the process is started.
 */
export default defineNitroPlugin(() => {
  if (process.env.NODE_ENV !== 'production') {
    return
  }
  const { sessionPassword, siteOrigin } = useRuntimeConfig()
  const problems: string[] = []
  if (sessionPassword.length < 32) {
    problems.push('NUXT_SESSION_PASSWORD must be set to a secret of at least 32 characters.')
  }
  if (!URL.canParse(siteOrigin) || new URL(siteOrigin).origin !== siteOrigin || siteOrigin === DEVELOPMENT_SITE_ORIGIN) {
    problems.push(`NUXT_SITE_ORIGIN must be set to this site's own origin, with no path or final slash, such as https://drymhome.com (got "${siteOrigin}").`)
  }
  if (problems.length > 0) {
    throw new Error(`Refusing to start: ${problems.join(' ')}`)
  }
})
