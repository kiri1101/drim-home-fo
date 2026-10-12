/**
 * Captures the public API into fixtures/ — the Phase B source of truth.
 *
 *   node scripts/capture-fixtures.mjs           write fixtures/
 *   node scripts/capture-fixtures.mjs --check   capture to a temp dir; fail on any difference
 *
 * Prerequisite: the local backend freshly reset —
 *   php artisan migrate:fresh --seed && php artisan demo:seed
 *
 * Keys come from shared/utils/search-query.ts, the module the server routes
 * use to look fixtures up, so a capture and a lookup cannot disagree. JSON is
 * written with recursively sorted keys so a regenerated fixture diffs only
 * where the payload really changed.
 */
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  countQuery, FEED_PER_PAGE, fixtureKeys, HOME_PER_PAGE, nearestSiblings, neighbourhoods, relaxationsOf, topNeighbourhoods,
} from '../shared/utils/search-query.ts'

// http, not https: Node rejects Laragon's self-signed certificate. Media URLs
// still carry APP_URL (https://drim-home.test), which is what MEDIA_ORIGIN pins.
const API = (process.env.FIXTURE_API_BASE ?? 'http://drim-home.test/api/v1').replace(/\/$/, '')
const MEDIA_ORIGIN = 'https://drim-home.test/storage/m/'
const EXPECTED_TOTAL = 5000
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures')
const CHECK = process.argv.includes('--check')

async function get(path) {
  const response = await fetch(`${API}/${path}`, { headers: { Accept: 'application/json' } })
  if (!response.ok) {
    throw new Error(`GET ${path} → ${response.status}: ${(await response.text()).slice(0, 300)}`)
  }
  return response.json()
}

function sortKeys(value) {
  if (Array.isArray(value)) {
    return value.map(sortKeys)
  }
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])]))
  }
  return value
}

const slug = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

async function filesUnder(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const nested = await Promise.all(entries.map(entry => entry.isDirectory()
    ? filesUnder(join(dir, entry.name), base)
    : [join(dir, entry.name).slice(base.length + 1).replaceAll('\\', '/')]))
  return nested.flat().sort()
}

