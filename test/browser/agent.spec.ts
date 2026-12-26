import type { Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import type { OwnListingPage, OwnPhotos } from '../../shared/types/agent'
import { makePhoto } from '../images'
import { approveIdentityOf } from './admin'
import { DRAFT, END, FOUR, listing, PHOTOS, PROPERTY_ID, signInAs, stubAgentArea, VERIFIED_AGENT } from './agent-stubs'
import { linkMailedTo, openMailedLink } from './mail'
import { choose, expect, hydrated, locationId, MAKEPE, test } from './support'

const PASSWORD = 'un-bon-secret-de-test'
const TITLE = 'Appartement de test à Makepe'
const image = (name: string, seed: number, sharp = true) => ({ name, mimeType: 'image/png', buffer: makePhoto(seed, 1000, 750, sharp) })

async function signUpAgent(page: Page): Promise<string> {
  const email = `client-e2e-${randomUUID()}@example.test`
  await page.goto('/')
  const answer = await page.request.post('/api/auth/register', {
    headers: { origin: new URL(page.url()).origin },
    data: { role: 'agent', first_name: 'Jean', last_name: 'Mbarga', email, country_iso_code: 'CM', password: PASSWORD, password_confirmation: PASSWORD, agency_name: 'Agence Test', zone_coverage: [locationId(MAKEPE)] },
  })
  expect(answer.status()).toBe(201)
  await openMailedLink(page, await linkMailedTo(email, '/api/v1/auth/email/verify/'))
  return email
}

async function pick(page: Page, button: string | RegExp, ...files: ReturnType<typeof image>[]): Promise<void> {
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: button }).click()
  await (await chooser).setFiles(files)
}

const confirm = async (page: Page, title: string, yes: string): Promise<void> => {
  await page.getByRole('alertdialog', { name: title }).getByRole('button', { name: yes, exact: true }).click()
}

async function own<T>(page: Page, path: string): Promise<T> {
  return await (await page.request.get(`/api/agent/${path}`)).json() as T
}

