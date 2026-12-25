export default defineEventHandler(async (event) => {
  await laravel(event, `/media/${uuidParam(event)}/primary`, { method: 'POST', account: true })
  return sendNoContent(event)
})
