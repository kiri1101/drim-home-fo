const ACTIONS = ['publish', 'conclude', 'archive']

export default defineEventHandler(async (event) => {
  const action = getRouterParam(event, 'action') ?? ''
  if (!ACTIONS.includes(action)) {
    throw createError({ statusCode: 404, statusMessage: 'Unknown action' })
  }
  await laravel(event, `/listings/${uuidParam(event)}/${action}`, { method: 'POST', account: true })
  return sendNoContent(event)
})
