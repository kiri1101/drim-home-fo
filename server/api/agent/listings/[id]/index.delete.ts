export default defineEventHandler(async (event) => {
  await laravel(event, `/listings/${uuidParam(event)}`, { method: 'DELETE', account: true })
  return sendNoContent(event)
})
