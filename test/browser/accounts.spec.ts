import type { Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { linkMailedTo, openMailedLink } from './mail'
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

async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await hydrated(page)
  await page.getByLabel('Adresse e-mail').fill(email)
  await page.getByLabel('Mot de passe', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Se connecter', exact: true }).click()
}

async function signUpFor(page: Page, email: string, comeBackTo: string): Promise<void> {
  await page.goto(`/inscription?retour=${comeBackTo}`)
  await hydrated(page)
  await signUp(page, email)
  await page.getByRole('button', { name: 'Créer mon compte', exact: true }).click()
  await expect(page).toHaveURL(comeBackTo)
}

test('someone who asks for a visit signs up, confirms the email and is back on the listing', async ({ page }) => {
  await page.goto(LISTING)
  await hydrated(page)
  await page.locator(`a[href^="/connexion"]`, { hasText: 'visite' }).first().click()
  await expect(page).toHaveURL(/\/connexion/)
  expect(returnPathOf(page)).toBe(LISTING)
  await page.locator('main').getByRole('link', { name: 'Créer un compte' }).click()
  await expect(page).toHaveURL(/\/inscription/)
  const email = newAddress()
  await signUp(page, email)
  await page.getByRole('button', { name: 'Créer mon compte', exact: true }).click()
  await expect(page).toHaveURL(LISTING)
  await expect(page.locator('.banner')).toContainText('Confirmez votre adresse e-mail.')
  await openMailedLink(page, await linkMailedTo(email, '/api/v1/auth/email/verify/'))
  await expect(page).toHaveURL('/email-confirme?status=success')
  await expect(page.getByRole('heading', { name: 'Adresse confirmée' })).toBeVisible()
  await page.getByRole('link', { name: 'Continuer', exact: true }).click()
  await expect(page).toHaveURL(LISTING)
  await expect(page.locator('.whoami')).toBeVisible()
  await expect(page.locator('.banner')).toHaveCount(0)

  await page.locator('main').getByRole('button', { name: 'Demander une visite' }).click()
  await expect(page.getByRole('alert')).toContainText('Les demandes de visite arrivent bientôt.')
  await expect(page).toHaveURL(LISTING)
  await page.goto(`/connexion?retour=${LISTING}`)
  await expect(page).toHaveURL(LISTING)
})

test('a forgotten password is replaced from the email, and the old one stops working', async ({ page }) => {
  const email = newAddress()
  await signUpFor(page, email, '/compte')
  await page.goto('/mot-de-passe-oublie')
  await hydrated(page)
  await page.getByLabel('Adresse e-mail').fill(email)
  await page.getByRole('button', { name: 'Envoyer le lien', exact: true }).click()
  await openMailedLink(page, await linkMailedTo(email, '/nouveau-mot-de-passe'))
  await hydrated(page)
  await expect(page.getByText(`Pour le compte ${email}.`)).toBeVisible()
  await page.getByLabel('Nouveau mot de passe', { exact: true }).fill('un-autre-secret-de-test')
  await page.getByLabel('Confirmer le mot de passe').fill('un-autre-secret-de-test')
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click()
  await expect(page).toHaveURL('/connexion?reinitialise=1')
  await expect(page.locator('.whoami')).toHaveCount(0)

  await signIn(page, email)
  await expect(page.getByLabel('Adresse e-mail')).toHaveAccessibleDescription('Ces identifiants ne correspondent à aucun compte.')
  await signIn(page, email, 'un-autre-secret-de-test')
  await expect(page).toHaveURL('/')
  await expect(page.locator('.whoami')).toBeVisible()
})

test('a mistyped address is corrected from the banner, and confirmed from the new inbox', async ({ page }) => {
  const [mistyped, right] = [newAddress(), newAddress()]
  await signUpFor(page, mistyped, '/')
  await page.getByRole('link', { name: 'Ce n’est pas la bonne adresse ?' }).click()
  await expect(page).toHaveURL('/compte#adresse')
  await expect(page.getByLabel('Nouvelle adresse e-mail')).toBeFocused()
  await page.getByLabel('Nouvelle adresse e-mail').fill(right)
  await page.getByLabel('Mot de passe actuel', { exact: true }).fill(PASSWORD)
  await page.getByRole('button', { name: 'Envoyer le lien', exact: true }).click()
  await expect(page.locator('#adresse')).toContainText(`Nous avons envoyé un lien à ${right}`)

  await openMailedLink(page, await linkMailedTo(right, '/api/v1/auth/email/change/confirm/'))
  await expect(page).toHaveURL('/email-modifie?status=success')
  await expect(page.locator('.banner')).toHaveCount(0)
  await page.getByRole('link', { name: 'Mon compte', exact: true }).click()
  await expect(page.locator('#adresse')).toContainText(right)
  await expect(page.locator('#adresse')).not.toContainText(mistyped)
  await expect(page.getByLabel('Prénom')).toBeEnabled()
})

test('a phone keyboard’s capital letter doesn’t matter', async ({ page, context }) => {
  const email = newAddress()
  await signUpFor(page, email.replace('client', 'Client'), '/compte')
  await context.clearCookies()
  await page.goto('/connexion?retour=/compte')
  await signIn(page, email)
  await expect(page).toHaveURL('/compte')
  await expect(page.locator('#adresse')).toContainText(email)
})

test('someone closes the session left open on another device, then signs out everywhere', async ({ page, browser }) => {
  const email = newAddress()
  await page.goto('/inscription?retour=/compte')
  await hydrated(page)
  await signUp(page, email)
  await page.getByRole('button', { name: 'Créer mon compte', exact: true }).click()
  await expect(page).toHaveURL('/compte')
  await expect(page.getByLabel('Prénom')).toHaveValue('Aïcha')
  await expect(page.getByLabel('Prénom')).toBeDisabled()
  await expect(page.locator('.banner')).toContainText(email)

  const elsewhere = await browser.newContext({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0' })
  const other = await elsewhere.newPage()
  await other.goto('/connexion?retour=/compte')
  await hydrated(other)
  await other.getByLabel('Adresse e-mail').fill(email)
  await other.getByLabel('Mot de passe', { exact: true }).fill(PASSWORD)
  await other.getByRole('button', { name: 'Se connecter', exact: true }).click()
  await expect(other).toHaveURL('/compte')

  await page.reload()
  const closeOther = page.getByRole('button', { name: 'Déconnecter Firefox · Windows' })
  await closeOther.click()
  await expect(closeOther).toHaveCount(0)
  await other.reload()
  await expect(other).toHaveURL(/\/connexion\?retour=/)
  await elsewhere.close()

  await page.getByRole('button', { name: 'Se déconnecter partout' }).click()
  await expect(page.getByRole('button', { name: 'Annuler', exact: true })).toBeFocused()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Se déconnecter', exact: true }).click()
  await expect(page).toHaveURL(/\/connexion\?retour=/)
  await page.goto('/compte')
  await expect(page).toHaveURL(/\/connexion\?retour=/)
})

test('the account menu works from the keyboard alone', async ({ page }) => {
  await page.goto('/inscription')
  await hydrated(page)
  await signUp(page, newAddress())
  await page.getByRole('button', { name: 'Créer mon compte', exact: true }).click()
  await expect(page).toHaveURL('/')
  await page.goto('/')
  await hydrated(page)
  const choose = async (name: string, downs: number): Promise<void> => {
    await page.locator('.whoami').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('menu', { name: 'Votre compte' })).toBeFocused()
    for (let i = 0; i < downs; i++) {
      await page.keyboard.press('ArrowDown')
    }
    await expect(page.getByRole('menuitem', { name })).toHaveAttribute('data-p-focused', 'true')
    await page.keyboard.press('Enter')
  }
  await choose('Mon compte', 1)
  await expect(page).toHaveURL('/compte')
  await expect(page.getByLabel('Prénom')).toHaveValue('Aïcha')
  await choose('Se déconnecter', 3)
  await expect(page).toHaveURL(/\/connexion\?retour=/)
})

test('an alert on an empty search comes back to that search', async ({ page }) => {
  await page.goto(searchPath(EMPTY_SEARCH))
  await hydrated(page)
  await page.getByRole('link', { name: 'Créer une alerte' }).click()
  await expect(page).toHaveURL(/\/connexion/)
  expect(returnPathOf(page)).toBe(searchPath(EMPTY_SEARCH))
})

test('an agent picks a listed neighbourhood under its other spelling, and proposes a missing one', async ({ page }) => {
  await page.goto('/inscription?role=agent')
  await hydrated(page)
  await signUp(page, newAddress())
  await page.getByLabel('Nom de votre agence').fill('Élégance Immobilier')
  await page.getByRole('combobox', { name: 'Vos quartiers', exact: true }).pressSequentially('ndobong')
  await expect(page.getByRole('option', { name: 'Ndogbong', exact: true })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Retirer Ndogbong' })).toBeVisible()
  await page.getByRole('button', { name: 'Mon quartier n’est pas dans la liste' }).click()
  await page.getByLabel('Nom de votre quartier').fill('Quartier des essais')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  const sent = page.waitForRequest('**/api/auth/register')
  await page.getByRole('button', { name: 'Créer mon compte agent' }).click()
  expect((await sent).postDataJSON().zone_coverage).toHaveLength(1)
  await expect(page).toHaveURL('/')
  await page.goto('/compte')
  await expect(page.locator('.chip', { hasText: 'Ndogbong' })).not.toContainText('proposé')
  await expect(page.locator('.chip', { hasText: 'Quartier des essais' })).toContainText('proposé')
  await expect(page.getByText('Un quartier proposé est ajouté à la liste après vérification.')).toBeVisible()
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
