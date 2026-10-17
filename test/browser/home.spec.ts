import { choose, expect, hydrated, locationId, rentCount, test, totalOf, typeId, watchMapLibreDownloads } from './support'

test.describe('home, rendered on the server', () => {
  test.use({ javaScriptEnabled: false })

  test('shows the pitch, the search and this week’s listings with no JavaScript', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('main')).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trouvez un logement sans mauvaise surprise')
    await expect(page.locator('.tile')).toHaveCount(8)
    // The template puts the text on its own line, so the span carries edge whitespace.
    await expect(page.locator('.tile .score').first()).toHaveText(/^\s*Confiance \d+\s*$/)
  })

  // Every field needs JavaScript, so the button alone is pressed: it opens the default search, rentals across Douala.
  test('without JavaScript, the form still reaches the search', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Rechercher' }).click()
    await expect(page).toHaveURL(/\/recherche/)
    await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(rentCount(totalOf({ type: 'rent' })))
  })
})

test('on a phone, the rent-or-sale buttons share the whole width of their control', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 })
  await page.goto('/')
  const control = page.getByRole('group', { name: 'Louer ou acheter' })
  const widthOf = async (name?: string) => (await (name === undefined ? control : control.getByRole('button', { name })).boundingBox())!.width
  const [whole, louer, acheter] = [await widthOf(), await widthOf('Louer'), await widthOf('Acheter')]
  expect(Math.abs(louer - acheter), 'difference between the two buttons, in px').toBeLessThan(1)
  // What is left over is the control's own border, 1 px on each side.
  expect(whole - louer - acheter, 'width the buttons leave empty, in px').toBeLessThan(3)
})

test('a neighbourhood chip opens that neighbourhood’s rentals', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  await page.getByRole('link', { name: 'Akwa', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Akwa')}`))
})

test('with JavaScript, the form sends only the chosen filters', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  await choose(page, 'Quartier', 'Makepe')
  await page.getByRole('button', { name: 'Rechercher' }).click()
  await expect(page).toHaveURL(/\/recherche\?/)
  await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Makepe')}`))
  await expect(page).toHaveURL(/type=rent/)
  await expect(page).not.toHaveURL(/property_type_id=|max_price=/)
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(rentCount(totalOf({ type: 'rent', location_id: locationId('Makepe') })))
})

test('the form carries a type, a budget and the buying market', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  await choose(page, 'Quartier', 'Makepe')
  await page.getByText('Acheter', { exact: true }).click()
  await choose(page, 'Type de bien', 'Apartment')
  await choose(page, 'Budget', /^Jusqu’à 20\s000\s000 FCFA$/)
  // The chosen value is drawn by the same template as the row. A string expectation ignores the template's edge whitespace.
  await expect(page.getByRole('combobox', { name: 'Budget', exact: true })).toHaveText('Jusqu’à 20 000 000 FCFA')
  await page.getByRole('button', { name: 'Rechercher' }).click()
  await expect(page).toHaveURL(/type=sale/)
  await expect(page).toHaveURL(new RegExp(`property_type_id=${typeId('Apartment')}`))
  await expect(page).toHaveURL(/max_price=20000000/)
})

test('the home page ships no MapLibre', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const marked = watchMapLibreDownloads(page)
  await page.goto('/')
  await hydrated(page)
  await page.waitForLoadState('networkidle')
  expect(marked).toEqual([])
})
