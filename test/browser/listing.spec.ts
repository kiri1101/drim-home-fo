import { expect, test } from '@playwright/test'
import { detailOf, feedOf, firstRentListing, firstSaleListing, hydrated, imageCountOf, stubMapStyle, uncapturedPinId } from './support'

const NOT_FOUND = 'Cette page est introuvable'
const NOT_CAPTURED = 'Cette annonce n’est pas dans la démonstration'

/** Pushes a route through the app's own router, as a link click would. */
const pushRoute = (page: import('@playwright/test').Page, path: string) => page.evaluate((to) => {
  const app = (window as unknown as { useNuxtApp: () => { $router: { push: (to: string) => Promise<unknown> } } }).useNuxtApp()
  return app.$router.push(to)
}, path)

test.beforeEach(async ({ page }) => {
  await stubMapStyle(page)
})

test.describe('rendered on the server', () => {
  test.use({ javaScriptEnabled: false })

  test('shows the listing, its price and its agent with no JavaScript', async ({ page }) => {
    const listing = detailOf(firstRentListing.id)
    await page.goto(`/annonce/${listing.id}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(listing.property.title)
    await expect(page.locator('.booking .tile__price')).toContainText('FCFA/mois')
    await expect(page.locator('.agentcard')).toContainText(`${listing.user.first_name} ${listing.user.last_name.charAt(0)}.`)
    await expect(page.locator('main')).toHaveCount(1)
    await expect(page.locator('main').getByRole('heading', { level: 1 })).toHaveCount(1)
  })

  test('a listing outside the demo says so', async ({ page }) => {
    const response = await page.goto(`/annonce/${uncapturedPinId}`)
    expect(response?.status()).toBe(404)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(NOT_CAPTURED)
    await expect(page.locator('main')).toHaveCount(1)
    await expect(page.locator('main').getByRole('heading', { level: 1 })).toHaveCount(1)
    await expect(page.getByRole('link', { name: 'Voir toutes les annonces' }).or(page.getByRole('button', { name: 'Voir toutes les annonces' }))).toBeVisible()
  })
})

test('a sale listing is priced in FCFA without /mois', async ({ page }) => {
  await page.goto(`/annonce/${firstSaleListing.id}`)
  await expect(page.locator('.booking')).toContainText('FCFA')
  await expect(page.locator('.booking')).not.toContainText('mois')
})

test('on a phone the sale price bar has no /mois', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(`/annonce/${firstSaleListing.id}`)
  await expect(page.locator('.mobilebar')).toContainText('FCFA')
  await expect(page.locator('.mobilebar')).not.toContainText('mois')
})

test('on a phone, every photo of a three-photo listing is reachable', async ({ page }) => {
  expect(imageCountOf(firstSaleListing.id)).toBe(3)
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(`/annonce/${firstSaleListing.id}`)
  await hydrated(page)
  await page.getByRole('button', { name: 'Voir les 3 photos' }).click()
  await expect(page.getByRole('dialog', { name: /^Photos — / }).locator('img')).toHaveCount(3)
})

test('a listing that cannot be loaded is an error, not a missing page', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await page.route(`**/api/listings/${firstRentListing.id}`, route => route.abort())
  await pushRoute(page, `/annonce/${firstRentListing.id}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Une erreur est survenue')
  await expect(page.locator('main')).not.toContainText('introuvable')
})

test('the visit fee is stated as paid directly to the agent', async ({ page }) => {
  await page.goto(`/annonce/${firstRentListing.id}`)
  await expect(page.locator('.booking')).toContainText(/Frais de visite : 3\s000 FCFA, payés directement à l’agent\./)
})

test('an agent without a trust score shows no score', async ({ page }) => {
  const unscored = [...feedOf('rent.p1.json'), ...feedOf('rent.p2.json'), ...feedOf('sale.p1.json')].find(listing => listing.user.trust === null)
  expect(unscored).toBeDefined()
  await page.goto(`/annonce/${unscored!.id}`)
  await expect(page.locator('.agentcard')).toBeVisible()
  await expect(page.locator('.agentcard .score')).toHaveCount(0)
  await expect(page.locator('.agentcard')).not.toContainText('Confiance')
})

test('the photo viewer opens with every photo, takes focus, and gives it back on Escape', async ({ page }) => {
  const listing = detailOf(firstRentListing.id)
  const photos = listing.property.media.filter(media => media.type === 'image').length
  expect(photos).toBeGreaterThan(3)
  await page.goto(`/annonce/${listing.id}`)
  await hydrated(page)
  const opener = page.getByRole('button', { name: `Voir les ${photos} photos` })
  await opener.click()
  const viewer = page.getByRole('dialog', { name: /^Photos — / })
  await expect(viewer.locator('img')).toHaveCount(photos)
  const close = page.getByRole('button', { name: 'Fermer les photos' })
  await expect(close).toBeFocused()
  const box = await close.boundingBox()
  expect(box!.width).toBeGreaterThanOrEqual(44)
  expect(box!.height).toBeGreaterThanOrEqual(44)
  await page.keyboard.press('Escape')
  await expect(viewer).toBeHidden()
  await expect(opener).toBeFocused()
})

test('on a phone the price and the request button stay at hand', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(`/annonce/${firstRentListing.id}`)
  await expect(page.locator('.mobilebar')).toBeVisible()
  await expect(page.locator('.mobilebar').getByRole('link', { name: 'Demander une visite' })).toBeVisible()
})

test('a malformed listing address is a French 404', async ({ page }) => {
  const response = await page.goto('/annonce/pas-un-identifiant')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NOT_FOUND)
  await expect(page.locator('main')).toHaveCount(1)
})

test('an unknown page is a French 404', async ({ page }) => {
  const response = await page.goto('/nimporte-quoi')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NOT_FOUND)
  await expect(page.locator('main')).toHaveCount(1)
})

test('a listing outside the demo says so when reached from the client', async ({ page }) => {
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await pushRoute(page, `/annonce/${uncapturedPinId}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NOT_CAPTURED)
  await page.getByRole('button', { name: 'Voir toutes les annonces' }).click()
  await expect(page).toHaveURL(/\/recherche$/)
})

test('a map pin opens a listing address', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  const pin = page.locator('.pin').first()
  await expect(pin).toBeVisible()
  // Pins crowd each other: click where the first one sits, whichever pin is on top there.
  const box = await pin.boundingBox()
  await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2)
  await expect(page).toHaveURL(/\/annonce\/[0-9a-f-]{36}$/)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})
