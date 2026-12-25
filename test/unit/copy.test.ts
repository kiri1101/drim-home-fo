import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ASCII_APOSTROPHE, BANNED } from '../copy-rules'

/** The same tripwires as design/mockups/verify-copy.mjs, applied to the app's source. */
const ROOT = fileURLToPath(new URL('../../', import.meta.url))

const vueFiles = (readdirSync(join(ROOT, 'app'), { recursive: true }) as string[]).filter(file => file.endsWith('.vue')).map(file => join('app', file))
const utilFiles = ['shared/utils', 'app/utils'].flatMap(folder => readdirSync(join(ROOT, folder)).filter(file => file.endsWith('.ts')).map(file => join(folder, file)))
const BACKSLASH = String.fromCharCode(92)
const sources = [...vueFiles, ...utilFiles]

/**
 * The contents of every string literal in a piece of code (single-quoted,
 * double-quoted and template), skipping comments, which may be English and
 * say "don't". Code is not copy, so only what sits between the quotes counts.
 */
function stringLiterals(code: string): string[] {
  const found: string[] = []
  let index = 0
  while (index < code.length) {
    const char = code[index]
    if (char === '/' && code[index + 1] === '/') {
      const end = code.indexOf('\n', index)
      index = end === -1 ? code.length : end
    } else if (char === '/' && code[index + 1] === '*') {
      const end = code.indexOf('*/', index + 2)
      index = end === -1 ? code.length : end + 2
    } else if (char === '\'' || char === '"' || char === '`') {
      let end = index + 1
      while (end < code.length && code[end] !== char) {
        end += code[end] === BACKSLASH ? 2 : 1
      }
      found.push(code.slice(index + 1, end))
      index = end + 1
    } else {
      index += 1
    }
  }
  return found
}

/** What a reader can see: template text, plus the string literals of the script block and of the util modules. */
function copyOf(file: string): string {
  const source = readFileSync(join(ROOT, file), 'utf8')
  if (!file.endsWith('.vue')) {
    return stringLiterals(source).join('\n')
  }
  const template = (source.match(/<template>([\s\S]*)<\/template>/)?.[1] ?? '').replace(/<!--[\s\S]*?-->/g, '')
  const script = source.match(/<script[^>]*>([\s\S]*?)<\/script>/)?.[1] ?? ''
  return [template, ...stringLiterals(script)].join('\n')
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
      // A single-quoted string writes its ASCII apostrophe as \', so unescape before looking.
      expect(copyOf(file).replaceAll(BACKSLASH + `'`, `'`).match(ASCII_APOSTROPHE) ?? [], file).toEqual([])
    }
  })
})
