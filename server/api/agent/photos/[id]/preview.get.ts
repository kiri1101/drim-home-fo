export default defineEventHandler(async (event) => {
  const image = await laravel<ArrayBuffer>(event, `/media/${uuidParam(event)}/preview`, { account: true, bytes: true })
  setResponseHeaders(event, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=3600', 'X-Content-Type-Options': 'nosniff' })
  return new Uint8Array(image)
})
