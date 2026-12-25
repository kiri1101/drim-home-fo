export default defineEventHandler(async (event) => {
  const form = pickFields(await readBody(event), ['email', 'password'])
  const { token, data } = await laravel<AuthAnswer>(event, '/auth/login', {
    method: 'POST',
    body: { ...form, device_name: deviceNameFrom(event.context.visitor.userAgent) },
  })
  await laravel(event, '/auth/me', { token }).catch((error: { statusCode?: number }) => {
    if (error.statusCode === 403) {
      throw error
    }
  })
  return { account: await startAccountSession(event, token, data) }
})
