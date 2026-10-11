import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = readFileSync(new URL('../../app/components/MapPanel.vue', import.meta.url), 'utf8')

describe('MapPanel stylesheet guards', () => {
  it('never repositions a hovered pin: MapLibre owns the marker placement', () => {
    const rule = source.match(/\.pin--hot\s*\{([^}]*)\}/)
    expect(rule).not.toBeNull()
    expect(rule?.[1]).not.toMatch(/position\s*:/)
  })

  it('writes the canvas rule with enough specificity to win regardless of stylesheet order', () => {
    expect(source).toMatch(/\.mappanel \.mappanel__canvas\s*\{/)
  })
})
