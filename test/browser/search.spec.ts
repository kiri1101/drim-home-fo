import type { Page } from '@playwright/test'
import { amenityId, choose, digits, EMPTY_SEARCH, EMPTY_SEARCH_WITH_AMENITIES, expect, firstRentListingOnPage2, hydrated, locationId, pinOnlyId, pushRoute, rentCount, saleCount, searchPath, snapshot, test, totalOf, typeId, watchMapLibreDownloads } from './support'

const heading = (page: Page) => page.getByRole('heading', { level: 2 }).first()
const isSaleList = (url: URL) => url.pathname === '/api/listings' && url.searchParams.get('type') === 'sale'
const rent = () => rentCount(totalOf({ type: 'rent' }))
const sale = () => saleCount(totalOf({ type: 'sale' }))
const makepe = () => rentCount(totalOf({ type: 'rent', location_id: locationId('Makepe') }))
const emptyIn = (name: string) => totalOf({ ...EMPTY_SEARCH, location_id: locationId(name) })
const looserCount = () => totalOf({ ...EMPTY_SEARCH, max_price: 90000 })
const plural = (n: number) => (n >= 2 ? 'logements' : 'logement')

test.describe('rendered on the server', () => {
  test.use({ javaScriptEnabled: false })

  test('states the exact count and lists the first page', async ({ page }) => {
    await page.goto('/recherche?type=rent')
    await expect(heading(page)).toHaveText(rent())
    await expect(page.locator('.tile')).toHaveCount(24)
  })

  test('pins never ride in the server HTML', async ({ page }) => {
    await page.goto('/recherche?type=rent')
    expect(await page.content()).not.toContain(pinOnlyId)
  })
})

test('switching to buying shows sales, priced without /mois', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await page.getByText('Acheter', { exact: true }).click()
  await expect(heading(page)).toHaveText(sale())
  await expect(page.locator('main')).not.toContainText('mois')
})

test('switching market keeps the place, type, bedrooms and amenities, and drops the rest', async ({ page }) => {
  await page.goto(searchPath({
    type: 'rent', location_id: locationId('Makepe'), property_type_id: typeId('Apartment'), min_bedrooms: 1, max_bedrooms: 3, amenity_ids: [amenityId], max_price: 90000, is_furnished: true, sort_by: 'price', sort_direction: 'asc', page: 2,
  }))
  await hydrated(page)
  await page.getByText('Acheter', { exact: true }).click()
  await expect(page).toHaveURL(/type=sale/)
  for (const kept of [`location_id=${locationId('Makepe')}`, `property_type_id=${typeId('Apartment')}`, 'min_bedrooms=1', 'max_bedrooms=3', `amenity_ids=${amenityId}`]) {
    await expect(page).toHaveURL(new RegExp(kept))
  }
  await expect(page).not.toHaveURL(/max_price=|is_furnished=|sort_by=|sort_direction=|[?&]page=/)
})

test('choosing a neighbourhood in the location select searches it', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await choose(page, 'Quartier', 'Makepe')
  await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Makepe')}`))
  await expect(heading(page)).toHaveText(makepe())
})

// Nothing in the top nav stretches the field, so here it shows the height it has on its own.
test('in the top nav, the location field is as tall as the button beside the wordmark', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  const field = await page.locator('.topnav .input').boundingBox()
  const button = await page.getByRole('link', { name: 'Se connecter' }).boundingBox()
  expect(field!.height, 'height of the location field, in px').toBeGreaterThanOrEqual(button!.height)
})

test('a market switch keeps the old results until the new ones arrive', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  let release = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route(isSaleList, async (route) => {
    await gate
    await route.continue()
  })
  await page.getByText('Acheter', { exact: true }).click()
  await expect(page.locator('.feed__list')).toHaveAttribute('aria-busy', 'true')
  await expect(heading(page)).toHaveText(rent())
  release()
  await expect(heading(page)).toHaveText(sale())
  await expect(page.locator('.feed__list')).toHaveAttribute('aria-busy', 'false')
})

test('leaving an empty search sends no stray count requests', async ({ page }) => {
  await page.goto(searchPath(EMPTY_SEARCH))
  await expect(page.getByRole('link', { name: new RegExp(`^Bonanjo · ${digits(emptyIn('Bonanjo'))}$`) })).toBeVisible()
  await hydrated(page)
  const counts: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/listings' && url.searchParams.get('per_page') === '1') {
      counts.push(request.url())
    }
  })
  await page.getByRole('link', { name: new RegExp(`^Bonanjo · ${digits(emptyIn('Bonanjo'))}$`) }).click()
  await expect(heading(page)).toHaveText(rentCount(emptyIn('Bonanjo')))
  expect(counts).toEqual([])
})

