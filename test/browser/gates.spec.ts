import { expect, type Page, test } from '@playwright/test'
import { ASCII_APOSTROPHE, BANNED } from '../copy-rules'
import { EMPTY_SEARCH, firstRentListing, firstSaleListing, searchPath, stubMapStyle, uncapturedPinId } from './support'

/** The six breakpoints Phase A was reviewed at (spec success criterion 2), keyed by Tailwind name. */
const WIDTHS: Record<string, number> = { 'lt-sm': 375, sm: 640, md: 768, lg: 1024, xl: 1280, '2xl': 1536 }
const TRUST_RGB = 'rgb(15, 118, 110)'
const REVIEW = process.env.REVIEW_SCREENS === '1'

interface Screen {
  path: string
  /** Puts the page in the state to judge: opens the sheet, shows the map. Runs before every check. */
  act?: (page: Page, width: number) => Promise<void>
  /** Restricts the screen to the widths where its state exists. */
  only?: (width: number) => boolean
}

/** Below lg the "Filtres" button opens the sheet; from lg the chips do (the "Type" chip here). */
const openFilters = async (page: Page, width: number): Promise<void> => {
  await page.getByRole('button', width < WIDTHS.lg ? { name: /^Filtres/ } : { name: 'Type', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Filtres' })).toBeVisible()
}

/** The map is always there from xl; below it, it only exists after "Carte" is pressed. */
const showMap = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Carte' }).click()
  await expect(page.locator('.mappanel canvas')).toBeVisible()
}

const SCREENS: Record<string, Screen> = {
  home: { path: '/' },
  rent: { path: '/recherche?type=rent' },
  sale: { path: '/recherche?type=sale' },
  empty: { path: searchPath(EMPTY_SEARCH) },
  listing: { path: `/annonce/${firstRentListing.id}` },
  'listing-sale': { path: `/annonce/${firstSaleListing.id}` },
  filters: { path: '/recherche?type=rent', act: openFilters },
  'rent-map': { path: '/recherche?type=rent', act: showMap, only: width => width < WIDTHS.xl },
  'outside-demo': { path: `/annonce/${uncapturedPinId}` },
  'not-found': { path: '/nimporte-quoi' },
}

/** The review run shows the real map style; every other run is independent of the network. */
test.beforeEach(async ({ page }) => {
  if (!REVIEW) {
    await stubMapStyle(page)
  }
})

/** A policy violation is a finding: the enforced CSP must stay silent on every page. */
function watchCsp(page: Page): string[] {
  const violations: string[] = []
  page.on('console', (message) => {
    if (/content security policy|refused to (apply|load|execute|connect)/i.test(message.text())) {
      violations.push(message.text().slice(0, 200))
    }
  })
  return violations
}

async function open(page: Page, screen: Screen, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(screen.path)
  await page.waitForLoadState('networkidle')
  await screen.act?.(page, width)
}

for (const [name, screen] of Object.entries(SCREENS)) {
  for (const [breakpoint, width] of Object.entries(WIDTHS)) {
    if (screen.only && !screen.only(width)) {
      continue
    }
    test(`${name} holds at ${breakpoint} (${width}px)`, async ({ page }) => {
      const violations = watchCsp(page)
      await open(page, screen, width)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0)
      if (REVIEW) {
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(2000)
        await page.screenshot({ path: `review-screens/${name}-${breakpoint}.png`, fullPage: true })
      }
      expect(violations, 'CSP violations').toEqual([])
    })
  }

  // A phone and a desktop: some copy only exists in one of them (the listing's mobile price bar).
  for (const width of [WIDTHS['lt-sm'], WIDTHS.xl].filter(width => screen.only?.(width) ?? true)) {
    test(`${name} at ${width}px: French copy, no money-custody language, one main, trust colour reserved`, async ({ page }) => {
      await open(page, screen, width)
      await expect(page.locator('main')).toHaveCount(1)
      const text = await page.locator('body').innerText()
      for (const term of BANNED) {
        expect(text.toLowerCase(), term).not.toContain(term)
      }
      expect(text.match(ASCII_APOSTROPHE) ?? [], 'ASCII apostrophes').toEqual([])
      if (name === 'sale' || name === 'listing-sale') {
        expect(text).not.toContain('/mois')
      }
      const misuse = await page.evaluate(trust => [...document.querySelectorAll<HTMLElement>('body *')]
        .filter((element) => {
          const style = getComputedStyle(element)
          return [style.color, style.backgroundColor, style.borderTopColor].includes(trust)
        })
        .filter(element => element.closest('.score, .badge-trust') === null)
        .map(element => element.outerHTML.slice(0, 120)), TRUST_RGB)
      expect(misuse).toEqual([])
    })
  }

  test(`${name}: every touch target is at least 44 px on a phone`, async ({ page }) => {
    await open(page, screen, WIDTHS['lt-sm'])
    /**
     * Map pins (.pin) and links inside running text (p a) are exempt: they are not tap-sized by design.
     * A visually hidden radio is tapped through its label, so the label is what is measured.
     */
    const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('a, button, select, input, [role="button"]')]
      .filter(element => !element.matches('.pin, p a, input[type="hidden"]'))
      .filter((element) => {
        const box = element.getBoundingClientRect()
        const style = getComputedStyle(element)
        return box.width > 0 && box.height > 0 && style.visibility !== 'hidden'
      })
      .map(element => ({ element, box: ((element.matches('.visually-hidden') ? (element as HTMLInputElement).labels?.[0] : undefined) ?? element).getBoundingClientRect() }))
      .filter(({ box }) => box.width < 43.99 || box.height < 43.99)
      .map(({ element, box }) => `${element.tagName.toLowerCase()}.${element.className} "${(element.textContent ?? '').trim().slice(0, 30)}" ${Math.round(box.width)}x${Math.round(box.height)}`))
    expect(small, 'targets under 44 x 44').toEqual([])
  })
}