test('an agent proves their identity, describes a property, publishes it, and takes it down', async ({ page, browser }) => {
  test.setTimeout(120_000)
  const email = await signUpAgent(page)

  await page.goto('/agent')
  await hydrated(page)
  await page.getByRole('link', { name: 'Vérifier mon identité' }).click()
  await page.getByRole('button', { name: 'Envoyer mes documents' }).click()
  await expect(page.getByLabel('Numéro du document')).toBeFocused()
  await page.getByLabel('Numéro du document').fill(`T${Date.now()}`)
  await pick(page, /^Recto/, image('recto.png', 11))
  await expect(page.getByRole('button', { name: 'Changer, Recto' })).toBeFocused()
  await pick(page, /^Verso/, image('verso.png', 12))
  await pick(page, /^Une photo de vous/, image('portrait.png', 13))
  await page.getByRole('button', { name: 'Envoyer mes documents' }).click()
  await expect(page.getByText('Vérification en cours')).toBeVisible()

  await page.getByRole('link', { name: 'Préparer une annonce' }).click()
  await expect(page).toHaveURL('/agent/biens/nouveau')
  await page.getByLabel('Titre').fill(TITLE)
  await choose(page, 'Type de bien', 'Studio')
  await choose(page, 'Quartier', MAKEPE)
  await page.getByLabel('Chambres').fill('2')
  await page.getByLabel('Surface').fill('60,5')
  await page.getByRole('button', { name: 'Balcon', exact: true }).click()
  await page.getByRole('button', { name: 'Enregistrer et ajouter les photos' }).click()
  await expect(page).toHaveURL(/\/agent\/biens\/[0-9a-f-]{36}$/)
  const propertyId = page.url().split('/').at(-1)!

  let uploads = 0
  await page.route('**/photos', async (route) => {
    if (route.request().method() === 'POST' && ++uploads === 2) {
      await route.abort('connectionreset')
      return
    }
    await route.fallback()
  })
  await pick(page, /Ajouter des photos/, image('un.png', 1), image('deux.png', 2), image('flou.png', 3, false))
  await expect(page.getByText('Échec de l’envoi')).toBeVisible()
  await expect(page.getByText('Trop floue. Reprenez-la ou supprimez-la.')).toBeVisible()
  expect(uploads).toBe(3)
  await page.getByRole('button', { name: 'Réessayer, deux.png' }).click()
  await expect(page.locator('.shot')).toHaveCount(3)
  expect(uploads).toBe(4)
  await expect(page.locator('.shot img').first()).toHaveJSProperty('complete', true)
  expect(await page.locator('.shot img').first().evaluate(img => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)

  const blurred = (await own<OwnPhotos>(page, `properties/${propertyId}/photos`)).data.findIndex(photo => photo.problem === 'too_blurred')
  await page.getByRole('button', { name: `Actions sur la photo ${blurred + 1}` }).click()
  await page.getByRole('menuitem', { name: 'Supprimer' }).click()
  await confirm(page, `Supprimer la photo ${blurred + 1} ?`, 'Supprimer')
  await expect(page.locator('.shot')).toHaveCount(2)
  await pick(page, /Ajouter des photos/, image('trois.png', 4))
  await expect(page.locator('.shot')).toHaveCount(3)
  await page.getByRole('button', { name: 'Actions sur la photo 3' }).click()
  await page.getByRole('menuitem', { name: 'Mettre en photo principale' }).click()
  await expect(page.locator('.shot').filter({ hasText: 'Principale' })).toHaveCount(1)
  await expect.poll(async () => (await own<OwnPhotos>(page, `properties/${propertyId}/photos`)).data.filter(photo => photo.is_primary).length).toBe(1)

  await page.getByRole('button', { name: 'Enregistrer et continuer' }).click()
  await expect(page).toHaveURL(`/agent/annonces/nouvelle?bien=${propertyId}`)
  await page.getByLabel('Loyer par mois').fill('cher')
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click()
  await expect(page.getByText('Indiquez un montant en FCFA, en chiffres.')).toBeVisible()
  await page.getByLabel('Loyer par mois').fill('120 000')
  await page.getByLabel('Frais de visite').fill('0')
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click()
  await expect(page).toHaveURL(/\/agent\/annonces\/[0-9a-f-]{36}$/)
  const listingId = page.url().split('/').at(-1)!
  await expect(page.getByText('Identité en cours de vérification')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publier l’annonce' })).toBeDisabled()

  await approveIdentityOf(email, PASSWORD)
  await page.reload()
  await hydrated(page)
  await expect(page.getByLabel('Loyer par mois')).toHaveValue(/^120\s000$/)
  await expect(page.getByText('3 photos, toutes bonnes')).toBeVisible()
  await page.getByRole('button', { name: 'Publier l’annonce' }).click()
  await expect(page).toHaveURL('/agent/annonces')
  await expect(page.getByRole('link', { name: 'En ligne (1)' })).toBeVisible()

  const visitor = await (await browser.newContext()).newPage()
  expect((await visitor.goto(`/annonce/${listingId}`))?.status()).toBe(200)
  await expect(visitor.locator('main')).toContainText(/120\s000/)

  await page.goto(`/agent/annonces/${listingId}`)
  await hydrated(page)
  await expect(page.getByText('Cette annonce est en ligne.')).toBeVisible()
  await expect(page.getByLabel('Loyer par mois')).toHaveCount(0)
  await page.getByRole('button', { name: 'Archiver l’annonce' }).click()
  await confirm(page, 'Archiver cette annonce ?', 'Annuler')
  expect((await own<OwnListingPage>(page, 'listings?per_page=1')).meta.counts.active).toBe(1)
  await page.getByRole('button', { name: 'Archiver l’annonce' }).click()
  await confirm(page, 'Archiver cette annonce ?', 'Archiver')
  await expect(page.getByRole('button', { name: 'Publier l’annonce' })).toBeEnabled()
  expect((await visitor.goto(`/annonce/${listingId}`))?.status()).toBe(404)

  await page.getByLabel('Loyer par mois').fill('110.000')
  await page.getByRole('button', { name: 'Publier l’annonce' }).click()
  await expect(page).toHaveURL('/agent/annonces')
  await page.getByRole('button', { name: `Marquer louée, ${TITLE}` }).click()
  await confirm(page, 'Ce bien est loué ?', 'Oui, il est loué')
  await expect(page.getByRole('link', { name: 'Louées ou vendues (1)' })).toBeVisible()
  const [rented] = (await own<OwnListingPage>(page, 'listings?status=rented')).data
  expect([rented?.id, rented?.price]).toEqual([listingId, '110000.00'])
})

test('the agent area is closed to renters and to anyone signed out, and an emailed link still lands there', async ({ page }) => {
  await page.goto('/listings')
  await expect(page).toHaveURL('/connexion?retour=/agent/republier')
  await page.goto('/')
  const answer = await page.request.post('/api/auth/register', {
    headers: { origin: new URL(page.url()).origin },
    data: { role: 'renter', first_name: 'Aïcha', last_name: 'Mbarga', email: `client-e2e-${randomUUID()}@example.test`, country_iso_code: 'CM', password: PASSWORD, password_confirmation: PASSWORD },
  })
  expect(answer.status()).toBe(201)
  for (const path of ['/agent', '/agent/annonces', '/agent/biens/nouveau', '/agent/republier']) {
    await page.goto(path)
    await expect(page, path).toHaveURL('/compte')
  }
  await page.goto('/identite')
  await expect(page).toHaveURL('/identite')
})

test('publishing several drafts stays within the limit, and says what happened to each', async ({ page }) => {
  const drafts = [listing(2, 'draft'), listing(3, 'draft'), listing(4, 'draft')]
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page, { limit: 2, listings: drafts })
  const asked: string[] = []
  await page.route('**/api/agent/listings/*/publish', (route) => {
    asked.push(new URL(route.request().url()).pathname.split('/').at(-2)!)
    return asked.length === 1
      ? route.fulfill({ status: 422, json: { statusCode: 422, data: { code: 'LISTING_PHOTO_TOO_BLURRED', message: 'English.' } } })
      : route.fulfill({ status: 204 })
  })
  await page.goto('/agent/republier')
  await hydrated(page)
  const box = (n: number) => page.getByRole('checkbox', { name: `Studio ${n} à Akwa` })
  await box(2).check()
  await box(4).check()
  await expect(box(3)).toBeDisabled()
  await expect(page.getByText('2 sur 2 choisies')).toBeVisible()
  await page.getByRole('button', { name: 'Publier ces 2 annonces' }).click()

  const results = page.getByRole('status', { name: 'Résultat par annonce' }).getByRole('listitem')
  await expect(results).toHaveText([/Studio 2 à Akwa.*trop floue/, /Studio 4 à Akwa.*En ligne/])
  expect(asked).toEqual([drafts[0]!.id, drafts[2]!.id])
})

test('an agent chooses what stays online when a promotion ends, within the limit', async ({ page }) => {
  const world = { limit: null, listings: FOUR.map(one => ({ ...one })), end: { ...END } }
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page, world)
  const sent: unknown[] = []
  await page.route('**/api/agent/kept-listings', (route) => {
    const { listings } = route.request().postDataJSON() as { listings: string[] }
    sent.push(listings)
    world.end.kept_count = listings.length
    world.listings.forEach((one) => { one.is_kept = listings.includes(one.id) })
    return route.fulfill({ status: 204 })
  })
  await page.goto('/agent/annonces')
  await hydrated(page)
  await expect(page.getByRole('region', { name: '« Offre de lancement » se termine le 30 juin' })).toContainText('Vos 4 annonces restent en ligne jusqu’au 7 juillet.')
  await expect(page.getByText('À garder')).toHaveCount(0)
  await page.getByRole('link', { name: 'Choisir mes annonces' }).click()

  await expect(page.getByText('Le 8 juillet, votre compte passe à la formule gratuite : 2 annonces en ligne.')).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem')).toContainText(['14 enregistrements', '9 enregistrements · 6 visites', '9 enregistrements · 2 visites', '3 enregistrements'])
  const box = (n: number) => page.getByRole('checkbox', { name: `Studio ${n} à Akwa` })
  const save = page.getByRole('button', { name: 'Enregistrer mon choix' })
  await expect(save).toBeDisabled()
  await box(3).check()
  await box(4).check()
  await expect(page.getByText('2 sur 2 choisies')).toBeVisible()
  await expect(box(2)).toBeDisabled()
  await box(4).uncheck()
  await expect(box(2)).toBeEnabled()
  await box(2).check()
  await save.click()

  await expect(page).toHaveURL('/agent/annonces')
  await expect(page.getByText('Votre choix est enregistré.')).toBeVisible()
  expect(sent.map(ids => [...ids as string[]].sort())).toEqual([[FOUR[0]!.id, FOUR[1]!.id]])
  await expect(page.getByText('Ensuite, vous garderez les 2 que vous avez choisies.')).toBeVisible()
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: 'À garder' })).toHaveCount(2)
  await page.getByRole('link', { name: 'Changer mon choix' }).click()
  await expect(box(3)).toBeChecked()
  await expect(save).toBeDisabled()
})

