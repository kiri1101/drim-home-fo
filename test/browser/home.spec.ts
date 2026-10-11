import { expect, test } from '@playwright/test'
import { locationId } from './support'

test.describe('home, rendered on the server', () => {
  test.use({ javaScriptEnabled: false })

  test('shows the pitch, the search and this week’s listings with no JavaScript', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Trouvez un logement sans mauvaise surprise')
    await expect(page.locator('.tile')).toHaveCount(8)
    await expect(page.locator('.tile .score').first()).toHaveText(/^Confiance \d+$/)
  })
})

test('a neighbourhood chip opens that neighbourhood’s rentals', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('link', { name: 'Akwa', exact: true }).click()
  await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Akwa')}`))
})

test('the search form takes you to matching results', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Quartier').selectOption({ label: 'Makepe' })
  await page.getByRole('button', { name: 'Rechercher' }).click()
  await expect(page).toHaveURL(/\/recherche\?/)
  await expect(page).toHaveURL(new RegExp(`location_id=${locationId('Makepe')}`))
  await expect(page).toHaveURL(/type=rent/)
  // Task 13 adds the results heading once /recherche exists.
})
