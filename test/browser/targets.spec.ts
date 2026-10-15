import type { Locator, Page } from '@playwright/test'
import { expect, hydrated, test } from './support'

/**
 * fo#44: below lg the screen is most likely touch, so every control is at
 * least 44 px; from lg up a mouse is precise and the look review's compact
 * sizes stay. The gates hold the touch half at 375 and 768 px; these pin the
 * switch itself, on each side of 1024 px.
 */
const heightOf = async (locator: Locator): Promise<number> => (await locator.boundingBox())!.height

async function controlsAt(page: Page, width: number): Promise<{ button: number, chip: number, field: number }> {
  await page.setViewportSize({ width, height: 900 })
  await page.goto('/')
  await hydrated(page)
  return {
    button: await heightOf(page.locator('.topnav').getByRole('link', { name: 'Se connecter', exact: true })),
    chip: await heightOf(page.locator('a.chip').first()),
    field: await heightOf(page.getByRole('combobox', { name: 'Quartier', exact: true }).locator('xpath=ancestor::*[contains(@class, "input")][1]')),
  }
}

test('just below lg every control is a full touch target', async ({ page }) => {
  const sizes = await controlsAt(page, 1023)
  expect(sizes.button, 'button').toBeGreaterThanOrEqual(44)
  expect(sizes.chip, 'chip').toBeGreaterThanOrEqual(44)
  expect(sizes.field, 'field').toBeGreaterThanOrEqual(44)
})

test('from lg up the compact sizes stay', async ({ page }) => {
  const sizes = await controlsAt(page, 1024)
  expect(sizes.button, 'button').toBeLessThan(44)
  expect(sizes.chip, 'chip').toBeLessThan(44)
  expect(sizes.field, 'field').toBeLessThan(44)
})
