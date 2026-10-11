import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const dir = new URL('../browser/', import.meta.url)
const specs = readdirSync(dir).filter(file => file.endsWith('.spec.ts'))

/** The import statements of a source file that bring in a runtime value from `@playwright/test`. */
function valueImportsFromPlaywright(source: string): string[] {
  const found: string[] = []
  for (const match of source.matchAll(/import\s+(type\s+)?([^'";]*?)\s+from\s+['"]@playwright\/test['"]/g)) {
    if (match[1]) {
      continue
    }
    const clause = match[2] ?? ''
    const named = /\{([^}]*)\}/.exec(clause)?.[1]
    const defaultPart = clause.replace(/\{[^}]*\}/, '').replace(/,/g, '').trim()
    const values = (named?.split(',').map(item => item.trim()).filter(item => item !== '' && !item.startsWith('type ')) ?? [])
    if (defaultPart !== '' || values.length > 0) {
      found.push(match[0])
    }
  }
  for (const match of source.matchAll(/^\s*import\s+['"]@playwright\/test['"]|require\(\s*['"]@playwright\/test['"]\s*\)/gm)) {
    found.push(match[0].trim())
  }
  return found
}

describe('the browser specs use the map-guarding fixture', () => {
  it('finds the specs', () => {
    expect(specs.length).toBeGreaterThan(0)
  })

  it('catches a value import and allows type imports', () => {
    expect(valueImportsFromPlaywright(`import { test } from '@playwright/test'`)).toHaveLength(1)
    expect(valueImportsFromPlaywright(`import { type Page, expect } from '@playwright/test'`)).toHaveLength(1)
    expect(valueImportsFromPlaywright(`import type { Page } from '@playwright/test'`)).toHaveLength(0)
    expect(valueImportsFromPlaywright(`import { type Page } from '@playwright/test'`)).toHaveLength(0)
  })

  it.each(specs)('%s imports no value from @playwright/test', (file) => {
    expect(valueImportsFromPlaywright(readFileSync(new URL(file, dir), 'utf8'))).toEqual([])
  })
})
