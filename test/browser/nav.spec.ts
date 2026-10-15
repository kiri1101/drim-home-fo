import type { Page } from '@playwright/test'
import { expect, hydrated, test } from './support'

const DESTINATIONS = ['Explorer', 'Pour les agents', 'Tarifs', 'Se connecter', 'Créer un compte']
const menuButton = (page: Page) => page.getByRole('button', { name: 'Ouvrir le menu', exact: true })
const menu = (page: Page) => page.getByRole('dialog', { name: 'Menu', exact: true })

async function openMenu(page: Page, path: string): Promise<void> {
  await page.goto(path)
  await hydrated(page)
  await menuButton(page).click()
  await expect(menu(page)).toBeVisible()
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 375, height: 800 } })

  test('a menu button replaces the inline links and opens every destination', async ({ page }) => {
    await page.goto('/')
    await hydrated(page)
    await expect(page.locator('.topnav').getByRole('link', { name: 'Explorer', exact: true })).toBeHidden()
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false')
    await menuButton(page).click()
    await expect(menu(page)).toBeVisible()
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'true')
    for (const name of DESTINATIONS) {
      await expect(menu(page).getByRole('link', { name, exact: true })).toBeVisible()
    }
  })

  test('the menu takes focus, closes on Escape, and gives focus back to its button', async ({ page }) => {
    await openMenu(page, '/')
    await expect(menu(page).getByRole('button', { name: 'Fermer le menu', exact: true })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu(page)).toBeHidden()
    await expect(menuButton(page)).toBeFocused()
    await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false')
  })

  // From one search to another the page stays mounted, so only the menu itself can close: leaving the home page would unmount it anyway.
  test('choosing a destination goes there and closes the menu', async ({ page }) => {
    await openMenu(page, '/recherche?type=sale')
    await menu(page).getByRole('link', { name: 'Explorer', exact: true }).click()
    await expect(page).toHaveURL(/\/recherche$/)
    await expect(menu(page)).toHaveCount(0)
  })
})

test('on a wide screen the home page shows its links inline, with no menu button', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/')
  await hydrated(page)
  await expect(page.locator('.topnav').getByRole('link', { name: 'Explorer', exact: true })).toBeVisible()
  await expect(menuButton(page)).toBeHidden()
})

test('the search page has no inline links, so its menu button is there on a wide screen too', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  await openMenu(page, '/recherche?type=rent')
  for (const name of DESTINATIONS) {
    await expect(menu(page).getByRole('link', { name, exact: true })).toBeVisible()
  }
})
