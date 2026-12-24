import { spawn } from 'node:child_process'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { fetch, setup, useTestContext } from '@nuxt/test-utils/e2e'
import { useProductionEnv } from './production-env'

/*
 * The account session, on the built server (spec §3). Its server is a
 * production build, which refuses to start without a session secret and the
 * site's own origin, so both are set before setup() spawns it.
 */
const PORT = 3124
const SITE_ORIGIN = useProductionEnv(PORT)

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

    expect([403, 415]).not.toContain(signIn.status)
    expect(read.status).toBe(200)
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