test('a failed search says so and can be retried', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await page.route(isSaleList, route => route.fulfill({ status: 500, json: {} }))
  await page.getByText('Acheter', { exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Les annonces n’ont pas pu être chargées.')
  await expect(page.getByRole('heading', { level: 2, name: /^0\s/ })).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Aucun bien ne correspond' })).toHaveCount(0)
  await page.unroute(isSaleList)
  await page.getByRole('button', { name: 'Réessayer' }).click()
  await expect(heading(page)).toHaveText(sale())
})

test('the pager opens page 2 at its top', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await expect(page.getByText(`Page 1 sur ${snapshot.rentLastPage}`)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Page précédente' })).toHaveCount(0)
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.getByRole('link', { name: 'Page suivante' }).click()
  await expect(page).toHaveURL(/page=2/)
  await expect(page.getByText(`Page 2 sur ${snapshot.rentLastPage}`)).toBeVisible()
  await expect(page.locator('.tile').first()).toHaveAttribute('href', `/annonce/${firstRentListingOnPage2?.id}`)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await expect(page.getByRole('link', { name: 'Page précédente' })).toBeVisible()
})

test('the filter sheet applies a type and a bedroom count', async ({ page }) => {
  const narrowed = totalOf({ type: 'rent', location_id: locationId('Makepe'), property_type_id: typeId('Apartment'), min_bedrooms: 1, max_bedrooms: 1 })
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(searchPath({ type: 'rent', location_id: locationId('Makepe') }))
  await expect(heading(page)).toHaveText(makepe())
  await hydrated(page)
  await page.getByRole('button', { name: /^Filtres/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Filtres' })
  await sheet.getByRole('button', { name: 'Apartment', exact: true }).click()
  await sheet.getByRole('button', { name: '1', exact: true }).click()
  await expect(sheet.getByRole('button', { name: new RegExp(`^Voir ${digits(narrowed)}\\s${plural(narrowed)}$`) })).toBeVisible()
  await sheet.getByRole('button', { name: new RegExp(`^Voir ${digits(narrowed)}\\s${plural(narrowed)}$`) }).click()
  await expect(page).toHaveURL(new RegExp(`property_type_id=${typeId('Apartment')}`))
  await expect(heading(page)).toHaveText(rentCount(narrowed))
})

test('a filter chip opens the sheet at its own group', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await page.getByRole('button', { name: 'Chambres', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Filtres' })
  await expect(sheet).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[data-group="bedrooms"]') !== null)).toBe(true)
})

test('Escape closes the sheet and returns focus to the button that opened it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  const opener = page.getByRole('button', { name: /^Filtres/ })
  await opener.click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Filtres' })).toBeHidden()
  await expect(opener).toBeFocused()
})

test('an empty search offers the alternatives that exist', async ({ page }) => {
  await page.goto(searchPath(EMPTY_SEARCH))
  await expect(page.getByRole('heading', { name: 'Aucun logement ne correspond' })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(`^Jusqu’à 90\\s000 FCFA · ${digits(looserCount())}\\s${plural(looserCount())}$`) })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(`^Bonanjo · ${digits(emptyIn('Bonanjo'))}$`) })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(`^Akwa · ${digits(emptyIn('Akwa'))}$`) })).toBeVisible()
  await expect(page.getByRole('link', { name: /New Bell/ })).toHaveCount(0)
  await page.getByRole('link', { name: new RegExp(`^Bonanjo · ${digits(emptyIn('Bonanjo'))}$`) }).click()
  await expect(heading(page)).toHaveText(rentCount(emptyIn('Bonanjo')))
})

test('a hand-edited URL falls back to a valid search', async ({ page }) => {
  await page.goto('/recherche?type=foo&min_bedrooms=-1&page=abc&amenity_ids=nope')
  await expect(heading(page)).toHaveText(rent())
})

test('the map shows pins and follows the hovered tile', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/recherche?type=rent')
  await expect(page.locator('.mappanel canvas')).toBeVisible()
  await expect(page.locator('.pin').first()).toBeVisible()
  const tile = page.locator('.tile-wrap').first()
  await tile.hover()
  await expect(page.locator('.pin--hot')).toHaveCount(1)
})

test('a failed pins request still shows the map’s message', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.route('**/api/listings/map**', route => route.fulfill({ status: 500, json: {} }))
  await page.goto('/recherche?type=rent')
  await expect(page.locator('.mappanel__error')).toHaveText('Les annonces n’ont pas pu être placées sur la carte.')
})

test('the map’s worker file is served as JavaScript', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const worker = page.waitForResponse(response => /maplibre-gl-worker.*\.mjs/.test(response.url()))
  await page.goto('/recherche?type=rent')
  const response = await worker
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toMatch(/javascript/)
})

test('the map’s worker starts and runs', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const worker = page.waitForEvent('worker', candidate => candidate.url().includes('maplibre-gl-worker'))
  await page.goto('/recherche?type=rent')
  // The shipped worker ends with `self.worker = new RS(self)`: that global exists
  // only once the module was fetched, linked and run.
  await expect.poll(async () => (await worker).evaluate(() => 'worker' in self)).toBe(true)
})

