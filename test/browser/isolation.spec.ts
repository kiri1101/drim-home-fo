import { expect, MAP_ORIGIN, MAP_STYLE_URL, test } from './support'

// `REVIEW_SCREENS=1` bypasses the fixture's routes, so there is nothing to prove.
test.skip(process.env.REVIEW_SCREENS === '1', 'The look review loads the real map style')

test('the map style is answered by the local stub', async ({ page }) => {
  await page.goto('/')
  const style = await page.evaluate(async (url) => {
    const response = await fetch(url)
    return await response.json() as { version: number, layers: { id: string }[] }
  }, MAP_STYLE_URL)
  expect(style.version).toBe(8)
  expect(style.layers.map(layer => layer.id)).toContain('paper')
})

test('any other request to the map origin is refused and recorded', async ({ page, mapRequests }) => {
  await page.goto('/')
  const probe = `${MAP_ORIGIN}/planet/probe`
  const refused = await page.evaluate(url => fetch(url).then(() => false, () => true), probe)
  expect(refused).toBe(true)
  expect(mapRequests).toContain(probe)
  // The refusal is what this test proves, so the teardown assertion must not fail it for that.
  mapRequests.length = 0
})
