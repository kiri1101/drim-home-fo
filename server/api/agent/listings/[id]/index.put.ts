export default defineEventHandler(async (event) => {
  await laravel(event, `/listings/${uuidParam(event)}`, { method: 'PUT', body: pickFields(await readBody(event), LISTING_FIELDS), account: true })
  return sendNoContent(event)
})
