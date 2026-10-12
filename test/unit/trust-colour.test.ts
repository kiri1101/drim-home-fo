import { readdirSync, readFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * "The moment teal is used for a non-trust affordance, every verification
 * badge on the platform loses its meaning" (Phase A spec). The rule is
 * enforced here, not left to review.
 */
const APP = fileURLToPath(new URL('../../app', import.meta.url))
const ALLOWED = new Set(['assets/css/main.css', 'components/TrustScore.vue', 'components/TrustBadge.vue'])
const TRUST = /--color-trust|\b(?:text|bg|border|ring|fill|stroke|outline|decoration)-trust\b/

describe('trust colour', () => {
  it('appears only in the trust components and the token definition', () => {
    const offenders = (readdirSync(APP, { recursive: true }) as string[])
      .filter(file => /\.(vue|css|ts)$/.test(file))
      .map(file => relative(APP, join(APP, file)).replaceAll('\\', '/'))
      .filter(file => !ALLOWED.has(file) && TRUST.test(readFileSync(join(APP, file), 'utf8')))
    expect(offenders).toEqual([])
  })

  it('is used by both trust components', () => {
    for (const file of ['components/TrustScore.vue', 'components/TrustBadge.vue']) {
      expect(readFileSync(join(APP, file), 'utf8'), file).toMatch(TRUST)
    }
  })
})
