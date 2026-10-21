import { describe, expect, it } from 'vitest'
import type { UserPayload } from '../../shared/types/account'
import { snapshotFrom } from '../../shared/utils/account'

/** Laravel's UserResource, as `auth/me` sends it for a confirmed renter. */
function user(overrides: Partial<UserPayload> = {}): UserPayload {
  return {
    id: '9d1c6f3e-6b1a-4c55-9a7e-2f0d8c4b1a01',
    first_name: 'Ama',
    last_name: 'Nguema',
    email: 'ama@example.test',
    phone: null,
    email_verified_at: '2026-10-21T08:00:00.000000Z',
    pending_email: null,
    roles: ['renter'],
    publishing: null,
    ...overrides,
  }
}

describe('the account snapshot the session keeps', () => {
  it('describes a renter', () => {
    expect(snapshotFrom(user())).toEqual({ firstName: 'Ama', role: 'renter', emailConfirmed: true, publishing: null })
  })

  it('describes an agent still awaiting identity checks', () => {
    expect(snapshotFrom(user({ roles: ['agent'], publishing: { enabled: false, status: 'awaiting_identity' } })))
      .toEqual({ firstName: 'Ama', role: 'agent', emailConfirmed: true, publishing: 'awaiting_identity' })
  })

  it('calls an admin an admin, even one who also has the agent role', () => {
    expect(snapshotFrom(user({ roles: ['agent', 'admin'] })).role).toBe('admin')
    expect(snapshotFrom(user({ roles: ['superadmin'] })).role).toBe('admin')
  })

  it('treats an account Laravel sent without roles as a renter', () => {
    expect(snapshotFrom(user({ roles: undefined })).role).toBe('renter')
  })

  it('knows an unconfirmed email address', () => {
    expect(snapshotFrom(user({ email_verified_at: null })).emailConfirmed).toBe(false)
  })
})