test('a listing that went offline meanwhile leaves the choice, and the rest of it stays', async ({ page }) => {
  const world = { limit: null, listings: FOUR.map(one => ({ ...one })), end: END }
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page, world)
  await page.route('**/api/agent/kept-listings', async (route) => {
    const gone = world.listings.find(one => one.property.title.startsWith('Studio 3'))!
    gone.status = 'archived'
    await route.fulfill({ status: 422, json: { statusCode: 422, data: { code: 'LISTING_NOT_LIVE', message: 'English.' } } })
  })
  await page.goto('/agent/annonces/garder')
  await hydrated(page)
  await page.getByRole('checkbox', { name: 'Studio 3 à Akwa' }).check()
  await page.getByRole('checkbox', { name: 'Studio 2 à Akwa' }).check()
  await page.getByRole('button', { name: 'Enregistrer mon choix' }).click()

  await expect(page.getByRole('alert')).toContainText('Une de ces annonces n’est plus en ligne.')
  await expect(page.getByText('1 sur 2 choisie')).toBeVisible()
  await expect(page.getByRole('checkbox', { name: 'Studio 2 à Akwa' })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Studio 3 à Akwa' })).toHaveCount(0)
  await page.getByRole('link', { name: 'Tableau de bord' }).click()
  await confirm(page, 'Quitter sans enregistrer ?', 'Quitter')
  await expect(page).toHaveURL('/agent')
})

