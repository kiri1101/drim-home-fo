import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { ACCOUNT_FILE } from './snapshot'
import { collectCspViolations, EMPTY_SEARCH, expect, firstRentListing, hydrated, MEDIA_ORIGIN, searchPath, test } from './support'

const RESET_PAGE = '/nouveau-mot-de-passe?token=x&email=y@example.test'
const PAGES = ['/', '/recherche?type=rent', searchPath(EMPTY_SEARCH), `/annonce/${firstRentListing.id}`, '/connexion', '/inscription?role=agent', '/mot-de-passe-oublie', RESET_PAGE, '/email-confirme?status=success', '/email-modifie?status=success', '/annonce/pas-un-identifiant']

const statusOf = (path: string): number => (path === '/annonce/pas-un-identifiant' ? 404 : 200)

test('every page, the error page included, sends the security headers', async ({ request, playwright, baseURL }) => {
  const signedIn = await playwright.request.newContext({ baseURL, storageState: fileURLToPath(ACCOUNT_FILE) })
  for (const path of [...PAGES, '/compte']) {
    const response = await (path === '/compte' ? signedIn : request).get(path)
    expect(response.status(), path).toBe(statusOf(path))
    expect(new URL(response.url()).pathname, path).toBe(new URL(path, baseURL).pathname)
    const headers = response.headers()
    expect(headers['x-content-type-options'], path).toBe('nosniff')
    expect(headers['referrer-policy'], path).toBe(path === RESET_PAGE ? 'no-referrer' : 'strict-origin-when-cross-origin')
    expect(headers['x-frame-options'], path).toBe('DENY')
    expect(headers['strict-transport-security'], path).toContain('max-age=31536000')
    const csp = headers['content-security-policy']
    expect(csp, path).toContain("frame-ancestors 'none'")
    expect(csp, path).toMatch(/script-src 'self' 'strict-dynamic' 'nonce-[^']+'/)
    expect(csp, path).not.toMatch(/script-src[^;]*'unsafe-inline'/)
    expect(csp, path).toMatch(/connect-src 'self' https:\/\/tiles\.openfreemap\.org(;|$)/)
    // Anchored like its siblings: a broad source added after the origin (https:, *) must fail the gate.
    expect(csp, path).toMatch(new RegExp(`img-src 'self' data: blob: ${MEDIA_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(;|$)`))
    expect(csp, path).toMatch(/worker-src 'self'(;|$)/)
    expect(csp, path).toMatch(/child-src 'self'(;|$)/)
    expect(headers['content-security-policy-report-only'], path).toBeUndefined()
  }
  await signedIn.dispose()
})

test('no response opens itself to other origins', async ({ request }) => {
  for (const path of ['/', '/api/property-types']) {
    expect((await request.get(path)).headers()['access-control-allow-origin'], path).toBeUndefined()
  }
})

test('text that looks like markup is not rejected', async ({ request }) => {
  const response = await request.get('/recherche?type=rent&note=%3Cscript%3Ealert(1)%3C%2Fscript%3E')
  expect(response.status()).toBe(200)
})

test('every response carries its own nonce, on the scripts of that response', async ({ request }) => {
  const nonceOf = (csp: string): string => /'nonce-([^']+)'/.exec(csp)?.[1] ?? ''
  const first = await request.get('/')
  const second = await request.get('/')
  const nonce = nonceOf(first.headers()['content-security-policy'] ?? '')
  expect(nonce).not.toBe('')
  expect(nonceOf(second.headers()['content-security-policy'] ?? '')).not.toBe(nonce)
  const tags = (await first.text()).split('<script').slice(1).map(tag => tag.slice(0, tag.indexOf('>')))
  expect(tags.some(tag => tag.includes(`nonce="${nonce}"`))).toBe(true)
})

test('the console stays in the shipped client code', () => {
  const dir = new URL('../../.output/public/_nuxt/', import.meta.url)
  const bundles = readdirSync(dir).filter(file => file.endsWith('.js'))
  expect(bundles.some(file => readFileSync(new URL(file, dir), 'utf8').includes('console.error'))).toBe(true)
})

test('a JSON route is not sniffable', async ({ request }) => {
  const response = await request.get('/api/property-types')
  expect(response.status()).toBe(200)
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
})

test('no page violates the policy when used, the map and the dialogs included', async ({ page }) => {
  const violations = await collectCspViolations(page)
  for (const path of PAGES) {
    expect((await page.goto(path))?.status(), path).toBe(statusOf(path))
    await page.waitForLoadState('networkidle')
  }

  await page.setViewportSize({ width: 1280, height: 900 })
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await expect(page.locator('.pin').first()).toBeVisible()
  await page.getByRole('button', { name: 'Chambres', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Filtres' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: 'Filtres' })).toBeHidden()

  await page.setViewportSize({ width: 375, height: 800 })
  await page.goto('/recherche?type=rent')
  await hydrated(page)
  await page.getByRole('button', { name: 'Carte' }).click()
  await expect(page.locator('.mappanel canvas')).toBeVisible()

  await page.goto(`/annonce/${firstRentListing.id}`)
  await hydrated(page)
  await page.getByRole('button', { name: /^Voir les \d+ photos$/ }).click()
  await expect(page.getByRole('dialog', { name: /^Photos — / })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: /^Photos — / })).toBeHidden()

  expect(violations).toEqual([])
})

test('the map’s worker starts and runs under the enforced policy', async ({ page }) => {
  const violations = await collectCspViolations(page)
  await page.setViewportSize({ width: 1280, height: 900 })
  const worker = page.waitForEvent('worker', candidate => candidate.url().includes('maplibre-gl-worker'))
  await page.goto('/recherche?type=rent')
  await expect.poll(async () => (await worker).evaluate(() => 'worker' in self)).toBe(true)
  expect(violations).toEqual([])
})
