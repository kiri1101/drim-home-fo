import { expect, type Page, test } from '@playwright/test'
import { EMPTY_SEARCH, locationId, searchPath, stubMapStyle, typeId } from './support'

const heading = (page: Page) => page.getByRole('heading', { level: 2 }).first()

// Never depend on the real tile server: every test gets a blank local style.
// A test that needs another answer adds its own route, which takes precedence.
test.beforeEach(async ({ page }) => {
  await stubMapStyle(page)
})

test.describe('rendered on the server', () => {
  test.use({ javaScriptEnabled: false })

  test('states the exact count and lists the first page', async ({ page }) => {
    await page.goto('/recherche?type=rent')
    await expect(heading(page)).toHaveText(/^4\s285\slogements$/)
    await expect(page.locator('.tile')).toHaveCount(24)
  })
})

test('switching to buying shows sales, priced without /mois', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await page.getByText('Acheter', { exact: true }).click()
  await expect(heading(page)).toHaveText(/^715\sbiens à vendre$/)
  await expect(page.locator('main')).not.toContainText('mois')
})

test('switching market drops the price and furnished filters, keeps the place', async ({ page }) => {
  await page.goto(searchPath({ type: 'rent', location_id: locationId('Makepe'), max_price: 90000, is_furnished: true }))
  await page.getByText('Acheter', { exact: true }).click()
  await expect(page).toHaveURL(/type=sale/)
  await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Makepe')}`))
  await expect(page).not.toHaveURL(/max_price=|is_furnished=/)
})

test('the filter sheet applies a type and a bedroom count', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(searchPath({ type: 'rent', location_id: locationId('Makepe') }))
  await expect(heading(page)).toHaveText(/^196\slogements$/)
  await page.getByRole('button', { name: /^Filtres/ }).click()
  const sheet = page.getByRole('dialog', { name: 'Filtres' })
  await sheet.getByRole('button', { name: 'Apartment', exact: true }).click()
  await sheet.getByRole('button', { name: '1', exact: true }).click()
  await expect(sheet.getByRole('button', { name: 'Voir 8 logements' })).toBeVisible()
  await sheet.getByRole('button', { name: 'Voir 8 logements' }).click()
  await expect(page).toHaveURL(new RegExp(`property_type_id=${typeId('Apartment')}`))
  await expect(heading(page)).toHaveText(/^8\slogements$/)
})

test('a filter chip opens the sheet at its own group', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/recherche?type=rent')
  await page.getByRole('button', { name: 'Chambres', exact: true }).click()
  const sheet = page.getByRole('dialog', { name: 'Filtres' })
  await expect(sheet).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.activeElement?.closest('[data-group="bedrooms"]') !== null)).toBe(true)
})

test('Escape closes the sheet and returns focus to the button that opened it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/recherche?type=rent')
  const opener = page.getByRole('button', { name: /^Filtres/ })
  await opener.click()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Filtres' })).toBeHidden()
  await expect(opener).toBeFocused()
})

test('an empty search offers the alternatives that exist', async ({ page }) => {
  await page.goto(searchPath(EMPTY_SEARCH))
  await expect(page.getByRole('heading', { name: 'Aucun logement ne correspond' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Jusqu’à 90\s000 FCFA · 9 logements$/ })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Bonanjo · 6' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Akwa · 7' })).toBeVisible()
  await expect(page.getByRole('link', { name: /New Bell/ })).toHaveCount(0)
  await page.getByRole('link', { name: 'Bonanjo · 6' }).click()
  await expect(heading(page)).toHaveText(/^6\slogements$/)
})

test('a hand-edited URL falls back to a valid search', async ({ page }) => {
  await page.goto('/recherche?type=foo&min_bedrooms=-1&page=abc&amenity_ids=nope')
  await expect(heading(page)).toHaveText(/^4\s285\slogements$/)
})

test('an uncaptured combination says so instead of failing', async ({ page }) => {
  const response = await page.goto('/recherche?type=rent&min_bedrooms=7')
  expect(response?.status()).toBe(200)
  await expect(page.locator('.fixture-notice')).toContainText('n’a pas été capturée')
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
  await page.getByRole('button', { name: 'Carte' }).click()
  await expect(page.locator('.mappanel canvas')).toBeVisible()
  // Revealed from display:none, the map must have resized to its box, not stayed 0 × 0.
  expect((await page.locator('.mappanel canvas').boundingBox())?.width ?? 0).toBeGreaterThan(300)
  await expect(page.locator('.tile').first()).toBeHidden()
  await page.getByRole('button', { name: 'Liste' }).click()
  await expect(page.locator('.tile').first()).toBeVisible()
})

test('navigating on the client from a full search into an empty one still offers alternatives', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await expect(heading(page)).toHaveText(/^4\s285\slogements$/)
  await page.evaluate((path) => {
    const app = (window as unknown as { useNuxtApp: () => { $router: { push: (to: string) => Promise<unknown> } } }).useNuxtApp()
    return app.$router.push(path)
  }, searchPath(EMPTY_SEARCH))
  await expect(page.getByRole('link', { name: 'Bonanjo · 6' })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Jusqu’à 90\s000 FCFA · 9 logements$/ })).toBeVisible()
})
