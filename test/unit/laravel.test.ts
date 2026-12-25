import type { H3Event } from 'h3'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { laravel } from '../../server/utils/laravel'
import * as upstream from '../../server/utils/upstream'

const TOKEN = '7|abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMN'
const PASSWORD = 'un mot de passe'

const upstreamFetch = vi.fn()
const accountToken = vi.fn()
const endAccountSession = vi.fn()
const event = {
  context: { visitor: { deviceId: 'device-1', ip: '203.0.113.9', userAgent: 'Firefox', acceptLanguage: 'fr' } },
  node: { res: { setHeader: vi.fn() } },
} as unknown as H3Event

const refusal = (status: number, data = {}) => Object.assign(new Error('refused'), { response: new Response(null, { status }), data })
const sent = () => upstreamFetch.mock.calls[0]![1] as { method: string, body?: unknown, headers: Record<string, string> }

beforeEach(() => {
  vi.resetAllMocks()
  upstreamFetch.mockResolvedValue({ data: 'ok' })
  accountToken.mockResolvedValue(TOKEN)
  for (const [name, value] of Object.entries({ ...upstream, $fetch: upstreamFetch, accountToken, endAccountSession, useRuntimeConfig: () => ({ apiBase: 'http://laravel.test', apiTimeoutMs: 1000 }) })) {
    vi.stubGlobal(name, value)
  }
})

describe('laravel()', () => {
  it('reads without the token, even for a signed-in visitor', async () => {
    await laravel(event, '/listings', { query: 'type=rent' })

    expect(upstreamFetch.mock.calls[0]![0]).toBe('http://laravel.test/api/v1/listings?type=rent')
    expect(sent().method).toBe('GET')
    expect(sent().headers).not.toHaveProperty('Authorization')
    expect(sent().headers).toMatchObject({ 'X-Device-Id': 'device-1', 'X-Forwarded-For': '203.0.113.9' })
  })

  it('sends an account action with its method, its body and the token', async () => {
    await laravel(event, '/profile', { method: 'PATCH', body: { first_name: 'Aïcha' }, account: true })

    expect(sent()).toMatchObject({ method: 'PATCH', retry: 0, body: { first_name: 'Aïcha' }, headers: { 'Authorization': `Bearer ${TOKEN}`, 'X-Device-Id': 'device-1' } })
  })

  it('sends a file form as it is, with its own time limit', async () => {
    const form = new FormData()
    await laravel(event, '/verification', { method: 'POST', body: form, account: true, timeoutMs: 60_000 })

    expect(sent()).toMatchObject({ body: form, timeout: 60_000 })
  })

  it('keeps the usual time limit for everything else, and reads JSON', async () => {
    await laravel(event, '/listings/1', { method: 'PUT', body: { price: 1 }, account: true })

    expect(sent()).toMatchObject({ method: 'PUT', timeout: 1000 })
    expect(sent()).toMatchObject({ responseType: 'json' })
  })

  it('reads a private photo as bytes', async () => {
    await laravel(event, '/media/1/preview', { account: true, bytes: true })

    expect(sent()).toMatchObject({ responseType: 'arrayBuffer' })
  })

  it('answers 401 for a signed-out visitor without calling Laravel', async () => {
    accountToken.mockResolvedValue(null)

    await expect(laravel(event, '/auth/me', { account: true })).rejects.toMatchObject({ statusCode: 401 })
    expect(upstreamFetch).not.toHaveBeenCalled()
  })

  it('ends the session before the error when Laravel refuses the token', async () => {
    upstreamFetch.mockRejectedValue(refusal(401))

    await expect(laravel(event, '/auth/me', { account: true })).rejects.toMatchObject({ statusCode: 401 })
    expect(endAccountSession).toHaveBeenCalledExactlyOnceWith(event)
  })

  it.each([403, 422, 429, 500])('keeps the session when an account action gets a %i', async (status) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    upstreamFetch.mockRejectedValue(refusal(status))

    await expect(laravel(event, '/auth/me', { account: true })).rejects.toBeInstanceOf(Error)
    expect(upstreamFetch).toHaveBeenCalledOnce()
    expect(endAccountSession).not.toHaveBeenCalled()
  })

  it('ends the session when Laravel says the account is suspended', async () => {
    upstreamFetch.mockRejectedValue(refusal(403, { code: 'ACCOUNT_SUSPENDED' }))

    await expect(laravel(event, '/auth/me', { account: true })).rejects.toMatchObject({ statusCode: 403, data: { code: 'ACCOUNT_SUSPENDED' } })
    expect(endAccountSession).toHaveBeenCalledExactlyOnceWith(event)
  })

  it('sends a token it was handed, and leaves the session of the browser alone', async () => {
    upstreamFetch.mockRejectedValue(refusal(403, { code: 'ACCOUNT_SUSPENDED' }))

    await expect(laravel(event, '/auth/me', { token: '8|nouveau' })).rejects.toMatchObject({ statusCode: 403 })
    expect(sent().headers.Authorization).toBe('Bearer 8|nouveau')
    expect(endAccountSession).not.toHaveBeenCalled()
  })

  it('keeps the session when a call that sent no token gets a 401', async () => {
    upstreamFetch.mockRejectedValue(refusal(401))

    await expect(laravel(event, '/auth/login', { method: 'POST', body: {} })).rejects.toMatchObject({ statusCode: 401 })
    expect(endAccountSession).not.toHaveBeenCalled()
  })

  it('logs the method of a failed action, never its body or the token', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    upstreamFetch.mockRejectedValue(refusal(500))

    await expect(laravel(event, '/auth/password', { method: 'POST', body: { password: PASSWORD }, account: true })).rejects.toMatchObject({ statusCode: 502 })
    expect(log).toHaveBeenCalledOnce()
    expect(log.mock.calls[0]).toEqual([expect.stringMatching(/^\[laravel\] POST \/auth\/password 500 \d+ms$/)])
  })
})
