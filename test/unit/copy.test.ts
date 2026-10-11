import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ASCII_APOSTROPHE, BANNED } from '../copy-rules'

/** The same tripwires as design/mockups/verify-copy.mjs, applied to the app's source. */
const ROOT = fileURLToPath(new URL('../../', import.meta.url))

const sources = [
  ...(readdirSync(join(ROOT, 'app'), { recursive: true }) as string[]).filter(file => file.endsWith('.vue')).map(file => join('app', file)),
  'shared/utils/labels.ts',
]

/** Template text and string literals only — comments may be English and say "don't". */
function copyOf(file: string): string {
  const source = readFileSync(join(ROOT, file), 'utf8')
  const code = file.endsWith('.vue') ? (source.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? '') : source
  return code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '')
}

describe('copy rules in source', () => {
  it('uses no money-custody language', () => {
    for (const file of sources) {
      for (const term of BANNED) {
        expect(copyOf(file).toLowerCase(), `${file}: ${term}`).not.toContain(term)
      }
    }
  })

  it('uses typographic apostrophes in French copy', () => {
    for (const file of sources) {
      expect(copyOf(file).match(ASCII_APOSTROPHE) ?? [], file).toEqual([])
    }
  })
})
