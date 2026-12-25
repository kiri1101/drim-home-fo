import type { Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { EMPTY_SEARCH, expect, firstRentListing, hydrated, searchPath, test } from './support'

const LISTING = `/annonce/${firstRentListing.id}`
const PASSWORD = 'un-bon-secret-de-test'
const newAddress = () => `client-e2e-${randomUUID()}@example.test`
const returnPathOf = (page: Page) => new URL(page.url()).searchParams.get('retour')

async function signUp(page: Page, email: string): Promise<void> {
  await page.getByLabel('Prénom').fill('Aïcha')
  await page.getByLabel('Nom', { exact: true }).fill('Mbarga')
  await page.getByLabel('Adresse e-mail').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD)
  await page.getByLabel('Confirmer le mot de passe').fill(PASSWORD)
}

test('someone who asks for a visit signs up, and is back on the listing', async ({ page }) => {
  await page.goto(LISTING)
  await hydrated(page)
  await page.locator(`a[href^="/connexion"]`, { hasText: 'visite' }).first().click()
  await expect(page).toHaveURL(/\/connexion/)
  expect(returnPathOf(page)).toBe(LISTING)
  await page.locator('main').getByRole('link', { name: 'Créer un compte' }).click()
  await expect(page).toHaveURL(/\/inscription/)
  await signUp(page, newAddress())
  await page.getByRole('button', { name: 'Créer mon compte', exact: true }).click()
  await expect(page).toHaveURL(LISTING)
  await page.goto('/email-confirme?status=success')
  await page.getByRole('link', { name: 'Continuer', exact: true }).click()
  await expect(page).toHaveURL(LISTING)
})

test('an alert on an empty search comes back to that search', async ({ page }) => {
  await page.goto(searchPath(EMPTY_SEARCH))
  await hydrated(page)
  await page.getByRole('link', { name: 'Créer une alerte' }).click()
  await expect(page).toHaveURL(/\/connexion/)
  expect(returnPathOf(page)).toBe(searchPath(EMPTY_SEARCH))
})

test('an agent signs up with a neighbourhood found under its other spelling', async ({ page }) => {
  await page.goto('/inscription?role=agent')
  await hydrated(page)
  await signUp(page, newAddress())
  await page.getByLabel('Nom de votre agence').fill('Élégance Immobilier')
  await page.getByRole('combobox', { name: 'Vos quartiers', exact: true }).pressSequentially('ndobong')
  await expect(page.getByRole('option', { name: 'Ndogbong', exact: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Retirer Ndogbong' })).toBeVisible()
  const sent = page.waitForRequest('**/api/auth/register')
  await page.getByRole('button', { name: 'Créer mon compte agent' }).click()
  expect((await sent).postDataJSON().zone_coverage).toHaveLength(1)
  await expect(page).toHaveURL('/')
})

test('a wrong password says so in French, under the address', async ({ page }) => {
  await page.goto('/connexion')
  await hydrated(page)
  await page.getByLabel('Adresse e-mail').fill(newAddress())
  await page.getByLabel('Mot de passe', { exact: true }).fill('pas-le-bon')
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click()
  await expect(page.getByLabel('Adresse e-mail')).toHaveAccessibleDescription('Ces identifiants ne correspondent à aucun compte.')
  await expect(page.getByLabel('Adresse e-mail')).toBeFocused()
})

test('what is typed before the page is ready is kept', async ({ page }) => {
  let start = () => {}
  const started = new Promise<void>((resolve) => {
    start = resolve
  })
  await page.route('**/_nuxt/*.js', async (route) => {
    await started
    await route.continue()
  })
  await page.goto('/connexion', { waitUntil: 'commit' })
  await page.getByLabel('Adresse e-mail').fill('aicha@example.test')
  await page.getByLabel('Mot de passe', { exact: true }).fill('un-bon-secret')
  start()
  await hydrated(page)
  await expect(page.getByLabel('Adresse e-mail')).toHaveValue('aicha@example.test')
  await expect(page.getByLabel('Mot de passe', { exact: true })).toHaveValue('un-bon-secret')
  const sent = page.waitForRequest('**/api/auth/login')
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click()
  expect((await sent).postDataJSON()).toEqual({ email: 'aicha@example.test', password: 'un-bon-secret' })
})
