const RENTER_FIELDS = ['first_name', 'last_name', 'email', 'phone', 'country_iso_code', 'password', 'password_confirmation', 'referral_code']
const AGENT_FIELDS = [...RENTER_FIELDS, 'agency_name', 'zone_coverage', 'zone_proposals']

export default defineEventHandler(async (event) => {
  const sent = await readBody<unknown>(event)
  const { role } = pickFields(sent, ['role'])
  if (role !== 'renter' && role !== 'agent') {
    throw createError({ statusCode: 400, statusMessage: 'Unknown role' })
  }

  const path = role === 'agent' ? '/auth/register/agent' : '/auth/register'
  const form = { ...pickFields(sent, role === 'agent' ? AGENT_FIELDS : RENTER_FIELDS), device_name: deviceNameFrom(event.context.visitor.userAgent) }
  const register = (body: Record<string, unknown>): Promise<AuthAnswer> => laravel<AuthAnswer>(event, path, { method: 'POST', body })

  let referralDropped = false
  const { token, data } = await register(form).catch((error: unknown) => {
    if (!refusedOnlyFor(error, 'referral_code')) {
      throw error
    }
    referralDropped = true
    return register({ ...form, referral_code: undefined })
  })

  setResponseStatus(event, 201)
  return { account: await startAccountSession(event, token, data), referralDropped }
})
