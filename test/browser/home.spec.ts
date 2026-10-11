import { expect, test } from '@playwright/test'
import { hydrated, locationId, typeId } from './support'

test.describe('home, rendered on the server', () => {
  test.use({ javaScriptEnabled: false })

  test('shows the pitch, the search and this week’s listings with no JavaScript', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('main')).toHaveCount(1)
    await expect(page.getByRole('main').getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trouvez un logement sans mauvaise surprise')
    await expect(page.locator('.tile')).toHaveCount(8)
    await expect(page.locator('.tile .score').first()).toHaveText(/^Confiance \d+$/)
  })

  test('without JavaScript, the form still reaches the search', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('combobox', { name: 'Quartier', exact: true }).selectOption({ label: 'Makepe' })
    await page.getByRole('button', { name: 'Rechercher' }).click()
    await expect(page).toHaveURL(/\/recherche\?/)
    await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Makepe')}`))
    await expect(page).toHaveURL(/type=rent/)
  })
})

test('a neighbourhood chip opens that neighbourhood’s rentals', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Akwa', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Akwa')}`))
})

test('with JavaScript, the form sends only the chosen filters', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('combobox', { name: 'Quartier', exact: true }).selectOption({ label: 'Makepe' })
  await page.getByRole('button', { name: 'Rechercher' }).click()
  await expect(page).toHaveURL(/\/recherche\?/)
  await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Makepe')}`))
  await expect(page).toHaveURL(/type=rent/)
  await expect(page).not.toHaveURL(/property_type_id=|max_price=/)
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText(/^196\slogements$/)
})

test('the form carries a type, a budget and the buying market', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('combobox', { name: 'Quartier', exact: true }).selectOption({ label: 'Makepe' })
  await page.getByText('Acheter', { exact: true }).click()
  await page.getByRole('combobox', { name: 'Type de bien', exact: true }).selectOption({ label: 'Apartment' })
  const budget = page.getByRole('combobox', { name: 'Budget', exact: true })
  const firstSaleBudget = await budget.locator('option').filter({ hasText: /Jusqu’à 20\s000\s000 FCFA/ }).getAttribute('value')
  await budget.selectOption(firstSaleBudget)
  await page.getByRole('button', { name: 'Rechercher' }).click()
  await expect(page).toHaveURL(/type=sale/)
  await expect(page).toHaveURL(new RegExp(`property_type_id=${typeId('Apartment')}`))
  await expect(page).toHaveURL(/max_price=20000000/)
})

test('the home page ships no MapLibre', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const marked: string[] = []
  page.on('response', async (response) => {
    const type = response.request().resourceType()
    if (type === 'script' || type === 'stylesheet') {
      try {
        if ((await response.text()).includes('maplibregl-')) {
          marked.push(response.url())
        }
      } catch {
        // A response that was aborted mid-flight has no body to inspect.
      }
    }
  })
  await page.goto('/')
  await hydrated(page)
  await page.waitForLoadState('networkidle')
  expect(marked).toEqual([])
})
