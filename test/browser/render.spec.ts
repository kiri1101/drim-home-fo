import { expect, test } from './support'

test('the production build serves a French document', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
})