test('when the map cannot load, the list still works', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.route('**/styles/positron', route => route.abort())
  await page.goto('/recherche?type=rent')
  await expect(page.locator('.mappanel__error')).toHaveText('La carte n’a pas pu se charger. La liste reste à jour.')
  await expect(page.locator('.tile')).toHaveCount(24)
})

test('below xl the Carte button swaps the list for the map', async ({ page }) => {
  await page.setViewportSize({ width: 768, height: 900 })
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await page.getByRole('button', { name: 'Carte' }).click()
  await expect(page.locator('.mappanel canvas')).toBeVisible()
  // Revealed from display:none, the map must have resized to its box, not stayed 0 × 0.
  expect((await page.locator('.mappanel canvas').boundingBox())?.width ?? 0).toBeGreaterThan(300)
  await expect(page.locator('.tile').first()).toBeHidden()
  await expect(heading(page)).toHaveText(rent())
  await expect(page.locator('.mappanel canvas')).toBeInViewport()
  await page.getByRole('button', { name: 'Liste' }).click()
  await expect(page.locator('.tile').first()).toBeVisible()
})

test('navigating on the client from a full search into an empty one still offers alternatives', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await expect(heading(page)).toHaveText(rent())
  await hydrated(page)
  await pushRoute(page, searchPath(EMPTY_SEARCH))
  await expect(page.getByRole('link', { name: new RegExp(`^Bonanjo · ${digits(emptyIn('Bonanjo'))}$`) })).toBeVisible()
  await expect(page.getByRole('link', { name: new RegExp(`^Jusqu’à 90\\s000 FCFA · ${digits(looserCount())}\\s${plural(looserCount())}$`) })).toBeVisible()
})

test('in map view an empty search still says why', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(searchPath(EMPTY_SEARCH))
  await hydrated(page)
  await page.getByRole('button', { name: 'Carte' }).click()
  await expect(page.getByRole('heading', { name: 'Aucun logement ne correspond' })).toBeVisible()
})

test('pins come from the map endpoint, for the current filters', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const isMapRequest = (type: string) => (request: { url: () => string }) => {
    const url = new URL(request.url())
    return url.pathname === '/api/listings/map' && url.searchParams.get('type') === type
  }
  const rentRequest = page.waitForRequest(isMapRequest('rent'))
  await page.goto('/recherche?type=rent')
  await rentRequest
  await expect(page.locator('.pin').first()).toBeVisible()
  await expect(page.locator('.pin').first()).toHaveAttribute('aria-label', /\/mois/)
  const saleRequest = page.waitForRequest(isMapRequest('sale'))
  await page.getByText('Acheter', { exact: true }).click()
  await saleRequest
  await expect.poll(async () => {
    const labels = await page.locator('.pin').evaluateAll(pins => pins.map(pin => pin.getAttribute('aria-label') ?? ''))
    return labels.length > 0 && labels.every(label => !label.includes('/mois'))
  }).toBe(true)
})

test('a phone that never opens the map does not download it, then does once asked', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const requests: string[] = []
  const marked = watchMapLibreDownloads(page)
  page.on('request', request => requests.push(new URL(request.url()).pathname))
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await page.waitForLoadState('networkidle')
  expect(requests).not.toContain('/api/listings/map')
  expect(marked).toEqual([])

  await page.getByRole('button', { name: 'Carte' }).click()
  await expect.poll(() => requests.includes('/api/listings/map')).toBe(true)
  await expect(page.locator('.pin').first()).toBeVisible()
  expect(marked.length).toBeGreaterThan(0)
})

test('a combination the fixtures never held now answers, with the empty state when it is empty', async ({ page }) => {
  const response = await page.goto('/recherche?type=rent&min_bedrooms=7')
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { name: 'Aucun logement ne correspond' })).toBeVisible()
})

test('the empty state\'s looser searches keep the chosen sort', async ({ page }) => {
  await page.goto(searchPath({ ...EMPTY_SEARCH, sort_by: 'price', sort_direction: 'asc' }))
  const looser = page.getByRole('link', { name: /^Jusqu’à 90\s000 FCFA/ })
  await expect(looser).toHaveAttribute('href', /sort_by=price/)
  await expect(looser).toHaveAttribute('href', /sort_direction=asc/)
  await expect(looser).not.toHaveAttribute('href', /per_page=/)
})

test('an empty search counts at most eight alternatives, whatever the URL holds', async ({ page }) => {
  const counts: string[] = []
  page.on('request', (request) => {
    const url = new URL(request.url())
    if (url.pathname === '/api/listings' && url.searchParams.get('per_page') === '1') {
      counts.push(request.url())
    }
  })
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await pushRoute(page, searchPath(EMPTY_SEARCH_WITH_AMENITIES))
  await expect(page.getByRole('heading', { name: 'Aucun logement ne correspond' })).toBeVisible()
  expect(counts.length).toBeGreaterThan(0)
  expect(counts.length).toBeLessThanOrEqual(8)
})
