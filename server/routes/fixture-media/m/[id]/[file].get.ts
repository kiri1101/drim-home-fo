/**
 * Phase B stand-in for media bytes, which the seeded backend never had. Every
 * variant URL in the fixtures is rewritten to this route (server/utils/fixtures.ts)
 * and answered with a paper-toned SVG in the mockup's `.photo` treatment —
 * varied per photo so a feed of placeholders still reads as separate images.
 */
const PAPER_TONES: ReadonlyArray<readonly [string, string]> = [
  ['#EFE9E0', '#E2D9CC'],
  ['#EDE6DC', '#DDD3C5'],
  ['#F1EBE3', '#E6DED2'],
  ['#EAE3D8', '#D9CFC1'],
]

export default defineEventHandler((event) => {
  const id = getRouterParam(event, 'id')
  if (!isUuid(id)) {
    throw createError({ statusCode: 404 })
  }
  const [from, to] = PAPER_TONES[Number.parseInt(id.slice(0, 2), 16) % PAPER_TONES.length]!
  setResponseHeaders(event, { 'Content-Type': 'image/svg+xml; charset=utf-8', 'Cache-Control': 'public, max-age=86400' })
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice">`
    + `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs>`
    + `<rect width="400" height="300" fill="url(#g)"/>`
    + `<path d="M170 172 L200 142 L230 172 V202 H170 Z" fill="none" stroke="#C9BFB2" stroke-width="4" stroke-linejoin="round"/>`
    + `</svg>`
})
