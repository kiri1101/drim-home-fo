import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * PrimeVue 5 and the @primeuix packages it brings moved to a commercial
 * licence, and npm's `latest` tag points there — one careless install would
 * ship it. These checks fail the build first, transitive packages included.
 */
const ROOT = fileURLToPath(new URL('../../', import.meta.url))
const read = (path: string) => JSON.parse(readFileSync(join(ROOT, path), 'utf8'))

interface Installed { name: string, version: string, license: string }

function primePackages(): Installed[] {
  const found: Installed[] = []
  const visit = (modules: string): void => {
    if (!existsSync(modules)) {
      return
    }
    for (const entry of readdirSync(modules)) {
      const dirs = entry === '@primevue' || entry === '@primeuix'
        ? readdirSync(join(modules, entry)).map(name => join(modules, entry, name))
        : entry === 'primevue' ? [join(modules, entry)] : []
      for (const dir of dirs) {
        const manifest = join(dir, 'package.json')
        if (existsSync(manifest)) {
          const { name, version, license } = JSON.parse(readFileSync(manifest, 'utf8')) as Installed
          found.push({ name, version, license })
        }
        visit(join(dir, 'node_modules'))
      }
    }
  }
  visit(join(ROOT, 'node_modules'))
  return found
}

describe('PrimeVue licence', () => {
  it('pins PrimeVue to the MIT 4.x line, exactly', () => {
    expect(read('package.json').dependencies.primevue).toBe('4.5.5')
    expect(read('node_modules/primevue/package.json').version).toMatch(/^4\./)
  })

  it('keeps every installed Prime package — transitive ones included — on MIT', () => {
    const packages = primePackages()
    expect(packages.length).toBeGreaterThan(1)
    expect(packages.filter(pkg => pkg.license !== 'MIT')).toEqual([])
  })
})
