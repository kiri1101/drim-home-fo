import { createServer, request as httpRequest, type IncomingHttpHeaders } from 'node:http'
import { request as httpsRequest } from 'node:https'
import type { AddressInfo } from 'node:net'

/** The ways a path can be made to fail, as Laravel or the link can fail. */
export type Failure = 'error-500' | 'html-500' | 'throttled' | 'throttled-bare' | 'suspended' | 'reset' | 'hang'

export interface SeenRequest { url: string, headers: IncomingHttpHeaders, body: string }

/**
 * A stand-in for Laravel's address that forwards to the real one. The suite
 * then runs against live data while it watches what the Nuxt server sends,
 * and can make a chosen path fail the ways Laravel can.
 */
export interface UpstreamProxy {
  url: string
  /** Every request that reached this proxy for a path (without its query), oldest first. */
  seen: (path: string) => SeenRequest[]
  count: () => number
  fail: (path: string, failure: Failure) => void
  reset: () => void
  close: () => Promise<void>
}

const ANSWERS: Partial<Record<Failure, { status: number, headers: Record<string, string>, body: string }>> = {
  'error-500': { status: 500, headers: { 'content-type': 'application/json' }, body: '{"message":"Server Error"}' },
  'html-500': { status: 500, headers: { 'content-type': 'text/html' }, body: '<html><body>Whoops</body></html>' },
  'throttled': { status: 429, headers: { 'content-type': 'application/json', 'retry-after': '17' }, body: '{"message":"Too Many Attempts."}' },
  'suspended': { status: 403, headers: { 'content-type': 'application/json' }, body: '{"message":"Your account has been suspended.","code":"ACCOUNT_SUSPENDED"}' },
  'throttled-bare': { status: 429, headers: { 'content-type': 'application/json' }, body: '{"message":"Too Many Attempts."}' },
}

export async function startUpstreamProxy(target: string): Promise<UpstreamProxy> {
  const upstream = new URL(target)
  const send = upstream.protocol === 'https:' ? httpsRequest : httpRequest
  const log = new Map<string, SeenRequest[]>()
  const failures = new Map<string, Failure>()

  const server = createServer((req, res) => {
    const url = req.url ?? '/'
    const path = url.split('?')[0]!
    const entry: SeenRequest = { url, headers: req.headers, body: '' }
    log.set(path, [...(log.get(path) ?? []), entry])
    req.on('data', (chunk: Buffer) => {
      entry.body += chunk.toString()
    })

    const failure = failures.get(path)
    const canned = failure === undefined ? undefined : ANSWERS[failure]
    if (canned !== undefined) {
      res.writeHead(canned.status, canned.headers).end(canned.body)
      return
    }
    if (failure === 'reset') {
      req.socket.destroy()
      return
    }
    if (failure === 'hang') {
      return // never answers: the Nuxt server's own timeout has to fire
    }

    const forwarded = send({
      protocol: upstream.protocol,
      hostname: upstream.hostname,
      port: upstream.port,
      method: req.method,
      path: url,
      headers: { ...req.headers, host: upstream.host },
    }, (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers)
      answer.pipe(res)
    })
    forwarded.on('error', () => res.writeHead(502).end())
    req.pipe(forwarded)
  })

  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  return {
    url: `http://127.0.0.1:${port}`,
    seen: path => log.get(path) ?? [],
    count: () => [...log.values()].flat().length,
    fail: (path, failure) => {
      failures.set(path, failure)
    },
    reset: () => {
      failures.clear()
      log.clear()
    },
    close: () => new Promise((resolve) => {
      server.closeAllConnections()
      server.close(() => resolve())
    }),
  }
}
