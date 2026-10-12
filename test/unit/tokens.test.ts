import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

/**
 * The mockup is the approved design and its contrast gate measures its own
 * `:root`. The app's tokens are a copy; this test is what keeps the copy honest,
 * so the contrast proof carries over to the app.
 */
const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

function declarations(block: string): Map<string, string> {
  const out = new Map<string, string>()
  for (const match of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    out.set(match[1], match[2].trim().replace(/\s+/g, ' '))
  }
  return out
}

const mockup = declarations(read('design/mockups/hifi-review.html').match(/:root\s*\{([\s\S]*?)\}/)![1])
const app = declarations(read('app/assets/css/main.css').match(/@theme static\s*\{([\s\S]*?)\n\}/)![1])

describe('design tokens', () => {
  it('copies every mockup token into the app verbatim', () => {
    for (const [name, value] of mockup) {
      if (name === '--frame-h') {
        continue // the review frame's height; not a product token
      }
      expect(app.get(name), name).toBe(value)
    }
  })

  it('defines no colour the approved design does not have', () => {
    const colours = [...app.keys()].filter(name => name.startsWith('--color-') && name !== '--color-*')
    expect(colours.sort()).toEqual([...mockup.keys()].filter(name => name.startsWith('--color-')).sort())
  })
})
