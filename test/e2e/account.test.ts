import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sealSession, unsealSession, type H3Event } from 'h3'
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest'
import { fetch, setup, useTestContext } from '@nuxt/test-utils/e2e'
import type { AccountSnapshot, SessionEntry, UserPayload } from '../../shared/types/account'
import type { LocationNode } from '../../shared/types/api'
import { neighbourhoods } from '../../shared/utils/search-query'
import { followMailedLink, linksMailedTo } from '../mailpit'
import { makePhoto } from '../images'
import type { OwnListingPage, OwnPhotos } from '../../shared/types/agent'
import { useProductionEnv } from './production-env'
import { startUpstreamProxy } from './upstream-proxy'

/*
 * The account session, on the built server (spec §3). Its server is a
 * production build, which refuses to start without a session secret and the
 * site's own origin, so both are set before setup() spawns it.
 */
const PORT = 3124
const SITE_ORIGIN = useProductionEnv(PORT)
const LARAVEL = process.env.NUXT_API_BASE ?? 'http://localhost:8000'
const upstream = await startUpstreamProxy(LARAVEL)
process.env.NUXT_API_BASE = upstream.url

const SESSION = '__Host-drym_session'
const PASSWORD = 'motdepasse-e2e-2026'
const THIRTY_DAYS_MS = 2_592_000_000
const SANCTUM_TOKEN = /\d+\|\w{40,}/

interface Answer { account: AccountSnapshot, referralDropped?: boolean, user?: UserPayload }

const newRenter = () => ({ role: 'renter', first_name: 'Aïcha', last_name: 'Test', email: `client-e2e-${randomUUID()}@example.test`, country_iso_code: 'CM', password: PASSWORD, password_confirmation: PASSWORD })

const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0'

function act(path: string, body?: unknown, cookie = '', userAgent = 'e2e', method = 'POST'): Promise<Response> {
  return fetch(path, { method, headers: { 'origin': SITE_ORIGIN, 'content-type': 'application/json', cookie, 'user-agent': userAgent }, body: JSON.stringify(body ?? {}) })
}

const sessionCookie = (response: Response): string | undefined => response.headers.getSetCookie().find(cookie => cookie.startsWith(`${SESSION}=`))
const cookieOf = (response: Response): string => sessionCookie(response)!.split(';')[0]!
const whoAmI = (cookie: string): Promise<Response> => fetch('/api/auth/account', { headers: { cookie } })
const askLaravel = (path: string, authorization: string, method = 'GET'): Promise<Response> =>
  globalThis.fetch(`${LARAVEL}/api/v1${path}`, { method, headers: { Accept: 'application/json', Authorization: authorization } })
const lastSent = (path: string) => upstream.seen(`/api/v1${path}`).at(-1)!

async function signedUp(): Promise<{ email: string, cookie: string, authorization: string }> {
  const renter = newRenter()
  const cookie = cookieOf(await act('/api/auth/register', renter))
  await whoAmI(cookie)
  return { email: renter.email, cookie, authorization: lastSent('/auth/me').headers.authorization! }
}

const sealConfig = () => ({ name: SESSION, password: process.env.NUXT_SESSION_PASSWORD!, maxAge: THIRTY_DAYS_MS / 1000 })

async function sealed(data: unknown, createdAt = Date.now()): Promise<string> {
  const session = { id: randomUUID(), createdAt, data }
  return `${SESSION}=${await sealSession({ context: { sessions: { [SESSION]: session } } } as unknown as H3Event, sealConfig())}`
}

async function accountIn(response: Response): Promise<AccountSnapshot> {
  const seal = decodeURIComponent(cookieOf(response).slice(SESSION.length + 1))
  return (await unsealSession({} as H3Event, sealConfig(), seal)).data!.account as AccountSnapshot
}

const withStaleSnapshot = (authorization: string): Promise<string> =>
  sealed({ token: authorization.replace('Bearer ', ''), account: { firstName: 'Ancien', role: 'renter', emailConfirmed: true, publishing: null } })

interface Exit { code: number | null, timedOut: boolean, stderr: string }

/**
 * Starts the server setup() built, with `env` changed, and reports how it
 * ended. A server that is still running after 10 s is stopped: `timedOut` then
 * says it started, which these tests count as a failure.
 */
