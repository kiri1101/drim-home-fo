import { expect, test, type Page } from '@playwright/test'
import { EMPTY_SEARCH, firstRentListing, hydrated, searchPath, stubMapStyle } from './support'

const PAGES = ['/', '/recherche?type=rent', searchPath(EMPTY_SEARCH), `/annonce/${firstRentListing.id}`, '/annonce/pas-un-identifiant']

test('every page, the error page included, sends the security headers', async ({ request }) => {
  for (const path of PAGES) {
    const headers = (await request.get(path)).headers()
    expect(headers['x-content-type-options'], path).toBe('nosniff')
    expect(headers['referrer-policy'], path).toBe('strict-origin-when-cross-origin')
    expect(headers['x-frame-options'], path).toBe('DENY')
    expect(headers['strict-transport-security'], path).toContain('max-age=31536000')
    const csp = headers['content-security-policy']
    expect(csp, path).toContain("frame-ancestors 'none'")
    expect(csp, path).toMatch(/script-src 'self' 'strict-dynamic' 'nonce-[^']+'/)
    expect(csp, path).not.toMatch(/script-src[^;]*'unsafe-inline'/)
    expect(csp, path).toMatch(/connect-src 'self' https:\/\/tiles\.openfreemap\.org(;|$)/)
    expect(csp, path).toMatch(/img-src 'self' data: blob:(;|$)/)
    expect(csp, path).toMatch(/worker-src 'self'(;|$)/)
    expect(csp, path).toMatch(/child-src 'self'(;|$)/)
    expect(headers['content-security-policy-report-only'], path).toBeUndefined()
  }
})

test('a JSON route is not sniffable', async ({ request }) => {
  const response = await request.get('/api/property-types')
  expect(response.status()).toBe(200)
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
})

/** Records every CSP violation, from the browser's own event and from its console. */
async function collectViolations(page: Page): Promise<string[]> {
  const violations: string[] = []
  page.on('console', (message) => {
    if (/CSP-VIOLATION|Content Security Policy|Refused to/i.test(message.text())) {
      violations.push(message.text())
    }
  })
  await page.addInitScript(() => document.addEventListener('securitypolicyviolation', (event) => {
    console.error(`CSP-VIOLATION ${event.violatedDirective} ${event.blockedURI}`)
  }))
  return violations
}

test('no page violates the policy when used, the map and the dialogs included', async ({ page }) => {
  const violations = await collectViolations(page)
  await stubMapStyle(page)

  for (const path of PAGES) {
    await page.goto(path)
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
  const violations = await collectViolations(page)
  await stubMapStyle(page)
  await page.setViewportSize({ width: 1280, height: 900 })
  const worker = page.waitForEvent('worker', candidate => candidate.url().includes('maplibre-gl-worker'))
  await page.goto('/recherche?type=rent')
  await expect.poll(async () => (await worker).evaluate(() => 'worker' in self)).toBe(true)
  expect(violations).toEqual([])
})
