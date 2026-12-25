import { clearSession, deleteCookie, getCookie, unsealSession, useSession, type H3Event, type SessionConfig } from 'h3'
import type { AccountSnapshot, UserPayload } from '#shared/types/account'
import { snapshotFrom } from '#shared/utils/account'

/**
 * The account session (spec §3). Laravel's token is sealed into an `HttpOnly`
 * cookie on this server, with a snapshot of the account beside it, so the token
 * never reaches the browser and the top bar needs no call to Laravel.
 *
 * `__Host-` makes the browser refuse the cookie unless it is `Secure`, has
 * `Path=/` and no `Domain`, so no subdomain can plant or read one.
 */
export const ACCOUNT_SESSION_COOKIE = '__Host-drym_session'

/** 30 days, the life of Laravel's token (`SANCTUM_TOKEN_TTL_MINUTES=43200`). */
export const ACCOUNT_SESSION_MAX_AGE = 2_592_000

const COOKIE = { httpOnly: true, secure: true, sameSite: 'lax', path: '/' } as const

interface AccountSessionData {
  token?: string
  account?: AccountSnapshot
}

function sessionConfig(event: H3Event): SessionConfig {
  return {
    name: ACCOUNT_SESSION_COOKIE,
    password: useRuntimeConfig(event).sessionPassword,
    maxAge: ACCOUNT_SESSION_MAX_AGE,
    cookie: COOKIE,
    // h3 would also take the seal from an `x-…-session` request header; only the cookie counts.
    sessionHeader: false,
  }
}

/**
 * Opens the seal without writing anything. h3's `useSession` mints a new
 * session, and sets its cookie, whenever the request has no valid one, so a
 * read through it would answer every anonymous page with a `Set-Cookie`.
 * A seal that is tampered with, made with another password or past its
 * `maxAge` reads as no session.
 */
async function readSession(event: H3Event): Promise<AccountSessionData | null> {
  const sealed = getCookie(event, ACCOUNT_SESSION_COOKIE)
  if (!sealed) {
    return null
  }
  try {
    return ((await unsealSession(event, sessionConfig(event), sealed)).data ?? null) as AccountSessionData | null
  } catch {
    return null
  }
}

/** The signed-in account, or null. Reads only: safe while rendering a page. */
export async function readAccount(event: H3Event): Promise<AccountSnapshot | null> {
  const session = await readSession(event)
  return session?.token && session.account ? session.account : null
}

/** Laravel's token for this visitor, for `laravel()` to send. Reads only. */
export async function accountToken(event: H3Event): Promise<string | null> {
  return (await readSession(event))?.token ?? null
}

/**
 * Seals a new token and its account into the cookie. Only from requests the
 * browser sends to `/api/auth/*`, never while rendering.
 */
export async function startAccountSession(event: H3Event, token: string, user: UserPayload): Promise<AccountSnapshot> {
  const account = snapshotFrom(user)
  const session = await useSession<AccountSessionData>(event, sessionConfig(event))
  event.context.sessions![ACCOUNT_SESSION_COOKIE]!.createdAt = Date.now()
  await session.update({ token, account })
  return account
}

/**
 * Replaces the snapshot with what Laravel now says, keeping the token. With no
 * session there is nothing to refresh, and no cookie is written.
 */
export async function refreshAccount(event: H3Event, user: UserPayload): Promise<AccountSnapshot> {
  const account = snapshotFrom(user)
  if ((await accountToken(event)) !== null) {
    const session = await useSession<AccountSessionData>(event, sessionConfig(event))
    await session.update({ account })
  }
  return account
}

/**
 * Removes the session from this request and the cookie from the browser.
 * h3's `clearSession` alone writes an empty value with no expiry, which the
 * browser would keep until it closes; `Max-Age=0` deletes it.
 */
export async function endAccountSession(event: H3Event): Promise<void> {
  await clearSession(event, sessionConfig(event))
  deleteCookie(event, ACCOUNT_SESSION_COOKIE, COOKIE)
}
