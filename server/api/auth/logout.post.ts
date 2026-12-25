export default defineEventHandler(async (event) => {
  const sessionLeftOpen = await laravel(event, '/auth/logout', { method: 'POST', account: true })
    .then(() => false, (error: { statusCode?: number }) => error.statusCode !== 401 && error.statusCode !== 403)
  await endAccountSession(event)
  return { sessionLeftOpen }
})