async function capture(out) {
  const manifest = {}
  const save = async (key, file, body) => {
    manifest[key] = file
    await mkdir(dirname(join(out, file)), { recursive: true })
    await writeFile(join(out, file), `${JSON.stringify(sortKeys(body), null, 2)}\n`)
  }
  const saveGet = async (key, file) => {
    const body = await get(key)
    await save(key, file, body)
    return body
  }

  const tree = await saveGet(fixtureKeys.tree, 'locations-tree.json')
  const types = await saveGet(fixtureKeys.propertyTypes, 'property-types.json')
  await saveGet(fixtureKeys.amenities, 'amenities.json')

  // Refuse a database that is not the reset demo catalogue: fixtures from any
  // other state would diff on every line.
  const rent = await get(fixtureKeys.listings({ type: 'rent', per_page: 1 }))
  const sale = await get(fixtureKeys.listings({ type: 'sale', per_page: 1 }))
  if (rent.meta.total + sale.meta.total !== EXPECTED_TOTAL) {
    throw new Error(`Expected ${EXPECTED_TOTAL} listings, found ${rent.meta.total + sale.meta.total}. Reset the backend: php artisan migrate:fresh --seed && php artisan demo:seed`)
  }
  const mediaUrl = JSON.stringify(rent).match(/https?:\/\/[^"]+\/storage\/m\//)?.[0]
  if (mediaUrl !== MEDIA_ORIGIN) {
    throw new Error(`Media URLs start with ${mediaUrl}, expected ${MEDIA_ORIGIN}. Set APP_URL=https://drim-home.test in the backend .env.`)
  }

  const locationId = (name) => {
    const hood = neighbourhoods(tree.data).find(node => node.name === name)
    if (!hood) {
      throw new Error(`No neighbourhood named ${name}`)
    }
    return hood.id
  }
  const typeId = (name) => {
    const type = types.data.find(item => item.name === name)
    if (!type) {
      throw new Error(`No property type named ${name}`)
    }
    return type.id
  }

  const scenarios = [
    { slug: 'home-latest', query: { type: 'rent', per_page: HOME_PER_PAGE }, pages: 1, home: true },
    { slug: 'rent', query: { type: 'rent' }, pages: 2 },
    { slug: 'sale', query: { type: 'sale' }, pages: 2 },
    { slug: 'sale-prix-croissant', query: { type: 'sale', sort_by: 'price', sort_direction: 'asc' }, pages: 1 },
    {
      slug: 'rent-makepe-appartement-1ch',
      query: { type: 'rent', location_id: locationId('Makepe'), property_type_id: typeId('Apartment'), min_bedrooms: 1, max_bedrooms: 1 },
      pages: 1,
    },
    {
      // Measured empty on the reset catalogue: raising the budget to 90 000
      // finds 9; Bonanjo has 6 and Akwa 7 under the same filters.
      slug: 'rent-bonapriso-vide',
      query: { type: 'rent', location_id: locationId('Bonapriso'), min_bedrooms: 2, max_bedrooms: 2, is_furnished: true, max_price: 60000 },
      pages: 1,
      empty: true,
    },
    ...topNeighbourhoods(tree.data, 6).map(hood => ({ slug: `rent-${slug(hood.name)}`, query: { type: 'rent', location_id: hood.id }, pages: 1 })),
  ]

  const listingIds = new Set()
  const maps = new Set()

  for (const scenario of scenarios) {
    for (let page = 1; page <= scenario.pages; page++) {
      const query = { ...scenario.query, per_page: scenario.query.per_page ?? FEED_PER_PAGE, page }
      const key = fixtureKeys.listings(query)
      if (manifest[key] !== undefined) {
        continue
      }
      const body = await saveGet(key, `listings/index/${scenario.slug}.p${page}.json`)
      if (scenario.empty === true && body.meta.total !== 0) {
        throw new Error(`${scenario.slug} should be empty but matched ${body.meta.total}`)
      }
      if (scenario.empty !== true && body.meta.total === 0) {
        throw new Error(`${scenario.slug} is unexpectedly empty`)
      }
      body.data.forEach(listing => listingIds.add(listing.id))
    }
    if (scenario.home === true) {
      continue
    }

    // The filter sheet's live count for this search.
    // Scenarios differing only in sort share one count; keep the first file.
    const countKey = fixtureKeys.listings(countQuery(scenario.query))
    if (manifest[countKey] === undefined) {
      await saveGet(countKey, `listings/count/${scenario.slug}.json`)
    }

    if (scenario.empty === true) {
      // Each alternative the empty state offers: its count, and — when it has
      // results — the page its link opens, so clicking it works in Phase B.
      const alternatives = [
        ...relaxationsOf(scenario.query).map(relaxation => ({
          suffix: relaxation.kind === 'amenity' ? `amenity-${relaxation.amenityId}` : relaxation.kind,
          query: relaxation.query,
        })),
        ...nearestSiblings(tree.data, scenario.query.location_id, 3).map(hood => ({
          suffix: `voisin-${slug(hood.name)}`,
          query: countQuery({ ...scenario.query, location_id: hood.id }),
        })),
      ]
      for (const alternative of alternatives) {
        const counted = await saveGet(fixtureKeys.listings(alternative.query), `listings/count/${scenario.slug}--${alternative.suffix}.json`)
        if (counted.meta.total > 0) {
          const page = await saveGet(fixtureKeys.listings({ ...alternative.query, per_page: FEED_PER_PAGE }), `listings/index/${scenario.slug}--${alternative.suffix}.p1.json`)
          page.data.forEach(listing => listingIds.add(listing.id))

          const alternativeMapKey = fixtureKeys.map(alternative.query)
          if (!maps.has(alternativeMapKey)) {
            maps.add(alternativeMapKey)
            await saveGet(alternativeMapKey, `listings/map/${scenario.slug}--${alternative.suffix}.json`)
          }
        }
      }
    }

    const mapKey = fixtureKeys.map(scenario.query)
    if (!maps.has(mapKey)) {
      maps.add(mapKey)
      await saveGet(mapKey, `listings/map/${scenario.slug}.json`)
    }
  }

  for (const id of [...listingIds].sort()) {
    await saveGet(fixtureKeys.listing(id), `listings/show/${id}.json`)
  }

  await writeFile(join(out, 'manifest.json'), `${JSON.stringify(sortKeys(manifest), null, 2)}\n`)
  return Object.keys(manifest).length
}

async function main() {
  if (!CHECK) {
    await rm(ROOT, { recursive: true, force: true })
    const count = await capture(ROOT)
    console.log(`Captured ${count} fixtures into fixtures/.`)
    return
  }
  const temp = await mkdtemp(join(tmpdir(), 'drymhome-fixtures-'))
  try {
    await capture(temp)
    const [fresh, committed] = await Promise.all([filesUnder(temp), filesUnder(ROOT)])
    const differences = [
      ...fresh.filter(file => !committed.includes(file)).map(file => `added    ${file}`),
      ...committed.filter(file => !fresh.includes(file)).map(file => `removed  ${file}`),
    ]
    for (const file of fresh.filter(file => committed.includes(file))) {
      const [a, b] = await Promise.all([readFile(join(temp, file), 'utf8'), readFile(join(ROOT, file), 'utf8')])
      if (a !== b) {
        differences.push(`changed  ${file}`)
      }
    }
    if (differences.length > 0) {
      console.error(`Fixtures differ from a fresh capture (${differences.length}):\n${differences.slice(0, 40).join('\n')}`)
      process.exitCode = 1
      return
    }
    console.log(`Fixtures match a fresh capture (${fresh.length} files).`)
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

await main()
