import type { Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { ASCII_APOSTROPHE, BANNED } from '../copy-rules'
import { collectCspViolations, EMPTY_SEARCH, expect, firstRentListing, firstSaleListing, hydrated, searchPath, test } from './support'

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

/** The search pages have no inline links, so their menu button is there at every width. */
const openMenu = async (page: Page): Promise<void> => {
  await page.getByRole('button', { name: 'Ouvrir le menu', exact: true }).click()
  const menu = page.getByRole('dialog', { name: 'Menu', exact: true })
  await expect(menu).toBeVisible()
  // It slides in: judge it once Vue has removed the enter-transition classes, not mid-slide.
  await expect(menu).not.toHaveClass(/p-drawer-enter/)
}

const pickNeighbourhoods = async (page: Page): Promise<void> => {
  const picker = page.getByRole('combobox', { name: 'Vos quartiers', exact: true })
  await picker.pressSequentially('akwa')
  await page.getByRole('option', { name: 'Akwa', exact: true }).last().click()
  await page.getByRole('button', { name: 'Mon quartier n’est pas dans la liste' }).click()
  await page.getByLabel('Nom de votre quartier').fill('Un quartier au nom vraiment très long pour un téléphone')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await picker.pressSequentially('ndo')
  await expect(page.getByRole('option', { name: 'Ndogbong', exact: true })).toBeVisible()
}

const askForLink = async (page: Page): Promise<void> => {
  await page.getByLabel('Adresse e-mail').fill(`personne-${randomUUID()}@example.test`)
  await page.getByRole('button', { name: 'Envoyer le lien' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Si un compte existe' })).toBeVisible()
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
  'menu': { path: '/recherche?type=rent', act: openMenu },
  'not-found': { path: '/nimporte-quoi' },
  'connexion': { path: '/connexion' },
  'mot-de-passe-oublie': { path: '/mot-de-passe-oublie', act: askForLink },
  'nouveau-mot-de-passe': { path: '/nouveau-mot-de-passe?token=perime&email=une.adresse.vraiment.tres.longue.pour.un.telephone@example.test' },
  'lien-incomplet': { path: '/nouveau-mot-de-passe' },
  'email-confirme': { path: '/email-confirme?status=success' },
  'email-invalide': { path: '/email-confirme?status=invalid' },
  'email-modifie': { path: '/email-modifie?status=success' },
  'inscription': { path: '/inscription' },
  'inscription-agent': { path: '/inscription?role=agent', act: pickNeighbourhoods },
}

/**
 * What the page-level scrollWidth cannot see: a fixed, teleported dialog scrolls on its own.
 * 1. No visible control crosses the viewport edge. Exempt: map pins (.pin), which the map clips by design,
 *    and controls inside a container that scrolls horizontally on purpose (overflow-x auto or scroll
 *    whose content is wider than its box), such as a chip rail.
 * 2. An open dialog (visually hidden labels are 1 px boxes by design and are skipped), and every descendant that clips or scrolls, holds its content.
 */
async function containmentFindings(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const label = (element: Element, detail: string): string => `${element.tagName.toLowerCase()}.${element.className} "${(element.textContent ?? '').trim().slice(0, 30)}" ${detail}`
    const scrollsOnPurpose = (element: Element): boolean => {
      for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
        const { overflowX } = getComputedStyle(parent)
        if ((overflowX === 'auto' || overflowX === 'scroll') && parent.scrollWidth > parent.clientWidth && parent.closest('[role="dialog"]') === null) {
          return true
        }
      }
      return false
    }
    const findings: string[] = []
    for (const element of document.querySelectorAll('a, button, input, select, textarea, [role="button"]')) {
      const box = element.getBoundingClientRect()
      if (box.width === 0 || box.height === 0 || getComputedStyle(element).visibility === 'hidden' || element.matches('.pin, .visually-hidden') || scrollsOnPurpose(element)) {
        continue
      }
      if (box.left < 0 || box.right > window.innerWidth + 1) {
        findings.push(label(element, `crosses the viewport: left ${Math.round(box.left)}, right ${Math.round(box.right)} of ${window.innerWidth}`))
      }
      const form = element.closest('form')?.getBoundingClientRect()
      if (form !== undefined && (box.left < form.left - 1 || box.right > form.right + 1)) {
        findings.push(label(element, `leaves its form: left ${Math.round(box.left)}, right ${Math.round(box.right)} of ${Math.round(form.left)} to ${Math.round(form.right)}`))
      }
      if (element.matches('button, a') && getComputedStyle(element).display !== 'inline' && element.scrollWidth > element.clientWidth + 1) {
        findings.push(label(element, `cuts its text: ${element.scrollWidth}px in ${element.clientWidth}px`))
      }
    }
    for (const dialog of document.querySelectorAll('[role="dialog"]')) {
      for (const element of [dialog, ...dialog.querySelectorAll('*')]) {
        if (!element.matches('.visually-hidden') && (element === dialog || getComputedStyle(element).overflowX !== 'visible') && element.scrollWidth > element.clientWidth + 1) {
          findings.push(label(element, `holds ${element.scrollWidth}px in a ${element.clientWidth}px box`))
        }
      }
    }
    return findings
  })
}

async function open(page: Page, screen: Screen, width: number): Promise<void> {
  await page.setViewportSize({ width, height: 900 })
  await page.goto(screen.path)
  await page.waitForLoadState('networkidle')
  if (screen.act) {
    await hydrated(page)
    await screen.act(page, width)
  }
}

for (const [name, screen] of Object.entries(SCREENS)) {
  for (const [breakpoint, width] of Object.entries(WIDTHS)) {
    if (screen.only && !screen.only(width)) {
      continue
    }
    test(`${name} holds at ${breakpoint} (${width}px)`, async ({ page }) => {
      const violations = await collectCspViolations(page)
      await open(page, screen, width)
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
      expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(0)
      expect(await containmentFindings(page), 'controls outside the viewport, dialogs wider than their box').toEqual([])
      if (REVIEW) {
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(2000)
        await page.screenshot({ path: `review-screens/${name}-${breakpoint}.png`, fullPage: !['filters', 'menu'].includes(name) })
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
        expect(text).not.toContain('par mois')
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

  // Below lg every control is a touch target (fo#44): a phone and a tablet.
  for (const width of [WIDTHS['lt-sm'], WIDTHS.md].filter(width => screen.only?.(width) ?? true)) {
    test(`${name}: every touch target is at least 44 px at ${width}px`, async ({ page }) => {
      await open(page, screen, width)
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
}
