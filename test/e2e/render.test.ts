import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { $fetch, setup } from '@nuxt/test-utils/e2e'

describe('server rendering', async () => {
  await setup({ rootDir: fileURLToPath(new URL('../..', import.meta.url)), server: true })

  it('renders the document in French', async () => {
    const html = await $fetch<string>('/')
    // Nuxt may emit a double space before the attribute, so match on whitespace.
    expect(html).toMatch(/<html\s+lang="fr"/)
  })
})