test('leaving an offer with unsaved changes asks first', async ({ page }) => {
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page)
  await page.goto(`/agent/annonces/${DRAFT.id}`)
  await hydrated(page)
  await page.getByLabel('Prix de vente').fill('45 000 000')
  await page.getByRole('link', { name: 'Tableau de bord' }).click()
  await confirm(page, 'Quitter sans enregistrer ?', 'Rester')
  await expect(page.getByLabel('Prix de vente')).toHaveValue('45 000 000')
  await page.getByRole('link', { name: 'Tableau de bord' }).click()
  await confirm(page, 'Quitter sans enregistrer ?', 'Quitter')
  await expect(page).toHaveURL('/agent')
})

test('the Back button does not lose a new offer without asking', async ({ page }) => {
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page)
  await page.goto('/agent/annonces/nouvelle')
  await hydrated(page)
  await page.getByRole('list', { name: 'Vos biens' }).getByRole('link').first().click()
  await page.getByLabel('Loyer par mois').fill('75 000')
  await page.goBack()
  await confirm(page, 'Quitter sans enregistrer ?', 'Rester')
  await expect(page.getByLabel('Loyer par mois')).toHaveValue('75 000')
  await page.goBack()
  await confirm(page, 'Quitter sans enregistrer ?', 'Quitter')
  await expect(page.getByRole('heading', { name: 'Quel bien proposez-vous ?' })).toBeVisible()
})

test('leaving during an upload with unsaved text asks about both, then leaves', async ({ page }) => {
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page)
  await page.route('**/photos', route => route.request().method() === 'POST' ? undefined : route.fallback())
  await page.goto(`/agent/biens/${DRAFT.property.id}`)
  await hydrated(page)
  await page.getByLabel('Titre').fill('Un autre titre')
  await pick(page, /Ajouter des photos/, image('lente.png', 5))
  await expect(page.getByText(/^Envoi \d+/)).toBeVisible()
  await page.getByRole('link', { name: 'Tableau de bord' }).click()
  for (let asked = 0; asked < 2; asked++) {
    await page.getByRole('alertdialog').getByRole('button', { name: 'Quitter', exact: true }).click()
  }
  await expect(page).toHaveURL('/agent')
})

const PREPARING = { required: 3, current: 3, processing: 1, to_fix: 0 }

