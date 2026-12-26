export default defineEventHandler(async (event) => {
  await laravel(event, '/my-listings/kept', { method: 'PUT', body: pickFields(await readBody(event), ['listings']), account: true })
  return sendNoContent(event)
})
