import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * The app is written for Nuxt 4. `npm audit fix --force` once rewrote the
 * range to `^3.7.4` — with `--force` npm may pick any version outside the
 * vulnerable range, a lower major included — and the dev server stopped
 * starting (drim-home-fo#40). This fails first, with the reason in view.
 */
const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const read = (path: string) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'))

describe('framework version', () => {
  it('keeps Nuxt on the 4.x line, in the manifest and in the install', () => {
    expect(read('package.json').dependencies.nuxt).toMatch(/^\^4\.\d+\.\d+$/)
    expect(read('node_modules/nuxt/package.json').version).toMatch(/^4\./)
  })
})
