import { request, type FullConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { readdirSync, statSync, writeFileSync } from 'node:fs'
import type { AmenityCategory, Listing, ListingPage, ListingResponse, LocationNode, MapResponse, PropertyType } from '../../shared/types/api'
import { countQuery, neighbourhoods, toApiQuery } from '../../shared/utils/search-query'
import { findEmptyCase } from './empty-case'
import { countedSearches, emptySearch, emptySearchWithAmenities, type Reference } from './searches'
import { ACCOUNT_FILE, AGENT_FILE, SNAPSHOT_FILE, type ApiSnapshot } from './snapshot'

/**
 * Asks Laravel, once per run, for everything the specs assert: the reference
 * data, the first feed pages, the totals of the searches they count, and the
 * listings their special cases need (spec §6). The specs then compare the
 * pages with what the API says, and a change to the demo seed no longer
 * breaks tests that are not wrong.
 *
 * The preconditions below state what the specs rely on in the seed. One that
 * fails names the seed property that changed, before any spec runs.
 */
const LARAVEL = process.env.NUXT_API_BASE ?? 'http://localhost:8000'

/** What the production build is made from. */
const BUILD_INPUTS = ['app', 'server', 'shared', 'public', 'nuxt.config.ts', 'package-lock.json']

function newestChange(path: URL): number {
  const stats = statSync(path, { throwIfNoEntry: false })
  if (stats === undefined) {
    return 0
  }
  if (!stats.isDirectory()) {
    return stats.mtimeMs
  }
  return Math.max(stats.mtimeMs, ...readdirSync(path).map(name => newestChange(new URL(`${path.href}/${encodeURIComponent(name)}`))))
}

/**
 * The suite runs the production build (`.output`), not the source, so a build
 * older than the source would test old code without saying so (#51).
 */
function assertFreshBuild(): void {
  const root = new URL('../../', import.meta.url)
  const built = statSync(new URL('.output/server/index.mjs', root), { throwIfNoEntry: false })
  if (built === undefined) {
    throw new Error('No production build: run `npm run build` first.')
  }
  const stale = BUILD_INPUTS.filter(input => newestChange(new URL(input, root)) > built.mtimeMs)
  if (stale.length > 0) {
    throw new Error(`The build is older than ${stale.join(', ')}: run \`npm run build\` first, or the suite tests old code.`)
  }
}

async function get<T>(path: string): Promise<T> {
  const response = await fetch(`${LARAVEL}/api/v1${path}`, { headers: { Accept: 'application/json' } })
  if (!response.ok) {
    throw new Error(`Snapshot: GET ${path} answered ${response.status}. Is Laravel up at ${LARAVEL}, seeded with demo:seed?`)
  }
  return await response.json() as T
}

function ensure(condition: boolean, what: string): void {
  if (!condition) {
    throw new Error(`Snapshot precondition failed: ${what}. The specs rely on it; check the demo seed.`)
  }
}

async function signUpOnce(origin: string, file: URL, role: object): Promise<void> {
  const password = randomUUID()
  const browser = await request.newContext({ baseURL: origin, extraHTTPHeaders: { origin } })
  const response = await browser.post('/api/auth/register', {
    data: { ...role, first_name: 'Aïcha', last_name: 'Mbarga', email: `client-e2e-${randomUUID()}@example.test`, country_iso_code: 'CM', password, password_confirmation: password },
  })
  if (!response.ok()) {
    throw new Error(`Signing up the browser tests’ account answered ${response.status()}: ${await response.text()}`)
  }
  await browser.storageState({ path: fileURLToPath(file) })
  await browser.dispose()
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  assertFreshBuild()
  const [tree, propertyTypes, amenities] = await Promise.all([
    get<{ data: LocationNode[] }>('/locations/tree').then(body => body.data),
    get<{ data: PropertyType[] }>('/property-types').then(body => body.data),
    get<{ data: AmenityCategory[] }>('/amenities').then(body => body.data),
  ])
  const origin = config.projects[0]!.use.baseURL!
  await signUpOnce(origin, ACCOUNT_FILE, { role: 'renter' })
  await signUpOnce(origin, AGENT_FILE, { role: 'agent', agency_name: 'Agence Test', zone_coverage: [neighbourhoods(tree)[0]!.id] })
  const byName = (name: string, id: string | undefined): string => {
    if (id === undefined) {
      throw new Error(`Snapshot: no ${name} in the reference data`)
    }
    return id
  }
  const emptyCase = await findEmptyCase(get, neighbourhoods(tree))
  const ref: Reference = {
    emptyCase,
    locationId: name => byName(name, neighbourhoods(tree).find(node => node.name === name)?.id),
    typeId: name => byName(name, propertyTypes.find(type => type.name === name)?.id),
    amenityIds: amenities.flatMap(category => category.amenities.map(amenity => amenity.id)),
  }

  const [rentP1, rentP2, saleP1, rentPins] = await Promise.all([
    get<ListingPage>('/listings?per_page=24&type=rent'),
    get<ListingPage>('/listings?page=2&per_page=24&type=rent'),
    get<ListingPage>('/listings?per_page=24&type=sale').then(page => page.data),
    get<MapResponse>('/listings/map?type=rent').then(body => body.data),
  ])

  const totals: Record<string, number> = {}
  for (const search of countedSearches(ref)) {
    const key = toApiQuery(countQuery(search))
    totals[key] = (await get<ListingPage>(`/listings?${key}`)).meta.total
  }
  const total = (search: Parameters<typeof countQuery>[0]): number => totals[toApiQuery(countQuery(search))]!
  const empty = emptySearch(ref)

  ensure(rentP1.data.length === 24 && rentP2.data.length > 0, 'at least two pages of rentals')
  ensure(total(empty) === 0, 'the empty search has no result')
  ensure(total(emptySearchWithAmenities(ref)) === 0, 'that search with four amenities is empty too')
  ensure(total({ ...empty, max_price: emptyCase.looserPrice }) > 0, 'that search at a higher price has results')
  for (const name of emptyCase.withHomes) {
    ensure(total({ ...empty, location_id: ref.locationId(name) }) > 0, `that search in ${name} has results`)
  }
  ensure(total({ ...empty, location_id: ref.locationId(emptyCase.withoutHomes) }) === 0, `that search in ${emptyCase.withoutHomes} has none`)

  const detail = async (id: string): Promise<Listing> => (await get<ListingResponse>(`/listings/${id}`)).data
  const details: Record<string, Listing> = {}
  for (const listing of [rentP1.data[0]!, saleP1[0]!]) {
    details[listing.id] = await detail(listing.id)
  }
  ensure(Number(details[rentP1.data[0]!.id]!.visit_fee ?? 0) > 0, 'the first rental has a visit fee')
  ensure(details[rentP1.data[0]!.id]!.property.media.filter(media => media.type === 'image').length > 3, 'the first rental has more than three photos')

  let threePhotoSaleId: string | undefined
  for (const listing of saleP1) {
    const full = details[listing.id] ?? await detail(listing.id)
    if (full.property.media.filter(media => media.type === 'image').length === 3) {
      details[listing.id] = full
      threePhotoSaleId = listing.id
      break
    }
  }
  ensure(threePhotoSaleId !== undefined, 'a sale on the first page has exactly three photos')

  const unscoredId = [...rentP1.data, ...rentP2.data, ...saleP1].find(listing => listing.user.trust === null)?.id
  ensure(unscoredId !== undefined, 'a listing on the first feed pages has an agent with no trust score')

  const snapshot: ApiSnapshot = {
    tree, propertyTypes, amenities,
    feeds: { rentP1: rentP1.data, rentP2: rentP2.data, saleP1 },
    rentPins, details, totals, emptyCase,
    rentLastPage: rentP1.meta.last_page,
    threePhotoSaleId: threePhotoSaleId!,
    unscoredId: unscoredId!,
  }
  writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshot))
}
