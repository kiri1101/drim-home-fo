import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { sealSession, type H3Event } from 'h3'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { fetch, setup, useTestContext } from '@nuxt/test-utils/e2e'
import type { AccountSnapshot, UserPayload } from '../../shared/types/account'
import type { LocationNode } from '../../shared/types/api'
import { neighbourhoods } from '../../shared/utils/search-query'
import { useProductionEnv } from './production-env'
import { startUpstreamProxy } from './upstream-proxy'

/*
 * The account session, on the built server (spec §3). Its server is a
 * production build, which refuses to start without a session secret and the
 * site's own origin, so both are set before setup() spawns it.
 */
const PORT = 3124
const SITE_ORIGIN = useProductionEnv(PORT)
const LARAVEL = process.env.NUXT_API_BASE ?? 'http://drim-home.test'
const upstream = await startUpstreamProxy(LARAVEL)
process.env.NUXT_API_BASE = upstream.url

const SESSION = '__Host-drym_session'
const PASSWORD = 'motdepasse-e2e-2026'
const THIRTY_DAYS_MS = 2_592_000_000
const SANCTUM_TOKEN = /\d+\|[A-Za-z0-9]{40}/

interface Answer { account: AccountSnapshot, referralDropped?: boolean, user?: UserPayload }

const newRenter = () => ({ role: 'renter', first_name: 'Aïcha', last_name: 'Test', email: `client-e2e-${randomUUID()}@example.test`, country_iso_code: 'CM', password: PASSWORD, password_confirmation: PASSWORD })

const FIREFOX = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:132.0) Gecko/20100101 Firefox/132.0'

function act(path: string, body?: unknown, cookie = '', userAgent = 'e2e'): Promise<Response> {
  return fetch(path, { method: 'POST', headers: { 'origin': SITE_ORIGIN, 'content-type': 'application/json', cookie, 'user-agent': userAgent }, body: JSON.stringify(body ?? {}) })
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
    const old = { id: randomUUID(), createdAt: Date.now() - THIRTY_DAYS_MS + 86_400_000, data: { token: 'old', account: {} } }
    const sealed = await sealSession({ context: { sessions: { [SESSION]: old } } } as unknown as H3Event, { name: SESSION, password: process.env.NUXT_SESSION_PASSWORD!, maxAge: THIRTY_DAYS_MS / 1000 })
    const signIn = await act('/api/auth/login', { email, password: PASSWORD }, `${SESSION}=${sealed}`)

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

  it('signs out, and Laravel no longer accepts the token', async () => {
    const { cookie, authorization } = await signedUp()
    expect((await askLaravel('/auth/me', authorization)).status).toBe(200)
    const response = await act('/api/auth/logout', undefined, cookie)

    expect(response.status).toBe(204)
    expect(sessionCookie(response)).toMatch(/=; Max-Age=0;/)
    expect((await askLaravel('/auth/me', authorization)).status).toBe(401)
  })

  it('signs out of this browser even when Laravel fails', async () => {
    const { cookie } = await signedUp()
    upstream.fail('/api/v1/auth/logout', 'error-500')
    const response = await act('/api/auth/logout', undefined, cookie)

    expect(response.status).toBe(204)
    expect(sessionCookie(response)).toMatch(/=; Max-Age=0;/)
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
})
