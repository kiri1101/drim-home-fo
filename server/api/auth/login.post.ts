export default defineEventHandler(async (event) => {
  const form = pickFields(await readBody(event), ['email', 'password'])
  const { token, data } = await laravel<AuthAnswer>(event, '/auth/login', {
    method: 'POST',
    body: { ...form, device_name: deviceNameFrom(event.context.visitor.userAgent) },
  })
  return { account: await startAccountSession(event, token, data) }
})
