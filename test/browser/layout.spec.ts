import { expect, test } from './support'

/**
 * The listing grid's column count, one per width (fo#47). The breakpoints are
 * `max-width: N.98px` steps on purpose: browsers compare media-query lengths at
 * limited precision, and at exactly 768 px Chromium counts `width <= 767.99px`
 * as true, so a `.99` edge would let two rules match. Each pair below sits on
 * either side of an edge.
 */
const COLUMNS: [width: number, columns: string][] = [
  [639, '2'], [640, '3'],
  [767, '3'], [768, '4'],
  [1023, '4'], [1024, '5'],
]

test('the listing grid has exactly one column count at every width', async ({ page }) => {
  for (const [width, columns] of COLUMNS) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/')
    const count = await page.evaluate(() => getComputedStyle(document.querySelector('.masonry')!).columnCount)
    expect(count, `columns at ${width}px`).toBe(columns)
  }
})
