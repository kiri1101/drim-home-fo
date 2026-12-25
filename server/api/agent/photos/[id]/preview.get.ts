export default defineEventHandler(async (event) => {
  const id = uuidParam(event)
  const image = await laravel<ArrayBuffer>(event, `/media/${id}/preview`, { account: true, bytes: true })
  const etag = `"${id}"`
  setResponseHeaders(event, { 'Content-Type': 'image/webp', 'Cache-Control': 'private, no-cache', 'ETag': etag, 'X-Content-Type-Options': 'nosniff' })
  if (getHeader(event, 'if-none-match') === etag) {
    setResponseStatus(event, 304)
    return null
  }
  return new Uint8Array(image)
})
