import type { AccountRole, AccountSnapshot, UserPayload } from '../types/account'

/**
 * The snapshot the session keeps, from what Laravel says about the account.
 * Sign-in and sign-up answer with the user and their roles, so starting a
 * session needs no extra call.
 */
export function snapshotFrom(user: UserPayload): AccountSnapshot {
  return {
    firstName: user.first_name,
    role: roleOf(user.roles ?? []),
    emailConfirmed: user.email_verified_at !== null,
    publishing: user.publishing?.status ?? null,
  }
}

/** The strongest role wins: an admin who is also an agent is shown the admin's app. */
function roleOf(roles: string[]): AccountRole {
  if (roles.includes('superadmin') || roles.includes('admin')) {
    return 'admin'
  }
  return roles.includes('agent') ? 'agent' : 'renter'
}
