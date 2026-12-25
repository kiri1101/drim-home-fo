import { detailOf, digits, expect, firstRentListing, firstSaleListing, hydrated, MEDIA_ORIGIN, pushRoute, pinOnlyId, test, threePhotoSaleId, unscoredId } from './support'

const NOT_FOUND = 'Cette page est introuvable'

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
  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto(`/annonce/${threePhotoSaleId}`)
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
  const fee = Number(detailOf(firstRentListing.id).visit_fee)
  await page.goto(`/annonce/${firstRentListing.id}`)
  await expect(page.locator('.booking')).toContainText(new RegExp(`Frais de visite : ${digits(fee)} FCFA, payés directement à l’agent\\.`))
})

test('an agent without a trust score shows no score', async ({ page }) => {
  await page.goto(`/annonce/${unscoredId}`)
  await expect(page.locator('.agentcard')).toBeVisible()
  await expect(page.locator('.agentcard .score')).toHaveCount(0)
  await expect(page.locator('.agentcard')).not.toContainText('Confiance')
})

test('the photo viewer opens with every photo, takes focus, and gives it back on Escape', async ({ page }) => {
  // Its close button is a touch target, so the viewer is judged at phone width (fo#44).
  await page.setViewportSize({ width: 375, height: 800 })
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
  await expect(page.locator('.nuxt-route-announcer')).toHaveCount(1)
})

test('an unknown page is a French 404', async ({ page }) => {
  const response = await page.goto('/nimporte-quoi')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(NOT_FOUND)
  await expect(page.locator('main')).toHaveCount(1)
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

test('a listing reached only from the map opens', async ({ page }) => {
  const response = await page.goto(`/annonce/${pinOnlyId}`)
  expect(response?.status()).toBe(200)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
})

// Spec success criterion 3. The CSP gates only prove a photo was not blocked, not that it exists:
// a missing storage link or pool variant would 404 every photo and leave them all green.
test('listing photos load from Laravel\'s storage, on the feed and on the listing page', async ({ page }) => {
  const failed: string[] = []
  const loaded: string[] = []
  page.on('response', (response) => {
    if (response.url().startsWith(MEDIA_ORIGIN)) {
      (response.status() >= 400 ? failed : loaded).push(`${response.status()} ${response.url()}`)
    }
  })
  for (const path of ['/recherche?type=rent', `/annonce/${firstRentListing.id}`]) {
    await page.goto(path)
    const photo = page.locator('.photo img').first()
    await expect(photo).toBeVisible()
    await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete ? img.naturalWidth : 0), { message: `first photo on ${path}` }).toBeGreaterThan(0)
  }
  expect(failed).toEqual([])
  expect(loaded.length).toBeGreaterThan(0)
})

test.describe('photos that take time', () => {
  const listing = detailOf(firstRentListing.id)
  const withPhotos = (pending: number) => ({
    data: { ...listing, property: { ...listing.property, media: pending > 0 ? [] : listing.property.media, media_pending_count: pending } },
  })

  test('a slow photo waits behind a skeleton that keeps its place', async ({ page }) => {
    let release = (): void => {}
    const held = new Promise<void>((resolve) => { release = resolve })
    await page.route(`${MEDIA_ORIGIN}/**`, async (route) => {
      await held
      await route.continue()
    })
    await page.goto('/recherche?type=rent', { waitUntil: 'commit' })
    await hydrated(page)
    const frame = page.locator('.tile .photo').first()
    await expect(frame.locator('.photo__skeleton')).toBeVisible()
    const before = await frame.boundingBox()

    release()

    await expect(frame.locator('.photo__skeleton')).toHaveCount(0)
    await expect(frame.locator('img')).toHaveCSS('opacity', '1')
    expect(await frame.boundingBox()).toEqual(before)
  })

  test('a photo that failed before the page woke up does not wait for ever', async ({ page }) => {
    await page.route(`${MEDIA_ORIGIN}/**`, route => route.abort())
    await page.goto(`/annonce/${listing.id}`)
    await hydrated(page)
    await expect(page.locator('.gallery .photo').first()).toBeVisible()
    await expect(page.locator('.gallery .photo__skeleton')).toHaveCount(0)
  })

  test('a listing published a moment ago gets its photos without a reload', async ({ page }) => {
    let answers = 0
    await page.route(`**/api/listings/${listing.id}`, route => route.fulfill({ json: withPhotos(++answers < 3 ? 5 : 0) }))
    await page.goto('/recherche?type=sale')
    await hydrated(page)
    await pushRoute(page, `/annonce/${listing.id}`)
    const gallery = page.locator('.gallery')
    await expect(gallery).toContainText('Photos bientôt disponibles')
    const before = await gallery.boundingBox()

    await expect(gallery.locator('img').first()).toBeVisible({ timeout: 20_000 })
    await expect(gallery).not.toContainText('Photos bientôt disponibles')
    expect((await gallery.boundingBox())!.height).toBe(before!.height)
    expect(answers).toBe(3)
  })

  test('the skeleton stands still for people who ask for less motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.route(`**/api/listings/${listing.id}`, route => route.fulfill({ json: withPhotos(5) }))
    await page.goto('/recherche?type=sale')
    await hydrated(page)
    await pushRoute(page, `/annonce/${listing.id}`)
    const skeleton = page.locator('.gallery .photo__skeleton').first()
    await expect(skeleton).toBeVisible()
    expect(await skeleton.evaluate(el => getComputedStyle(el, '::after').animationName)).toBe('none')
  })
})
