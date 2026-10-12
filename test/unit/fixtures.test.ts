import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import type { ListingPage, LocationNode } from '../../shared/types/api'
import {
  countQuery, FEED_PER_PAGE, fixtureKeys, HOME_PER_PAGE, nearestSiblings, parseSearchQuery, relaxationsOf, topNeighbourhoods,
} from '../../shared/utils/search-query'

/**
 * The fixtures are the Phase B source of truth. These checks make sure every
 * request a page can make for a captured scenario resolves — a missing file
 * would otherwise surface as a "not captured" notice in front of the reviewer.
 */
const ROOT = fileURLToPath(new URL('../../fixtures/', import.meta.url))
const read = <T>(path: string): T => JSON.parse(readFileSync(join(ROOT, path), 'utf8')) as T
const manifest = read<Record<string, string>>('manifest.json')
const tree = read<{ data: LocationNode[] }>('locations-tree.json').data
const keyOf = (path: string): string => Object.entries(manifest).find(([, file]) => file === path)![0]

function queryOf(key: string) {
  const params = new URLSearchParams(key.slice(key.indexOf('?') + 1))
  const raw: Record<string, string | string[]> = {}
  for (const name of new Set(params.keys())) {
    const values = params.getAll(name)
    raw[name.replace('[]', '')] = name.endsWith('[]') ? values : values[0]
  }
  return parseSearchQuery(raw)
}

describe('captured fixtures', () => {
  it('maps every key to an existing file and leaves no file unreferenced', () => {
    const files = (readdirSync(ROOT, { recursive: true }) as string[])
      .map(file => file.replaceAll('\\', '/'))
      .filter(file => file.endsWith('.json') && file !== 'manifest.json')
    expect(Object.values(manifest).filter(file => !existsSync(join(ROOT, file)))).toEqual([])
    expect(files.filter(file => !Object.values(manifest).includes(file))).toEqual([])
  })

  it('captures the home feed and both markets', () => {
    expect(manifest[fixtureKeys.listings({ type: 'rent', per_page: HOME_PER_PAGE })]).toBe('listings/index/home-latest.p1.json')
    expect(read<ListingPage>('listings/index/rent.p1.json').meta.total).toBe(4285)
    expect(read<ListingPage>('listings/index/sale.p1.json').meta.total).toBe(715)
  })

  it('captures every neighbourhood chip the home page links to', () => {
    for (const hood of topNeighbourhoods(tree, 6)) {
      expect(manifest[fixtureKeys.listings({ type: 'rent', location_id: hood.id, per_page: FEED_PER_PAGE })], hood.name).toBeDefined()
    }
  })

  it('captures every request the empty state makes', () => {
    const empty = queryOf(keyOf('listings/index/rent-bonapriso-vide.p1.json'))
    expect(read<ListingPage>('listings/index/rent-bonapriso-vide.p1.json').meta.total).toBe(0)
    const alternatives = [
      ...relaxationsOf(empty).map(relaxation => relaxation.query),
      ...nearestSiblings(tree, empty.location_id!, 3).map(hood => countQuery({ ...empty, location_id: hood.id })),
    ]
    for (const alternative of alternatives) {
      const count = manifest[fixtureKeys.listings(alternative)]
      expect(count, fixtureKeys.listings(alternative)).toBeDefined()
      // An alternative the page links to must open a captured results page.
      if (read<ListingPage>(count).meta.total > 0) {
        expect(manifest[fixtureKeys.listings({ ...alternative, per_page: FEED_PER_PAGE })], `page behind ${count}`).toBeDefined()
        expect(manifest[fixtureKeys.map(alternative)], `map behind ${count}`).toBeDefined()
      }
    }
  })

  it.each([
    ['rent', 2], ['sale', 2], ['sale-prix-croissant', 1], ['rent-makepe-appartement-1ch', 1], ['rent-bonapriso-vide', 1],
    ['rent-akwa', 1], ['rent-bonanjo', 1], ['rent-bonapriso', 1], ['rent-deido', 1], ['rent-kotto', 1], ['rent-makepe', 1],
  ])('resolves every request the %s search page makes', (name, pages) => {
    const query = queryOf(keyOf(`listings/index/${name}.p1.json`))
    for (let page = 1; page <= pages; page++) {
      expect(manifest[fixtureKeys.listings({ ...query, per_page: FEED_PER_PAGE, page })], `page ${page}`).toBeDefined()
    }
    expect(manifest[fixtureKeys.listings(countQuery(query))], 'count').toBeDefined()
    expect(manifest[fixtureKeys.map(query)], 'map').toBeDefined()
  })

  it('captures a detail page for every listing a captured feed page shows', () => {
    const feedPages = Object.values(manifest).filter(file => file.startsWith('listings/index/'))
    for (const file of feedPages) {
      for (const listing of read<ListingPage>(file).data) {
        expect(manifest[fixtureKeys.listing(listing.id)], `${file} → ${listing.id}`).toBeDefined()
      }
    }
  })

  it('carries the agent’s trust key on every feed listing', () => {
    for (const listing of read<ListingPage>('listings/index/rent.p1.json').data) {
      expect(listing.user).toHaveProperty('trust')
    }
  })

  it('records media only under the pinned origin', () => {
    const urls = readFileSync(join(ROOT, 'listings/index/rent.p1.json'), 'utf8').match(/https?:\/\/[^"]+\/storage\/m\/[^"]+/g) ?? []
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every(url => url.startsWith('https://drim-home.test/storage/m/'))).toBe(true)
  })
})