function startBuiltServer(env: Record<string, string | undefined>): Promise<Exit> {
  const entry = resolve(useTestContext().nuxt!.options.nitro.output!.dir!, 'server/index.mjs')
  const child = spawn(process.execPath, [entry], {
    env: Object.fromEntries(Object.entries({ ...process.env, PORT: '3129', ...env }).filter(([, value]) => value !== undefined)),
  })
  let stderr = ''
  child.stderr.on('data', (chunk: Buffer) => {
    stderr += chunk.toString()
  })
  return new Promise((resolveExit) => {
    const timer = setTimeout(() => {
      child.kill()
      resolveExit({ code: null, timedOut: true, stderr })
    }, 10_000)
    child.on('exit', (code) => {
      clearTimeout(timer)
      resolveExit({ code, timedOut: false, stderr })
    })
  })
}

describe('the account session', async () => {
  await setup({ rootDir: fileURLToPath(new URL('../..', import.meta.url)), server: true, port: PORT })
  afterEach(() => upstream.reset())
  afterAll(() => upstream.close())

  it('reads a tampered session cookie as signed out', async () => {
    const response = await fetch('/', { headers: { cookie: '__Host-drym_session=garbage' } })

    expect(response.status).toBe(200)
    expect(await response.text()).toContain('Se connecter')
    // Rendering reads the session and never writes one, not even to replace a bad seal.
    expect(response.headers.get('set-cookie') ?? '').not.toContain('__Host-drym_session')
  })

  it.each([
    ['from another site', { 'origin': 'https://evil.example', 'content-type': 'application/json' }, 403],
    ['from another site without an Origin', { 'sec-fetch-site': 'cross-site', 'content-type': 'application/json' }, 403],
    ['as a plain form', { 'origin': SITE_ORIGIN, 'content-type': 'application/x-www-form-urlencoded' }, 415],
  ])('refuses a sign-in sent %s, with an empty body', async (_how, headers, status) => {
    const response = await fetch('/api/auth/login', { method: 'POST', headers, body: '{}' })

    expect(response.status).toBe(status)
    expect(await response.text()).toBe('')
  })

  it('refuses another site that spells /api/ with an encoded letter, which still reaches the routes', async () => {
    const evil = { 'origin': 'https://evil.example', 'content-type': 'application/json' }

    expect((await fetch('/%61pi/property-types')).status).toBe(200)
    expect((await fetch('/%61pi/auth/login', { method: 'POST', headers: evil, body: '{}' })).status).toBe(403)
  })

  it('lets a same-origin JSON sign-in through to the routes, and a read from anywhere', async () => {
    const signIn = await fetch('/api/auth/login', { method: 'POST', headers: { 'origin': SITE_ORIGIN, 'content-type': 'application/json' }, body: '{}' })
    const read = await fetch('/api/property-types', { headers: { origin: 'https://evil.example' } })

    expect(signIn.status).toBe(422)
    expect(read.status).toBe(200)
  })

  it('signs up a renter, sets an HttpOnly session and never sends the token', async () => {
    const response = await act('/api/auth/register', newRenter())
    const body = await response.text()

    expect(response.status).toBe(201)
    expect(JSON.parse(body)).toEqual({ account: { firstName: 'Aïcha', role: 'renter', emailConfirmed: false, publishing: null }, referralDropped: false })
    expect(body).not.toMatch(SANCTUM_TOKEN)
    const cookie = sessionCookie(response)!
    expect(cookie.split('; ').slice(1).filter(part => !part.startsWith('Expires=')).sort()).toEqual(['HttpOnly', 'Path=/', 'SameSite=Lax', 'Secure'])
    const expires = Date.parse(/Expires=([^;]+)/.exec(cookie)![1]!)
    expect(Math.abs(expires - Date.now() - THIRTY_DAYS_MS)).toBeLessThan(60_000)
    expect(decodeURIComponent(cookie)).not.toMatch(SANCTUM_TOKEN)
  })

  it('forwards only the fields of the form, and names the device itself', async () => {
    const renter = newRenter()
    await act('/api/auth/register', { ...renter, is_admin: true, agency_name: 'Pas une agence', device_name: 'Choisi par le visiteur' })

    const { role, ...form } = renter
    expect(role).toBe('renter')
    expect(JSON.parse(lastSent('/auth/register').body)).toEqual({ ...form, device_name: 'Navigateur' })
  })

  it('signs up an agent with their agency and neighbourhood', async () => {
    const tree = await (await globalThis.fetch(`${LARAVEL}/api/v1/locations/tree`)).json() as { data: LocationNode[] }
    const response = await act('/api/auth/register', { ...newRenter(), role: 'agent', agency_name: 'Agence e2e', zone_coverage: [neighbourhoods(tree.data)[0]!.id] })

    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ account: { firstName: 'Aïcha', role: 'agent', emailConfirmed: false, publishing: 'awaiting_identity' }, referralDropped: false })
  })

  it.each([undefined, 'admin'])('refuses a sign-up for the role %s without asking Laravel', async (role) => {
    expect((await act('/api/auth/register', { ...newRenter(), role })).status).toBe(400)
    expect(upstream.seen('/api/v1/auth/register')).toEqual([])
  })

  it('creates the account without an unknown referral code', async () => {
    const response = await act('/api/auth/register', { ...newRenter(), referral_code: 'ZZZZZZZZ' })

    expect(response.status).toBe(201)
    expect((await response.json() as Answer).referralDropped).toBe(true)
    expect(upstream.seen('/api/v1/auth/register')).toHaveLength(2)
  })

  it('signs in and the account route then knows who it is, without the token', async () => {
    const { email } = await signedUp()
    const signIn = await act('/api/auth/login', { email, password: PASSWORD })
    const signInBody = await signIn.text()
    const account = await whoAmI(cookieOf(signIn))
    const accountBody = await account.text()

    expect(signIn.status).toBe(200)
    expect(JSON.parse(signInBody)).toEqual({ account: { firstName: 'Aïcha', role: 'renter', emailConfirmed: false, publishing: null } })
    expect(account.status).toBe(200)
    const { user } = JSON.parse(accountBody) as Answer
    expect(user!.email).toBe(email)
    expect(Object.keys(user!).filter(key => ['trust', 'social_provider', 'created_at'].includes(key))).toEqual([])
    expect(signInBody + accountBody).not.toMatch(SANCTUM_TOKEN)
  })

  it('gives a new sign-in its full 30 days, even over an old session', async () => {
    const { email } = await signedUp()
    const old = await sealed({ token: 'old', account: {} }, Date.now() - THIRTY_DAYS_MS + 86_400_000)
    const signIn = await act('/api/auth/login', { email, password: PASSWORD }, old)

    const expires = Date.parse(/Expires=([^;]+)/.exec(sessionCookie(signIn)!)![1]!)
    expect(Math.abs(expires - Date.now() - THIRTY_DAYS_MS)).toBeLessThan(60_000)
    expect((await whoAmI(cookieOf(signIn))).status).toBe(200)
  })

  it('answers a wrong password with Laravel\'s French message, and starts no session', async () => {
    const { email } = await signedUp()
    const response = await act('/api/auth/login', { email, password: 'pas-le-bon' })

    expect(response.status).toBe(422)
    expect((await response.json() as { data: { errors: Record<string, string[]> } }).data.errors.email).toEqual(['Ces identifiants ne correspondent à aucun compte.'])
    expect(sessionCookie(response)).toBeUndefined()
  })

  it('refuses a suspended account at sign-in, and starts no session', async () => {
    const { email } = await signedUp()
    upstream.fail('/api/v1/auth/me', 'suspended')
    const response = await act('/api/auth/login', { email, password: PASSWORD })

    expect(response.status).toBe(403)
    expect((await response.json() as { data: { code: string } }).data.code).toBe('ACCOUNT_SUSPENDED')
    expect(sessionCookie(response)).toBeUndefined()
  })

  it('still signs in when only the check for a suspension fails', async () => {
    const { email } = await signedUp()
    upstream.fail('/api/v1/auth/me', 'error-500')
    const response = await act('/api/auth/login', { email, password: PASSWORD })

    expect(response.status).toBe(200)
    expect(sessionCookie(response)).toBeDefined()
  })

  it('ends the session of an account suspended since', async () => {
    const { cookie } = await signedUp()
    upstream.fail('/api/v1/auth/me', 'suspended')
    const response = await whoAmI(cookie)

    expect(response.status).toBe(403)
    expect(sessionCookie(response)).toMatch(/=; Max-Age=0;/)
  })

  it('signs out, and Laravel no longer accepts the token', async () => {
    const { cookie, authorization } = await signedUp()
    expect((await askLaravel('/auth/me', authorization)).status).toBe(200)
    const response = await act('/api/auth/logout', undefined, cookie)

    expect(await response.json()).toEqual({ sessionLeftOpen: false })
    expect(sessionCookie(response)).toMatch(/=; Max-Age=0;/)
    expect((await askLaravel('/auth/me', authorization)).status).toBe(401)
  })

  it.each(['error-500', 'throttled', 'reset'] as const)('signs out of this browser when Laravel fails with %s, and says the session is left open', async (failure) => {
    const { cookie, authorization } = await signedUp()
    upstream.fail('/api/v1/auth/logout', failure)
    const response = await act('/api/auth/logout', undefined, cookie)

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ sessionLeftOpen: true })
    expect(sessionCookie(response)).toMatch(/=; Max-Age=0;/)
    expect((await askLaravel('/auth/me', authorization)).status).toBe(200)
  })

  it('leaves nothing open when Laravel had already ended the session or suspended the account', async () => {
    const ended = await signedUp()
    await askLaravel('/auth/logout-everywhere', ended.authorization, 'POST')
    expect(await (await act('/api/auth/logout', undefined, ended.cookie)).json()).toEqual({ sessionLeftOpen: false })

    const { cookie } = await signedUp()
    upstream.fail('/api/v1/auth/logout', 'suspended')
    expect(await (await act('/api/auth/logout', undefined, cookie)).json()).toEqual({ sessionLeftOpen: false })
  })

  it('signs out everywhere, and says so only when Laravel did it', async () => {
    const { email, cookie, authorization } = await signedUp()
    const other = cookieOf(await act('/api/auth/login', { email, password: PASSWORD }, '', FIREFOX))
    expect(JSON.parse(lastSent('/auth/login').body)).toMatchObject({ device_name: 'Firefox · Windows' })
    expect((await whoAmI(other)).status).toBe(200)
    upstream.fail('/api/v1/auth/logout-everywhere', 'error-500')
    const failed = await act('/api/auth/logout-everywhere', undefined, cookie)
    upstream.reset()

    expect(failed.status).toBe(502)
    expect(sessionCookie(failed)).toBeUndefined()

    const response = await act('/api/auth/logout-everywhere', undefined, cookie)

    expect(response.status).toBe(204)
    expect(sessionCookie(response)).toMatch(/=; Max-Age=0;/)
    expect((await askLaravel('/auth/me', authorization)).status).toBe(401)
    expect((await whoAmI(other)).status).toBe(401)
  })

  it('ends the session when Laravel stops accepting the token', async () => {
    const { cookie, authorization } = await signedUp()
    await askLaravel('/auth/logout-everywhere', authorization, 'POST')
    const response = await whoAmI(cookie)

    expect(response.status).toBe(401)
    expect(sessionCookie(response)).toMatch(/=; Max-Age=0;/)
  })

  it('answers "forgot password" the same for an unknown address', async () => {
    const { email } = await signedUp()
    const known = await act('/api/auth/password/forgot', { email, role: 'admin' })
    expect(JSON.parse(lastSent('/auth/password/forgot').body)).toEqual({ email })
    const unknown = await act('/api/auth/password/forgot', { email: `inconnu-${randomUUID()}@example.test` })

    expect([known.status, await known.text()]).toEqual([204, ''])
    expect([unknown.status, await unknown.text()]).toEqual([204, ''])
  })

  it('refuses a password reset link that is no longer valid, by its code', async () => {
    const { email } = await signedUp()
    const form = { token: 'perime', email, password: PASSWORD, password_confirmation: PASSWORD }
    const response = await act('/api/auth/password/reset', { ...form, role: 'admin' })

    expect(response.status).toBe(422)
    expect((await response.json() as { data: { code: string } }).data.code).toBe('INVALID_RESET_TOKEN')
    expect(JSON.parse(lastSent('/auth/password/reset').body)).toEqual(form)
  })

  it('sends no referrer from the password reset page, whose address holds a secret', async () => {
    for (const path of ['/nouveau-mot-de-passe', '/nouveau-mot-de-passe/']) {
      const { headers } = await fetch(`${path}?token=x&email=y`)
      expect(headers.get('referrer-policy'), path).toBe('no-referrer')
      expect(headers.get('x-frame-options'), path).toBe('DENY')
      expect(headers.get('content-security-policy'), path).toContain("frame-ancestors 'none'")
    }
  })

  it('keeps the default referrer policy elsewhere', async () => {
    expect((await fetch('/connexion')).headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin')
  })

  it('changes the email and the snapshot follows', async () => {
    const { authorization } = await signedUp()
    const pending = `client-e2e-${randomUUID()}@example.test`
    const response = await act('/api/auth/email/change', { email: pending, password: PASSWORD, role: 'admin' }, await withStaleSnapshot(authorization))

    expect(response.status).toBe(200)
    expect(JSON.parse(lastSent('/auth/email/change').body)).toEqual({ email: pending, password: PASSWORD })
    const { account, user } = await response.json() as Answer
    expect(user!.pending_email).toBe(pending)
    expect(account).toEqual({ firstName: 'Aïcha', role: 'renter', emailConfirmed: false, publishing: null })
    expect(await accountIn(response)).toEqual(account)
  })

  it('reports an email change as done even when the account can\'t be read again', async () => {
    const { cookie, authorization } = await signedUp()
    const pending = `client-e2e-${randomUUID()}@example.test`
    upstream.fail('/api/v1/auth/me', 'error-500')
    const response = await act('/api/auth/email/change', { email: pending, password: PASSWORD }, cookie)

    expect(response.status).toBe(204)
    expect(sessionCookie(response)).toBeUndefined()
    const { data } = await (await askLaravel('/auth/me', authorization)).json() as { data: UserPayload }
    expect(data.pending_email).toBe(pending)
  })

  it('refuses an email change with the wrong password, and leaves the session as it was', async () => {
    const { cookie } = await signedUp()
    const response = await act('/api/auth/email/change', { email: 'autre@example.test', password: 'pas-le-bon' }, cookie)

    expect(response.status).toBe(422)
    expect(Object.keys((await response.json() as { data: { errors: object } }).data.errors)).toEqual(['password'])
    expect(sessionCookie(response)).toBeUndefined()
  })

  it('sends the confirmation link again, and says whether the address is confirmed', async () => {
    const { authorization } = await signedUp()
    const response = await act('/api/auth/email/resend', undefined, await withStaleSnapshot(authorization))

    expect(response.status).toBe(200)
    expect(upstream.seen('/api/v1/auth/email/resend')).toHaveLength(1)
    expect((await response.json() as Answer).account.emailConfirmed).toBe(false)
  })

  it('lists the signed-in devices, and closes one of them', async () => {
    const { email, cookie } = await signedUp()
    const other = cookieOf(await act('/api/auth/login', { email, password: PASSWORD }, '', FIREFOX))
    const list = async () => (await (await fetch('/api/auth/sessions', { headers: { cookie } })).json() as { sessions: SessionEntry[] }).sessions
    const sessions = await list()

    expect(sessions.map(({ name, is_current }) => ({ name, is_current })).sort((a, b) => a.name.localeCompare(b.name)))
      .toEqual([{ name: 'Firefox · Windows', is_current: false }, { name: 'Navigateur', is_current: true }])
    expect(Object.keys(sessions[0]!).sort()).toEqual(['id', 'is_current', 'last_used_at', 'name'])

    const closed = await act(`/api/auth/sessions/${sessions.find(session => !session.is_current)!.id}`, undefined, cookie, 'e2e', 'DELETE')

    expect(closed.status).toBe(204)
    expect((await whoAmI(other)).status).toBe(401)
    expect((await list()).map(session => session.is_current)).toEqual([true])
  })

  it('never closes a session of another account', async () => {
    const mine = await signedUp()
    const theirs = await signedUp()
    const id = /Bearer (?:\w*_)?(\d+)\|/.exec(theirs.authorization)![1]!

    expect((await act(`/api/auth/sessions/${id}`, undefined, mine.cookie, 'e2e', 'DELETE')).status).toBe(404)
    expect((await whoAmI(theirs.cookie)).status).toBe(200)
  })

  it.each(['abc', '1%2F..%2F..%2Flogout', '99999999999999999999999'])('answers 404 for the session %s without asking Laravel', async (id) => {
    const { cookie } = await signedUp()
    upstream.reset()

    expect((await act(`/api/auth/sessions/${id}`, undefined, cookie, 'e2e', 'DELETE')).status).toBe(404)
    expect(upstream.count()).toBe(0)
  })

  it('sends only the profile fields it knows, and passes on why Laravel refused', async () => {
    const { cookie } = await signedUp()
    const profile = { first_name: 'Autre', last_name: 'Nom', phone: '699000002', agency_name: 'Agence e2e', zone_coverage: [], zone_proposals: ['Bastos'] }
    const response = await act('/api/auth/profile', { ...profile, email: 'autre@example.test', phone_verified_at: '2026-01-01', publishing_enabled_at: '2026-01-01' }, cookie, 'e2e', 'PATCH')

    expect(response.status).toBe(403)
    expect((await response.json() as { data: { code: string } }).data.code).toBe('EMAIL_VERIFICATION_REQUIRED')
    expect(JSON.parse(lastSent('/profile').body)).toEqual(profile)
  })

  it.each([
    ['GET', '/api/auth/sessions'], ['DELETE', '/api/auth/sessions/1'], ['PATCH', '/api/auth/profile'],
    ['POST', '/api/auth/email/change'], ['POST', '/api/auth/email/resend'],
  ])('refuses %s %s to a signed-out visitor without asking Laravel', async (method, path) => {
    const response = method === 'GET' ? await fetch(path) : await act(path, undefined, '', 'e2e', method)

    expect(response.status).toBe(401)
    expect(upstream.count()).toBe(0)
  })

  it('gives a rendered page the account, never the token', async () => {
    const { cookie, authorization } = await signedUp()
    const mine = await (await fetch('/', { headers: { cookie } })).text()

    expect(authorization).toMatch(SANCTUM_TOKEN)
    expect(mine).toContain('Aïcha')
    expect(mine).not.toContain(authorization.replace('Bearer ', ''))
    expect(mine).not.toMatch(SANCTUM_TOKEN)
    expect(await (await fetch('/')).text()).not.toContain('Aïcha')
  })

  it('keeps every personal answer out of shared caches, and leaves public ones alone', async () => {
    const { cookie } = await signedUp()
    const html = await fetch('/', { headers: { cookie } })
    const script = /\/_nuxt\/[^"]+\.js/.exec(await html.clone().text())![0]
    const personal = [html, await whoAmI(cookie), await whoAmI(''), await act('/api/auth/login', { email: 'x' }), await act('/api/auth/logout', undefined, cookie), await fetch('/api/listings?type=rent', { headers: { cookie } })]
    const open = [await fetch('/'), await fetch(script, { headers: { cookie } })]

    expect(personal.map(response => response.headers.get('cache-control'))).toEqual(personal.map(() => 'private, no-store'))
    expect(open.map(response => response.headers.get('cache-control') ?? '')).not.toContainEqual(expect.stringContaining('no-store'))
  })

  it('refuses to start in production without a session secret', async () => {
    const exit = await startBuiltServer({ NUXT_SESSION_PASSWORD: '' })

    expect(exit.timedOut).toBe(false)
    expect(exit.code).not.toBe(0)
    expect(exit.stderr).toContain('NUXT_SESSION_PASSWORD')
  })

  it('refuses to start in production on a site address that no browser sends as an origin', async () => {
    const exit = await startBuiltServer({ NUXT_SITE_ORIGIN: 'https://drymhome.test/' })

    expect(exit.timedOut).toBe(false)
    expect(exit.code).not.toBe(0)
    expect(exit.stderr).toContain('NUXT_SITE_ORIGIN')
  })

  it('refuses to start in production on the development site origin', async () => {
    // Unset, so nuxt.config's default applies: the origin `npm run dev` serves.
    const exit = await startBuiltServer({ NUXT_SITE_ORIGIN: undefined })

    expect(exit.timedOut).toBe(false)
    expect(exit.code).not.toBe(0)
    expect(exit.stderr).toContain('NUXT_SITE_ORIGIN')
  })

  describe('the agent area', { timeout: 180_000 }, () => {
    const NOBODY = '00000000-0000-4000-8000-000000000000'

    async function confirmedAgent(): Promise<string> {
      const agent = { ...newRenter(), role: 'agent', agency_name: 'Agence Test', zone_coverage: [(await reference()).location_id] }
      const cookie = cookieOf(await act('/api/auth/register', agent))
      let link: string | undefined
      await vi.waitFor(async () => {
        link = (await linksMailedTo(agent.email)).find(found => found.includes('/auth/email/verify/'))
        expect(link).toBeDefined()
      }, { timeout: 10_000, interval: 250 })
      await followMailedLink(link!)
      return cookie
    }

    async function reference(): Promise<{ property_type_id: string, location_id: string }> {
      const types = await (await fetch('/api/property-types')).json() as { data: { id: string }[] }
      const tree = await (await fetch('/api/locations/tree')).json() as { data: LocationNode[] }
      return { property_type_id: types.data[0]!.id, location_id: neighbourhoods(tree.data)[0]!.id }
    }

    async function newProperty(cookie: string): Promise<string> {
      const answer = await act('/api/agent/properties', { title: 'Studio de test', ...await reference() }, cookie)
      expect(answer.status).toBe(201)
      return (await answer.json() as { data: { id: string } }).data.id
    }

    function sendFiles(path: string, files: Record<string, Blob | string>, cookie: string, headers: Record<string, string> = { origin: SITE_ORIGIN }): Promise<Response> {
      const body = new FormData()
      for (const [name, value] of Object.entries(files)) {
        body.append(name, value)
      }
      return fetch(path, { method: 'POST', headers: { ...headers, cookie }, body })
    }

    const photo = (seed: number): Blob => new File([new Uint8Array(makePhoto(seed))], `photo-${seed}.png`, { type: 'image/png' })
    const padded = (seed: number, megabytes: number): Blob => new File([new Uint8Array(makePhoto(seed)), new Uint8Array(megabytes * 1024 * 1024)], `photo-${seed}.png`, { type: 'image/png' })
    const photosOf = async (property: string, cookie: string): Promise<OwnPhotos> =>
      await (await fetch(`/api/agent/properties/${property}/photos`, { headers: { cookie } })).json() as OwnPhotos

    it('takes a photo from its owner, shows it to them alone, and lets only them delete it', async () => {
      const [owner, stranger] = await Promise.all([confirmedAgent(), confirmedAgent()])
      const property = await newProperty(owner)
      const path = `/api/agent/properties/${property}/photos`

      expect((await sendFiles(path, { 'files[]': photo(1) }, stranger)).status).toBe(403)
      expect((await sendFiles(path, { 'files[]': photo(1) }, owner)).status).toBe(204)
      await vi.waitFor(async () => expect((await photosOf(property, owner)).meta.processing).toBe(0), { timeout: 15_000, interval: 250 })
      const { data, meta } = await photosOf(property, owner)
      expect(meta).toMatchObject({ current: 1, processing: 0, to_fix: 0 })
      const preview = `/api/agent/photos/${data[0]!.id}/preview`

      const seen = await fetch(preview, { headers: { cookie: owner } })
      expect(seen.status).toBe(200)
      expect(seen.headers.get('content-type')).toBe('image/webp')
      expect(seen.headers.get('cache-control')).toBe('private, no-cache')
      const kept = { 'if-none-match': seen.headers.get('etag') ?? '' }
      expect((await fetch(preview, { headers: { cookie: owner, ...kept } })).status).toBe(304)
      expect((await fetch(preview, { headers: { cookie: stranger, ...kept } })).status).toBe(403)
      expect((await fetch(preview, { headers: kept })).status).toBe(401)
      expect(Buffer.from(await seen.arrayBuffer()).subarray(8, 12).toString()).toBe('WEBP')
      expect((await fetch(preview, { headers: { cookie: stranger } })).status).toBe(403)
      expect((await fetch(preview)).status).toBe(401)

      expect((await act(`/api/agent/photos/${data[0]!.id}`, {}, stranger, 'e2e', 'DELETE')).status).toBe(403)
      expect((await photosOf(property, owner)).meta.current).toBe(1)
      expect((await act(`/api/agent/photos/${data[0]!.id}`, {}, owner, 'e2e', 'DELETE')).status).toBe(204)
      expect((await photosOf(property, owner)).meta.current).toBe(0)
    })

    it('takes files as large as the screens promise', async () => {
      const cookie = await confirmedAgent()
      const property = await newProperty(cookie)
      const documents = { document_type: 'cni', document_number: `G${Date.now()}`, document_file: padded(6, 4.5), document_back_file: padded(7, 4.5), selfie_file: padded(8, 4.5) }

      expect((await sendFiles(`/api/agent/properties/${property}/photos`, { 'files[]': padded(9, 19.5) }, cookie)).status).toBe(204)
      expect((await photosOf(property, cookie)).meta.current).toBe(1)
      expect((await sendFiles('/api/identity', documents, cookie)).status).toBe(201)
    })

    it('stops an upload before Laravel when it is signed out, from elsewhere, or too large', async () => {
      const cookie = await confirmedAgent()
      const property = await newProperty(cookie)
      const path = `/api/agent/properties/${property}/photos`
      const small = { 'files[]': photo(2) }
      const large = { 'files[]': padded(2, 21.1) }

      expect((await sendFiles(path, small, '')).status).toBe(401)
      expect((await sendFiles(path, { 'files[]': padded(2, 21.1) }, '')).status).toBe(401)
      expect((await sendFiles(path, small, cookie, { origin: 'https://evil.example' })).status).toBe(403)
      expect((await sendFiles(path, small, cookie, {})).status).toBe(403)
      expect((await sendFiles(path, large, cookie).catch(() => ({ status: 413 }))).status).toBe(413)
      expect(upstream.seen(`/api/v1/properties/${property}/media`)).toHaveLength(0)
      expect((await sendFiles(path, small, cookie)).status).toBe(204)
      expect(upstream.seen(`/api/v1/properties/${property}/media`)).toHaveLength(1)
    })

    it('sends identity documents on, answers with the status only, and refuses a second set', async () => {
      const cookie = await confirmedAgent()
      const documents = { document_type: 'cni', document_number: `T${Date.now()}`, document_file: photo(3), document_back_file: photo(4), selfie_file: photo(5), status: 'approved' }

      expect(await (await fetch('/api/identity', { headers: { cookie } })).json()).toEqual({ check: null })
      const { document_back_file: _left, ...withoutBack } = documents
      expect((await (await sendFiles('/api/identity', withoutBack, cookie)).json() as { data: { errors: object } }).data.errors).toHaveProperty('document_back_file')

      const sent = await sendFiles('/api/identity', documents, cookie)
      expect(sent.status).toBe(201)
      expect(await sent.json()).toEqual({ check: { status: 'pending', rejection_reason: null, cooldown_until: null, created_at: expect.any(String) } })
      expect(lastSent('/verification').body).not.toContain('name="status"')
      expect((await (await sendFiles('/api/identity', documents, cookie)).json() as { data: { code: string } }).data.code).toBe('VERIFICATION_PENDING')
    })

    it('keeps a draft with its owner, and only passes on the actions it knows', async () => {
      const [owner, stranger] = await Promise.all([confirmedAgent(), confirmedAgent()])
      const property_id = await newProperty(owner)
      const offer = { property_id, type: 'rent', price: 95000, visit_fee: 0, status: 'active' }
      expect((await act('/api/agent/listings', offer, stranger)).status).toBe(422)
      const { id } = await (await act('/api/agent/listings', offer, owner)).json() as { id: string }
      const read = (cookie: string) => fetch(`/api/agent/listings/${id}`, { headers: { cookie } })

      expect((await (await read(owner)).json() as { data: { status: string } }).data.status).toBe('draft')
      expect((await read(stranger)).status).toBe(403)
      expect((await act(`/api/agent/listings/${id}`, { price: 1 }, stranger, 'e2e', 'PUT')).status).toBe(403)
      expect((await act(`/api/agent/listings/${id}`, { price: 90000 }, owner, 'e2e', 'PUT')).status).toBe(204)
      expect((await act(`/api/agent/listings/${id}/destroy`, {}, owner)).status).toBe(404)
      expect(upstream.seen(`/api/v1/listings/${id}/destroy`)).toHaveLength(0)
      expect((await act(`/api/agent/listings/${id}/publish`, {}, owner)).status).toBe(403)

      const page = await (await fetch('/api/agent/listings?status=draft&status=archived&per_page=1', { headers: { cookie: owner } })).json() as OwnListingPage
      expect(page.data.map(listing => [listing.id, listing.price])).toEqual([[id, '90000.00']])
      expect(page.meta.counts).toMatchObject({ draft: 1, active: 0 })
      expect((await act(`/api/agent/listings/${id}/archive`, {}, owner)).status).toBe(204)
      expect((await act(`/api/agent/listings/${id}`, {}, owner, 'e2e', 'DELETE')).status).toBe(204)
      expect((await read(owner)).status).toBe(404)
      expect((await act(`/api/agent/listings/${NOBODY}/archive`, {}, owner)).status).toBe(404)
    })

    it('passes the choice of listings on for a signed-in agent only, and nothing else', async () => {
      const cookie = await confirmedAgent()
      const keep = (body: object, who: string, origin = SITE_ORIGIN) => fetch('/api/agent/kept-listings', { method: 'PUT', headers: { origin, 'content-type': 'application/json', 'cookie': who }, body: JSON.stringify(body) })
      const path = '/api/v1/my-listings/kept'

      expect((await keep({ listings: [] }, '')).status).toBe(401)
      expect((await keep({ listings: [] }, cookie, 'https://ailleurs.example')).status).toBe(403)
      expect(upstream.seen(path)).toHaveLength(0)
      expect((await keep({ listings: [], agent: 'x' }, cookie)).status).toBe(204)
      expect(JSON.parse(upstream.seen(path)[0]!.body)).toEqual({ listings: [] })
      const refused = await keep({ listings: [NOBODY] }, cookie)
      expect(refused.status).toBe(422)
      expect((await refused.json() as { data: { code: string } }).data.code).toBe('LISTING_NOT_LIVE')
    })
  })
})
