export default defineEventHandler(async (event) => {
  await laravel(event, `/media/${uuidParam(event)}`, { method: 'DELETE', account: true })
  return sendNoContent(event)
})