test('a photo’s menu gains its choices when the photo becomes ready while it is open', async ({ page }) => {
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page)
  let ready = false
  await page.route('**/api/agent/properties/*/photos', async (route) => {
    await route.fulfill({ json: { data: PHOTOS.map(photo => ready && photo.problem === 'processing' ? { ...photo, problem: null } : photo), meta: { required: 3, current: 5, processing: ready ? 0 : 1, to_fix: 2 } } })
  })
  await page.goto(`/agent/biens/${PROPERTY_ID}`)
  await hydrated(page)
  await page.getByRole('button', { name: 'Actions sur la photo 5' }).click()
  await expect(page.getByRole('menuitem', { name: 'Supprimer' })).toBeVisible()
  await expect(page.getByRole('menuitem', { name: 'Mettre en photo principale' })).toHaveCount(0)
  ready = true
  await expect(page.getByRole('menuitem', { name: 'Mettre en photo principale' })).toBeVisible()
})

test('an offer waits for its photos by itself, asking only about them', async ({ page }) => {
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page)
  const asked: string[] = []
  let ready = false
  const summary = () => ready ? { ...PREPARING, processing: 0 } : PREPARING
  await page.route('**/api/agent/listings**', async (route) => {
    asked.push(route.request().url())
    await route.fallback()
  })
  await page.route(`**/api/agent/listings/${DRAFT.id}`, async (route) => {
    asked.push(route.request().url())
    await route.fulfill({ json: { data: { ...DRAFT, photos: summary() } } })
  })
  await page.route('**/api/agent/properties/*/photos', route => route.fulfill({ json: { data: [], meta: summary() } }))
  await page.goto(`/agent/annonces/${DRAFT.id}`)
  await expect(page.getByText('1 photo en préparation')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publier l’annonce' })).toBeDisabled()
  const before = asked.length
  ready = true
  await expect(page.getByText('3 photos, toutes bonnes')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Publier l’annonce' })).toBeEnabled()
  expect(asked).toHaveLength(before)
})

test('a late answer never puts the old price back', async ({ page }) => {
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page)
  let price = '100000.00'
  let asked = 0
  let release = () => {}
  const held = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/api/agent/properties/*/photos', route => route.fulfill({ json: { data: [], meta: PREPARING } }))
  await page.route(`**/api/agent/listings/${DRAFT.id}`, async (route) => {
    if (route.request().method() === 'PUT') {
      price = `${route.request().postDataJSON().price}.00`
      await route.fulfill({ status: 204 })
      return
    }
    const known = price
    if (++asked === 2) {
      await held
    }
    await route.fulfill({ json: { data: { ...DRAFT, price: known, photos: PREPARING } } })
  })
  await page.goto(`/agent/annonces/${DRAFT.id}`)
  await expect(page.getByLabel('Prix de vente')).toHaveValue(/^100\s000$/)
  await page.waitForRequest(request => /\/photos$/.test(request.url()) || request.url().endsWith(DRAFT.id))
  await page.getByLabel('Prix de vente').fill('90000')
  const saved = page.waitForResponse(response => response.request().method() === 'PUT')
  await page.getByRole('button', { name: 'Enregistrer le brouillon' }).click()
  await saved
  await page.waitForTimeout(500)
  release()
  await expect(page.getByText('Brouillon enregistré.')).toBeVisible()
  await page.waitForTimeout(500)
  expect(await page.getByLabel('Prix de vente').inputValue()).toMatch(/^90\s?000$/)
})

test('an agent whose documents are being checked is not asked to send them again', async ({ page }) => {
  await signInAs(page, { ...VERIFIED_AGENT, publishing: { enabled: false, status: 'awaiting_identity' } })
  await stubAgentArea(page, { identity: { status: 'pending', rejection_reason: null, cooldown_until: null, created_at: '2026-12-12T10:00:00Z' } })
  for (const path of ['/compte', '/agent', '/agent/republier', `/agent/annonces/${DRAFT.id}`]) {
    await page.goto(path)
    await expect(page.getByText(/en cours de vérification/).first(), path).toBeVisible()
    await expect(page.getByRole('link', { name: 'Vérifier mon identité' }), path).toHaveCount(0)
  }
})

test('a session closed elsewhere sends the agent to sign in, then back', async ({ page }) => {
  await signInAs(page, VERIFIED_AGENT)
  await stubAgentArea(page)
  await page.route('**/api/agent/listings/*/archive', route => route.fulfill({ status: 401, json: { statusCode: 401 } }))
  await page.goto('/agent/annonces')
  await hydrated(page)
  await page.getByRole('button', { name: /^Archiver/ }).click()
  await confirm(page, 'Archiver cette annonce ?', 'Archiver')
  await expect(page).toHaveURL('/connexion?retour=/agent/annonces')
})
