/** The role the app acts on. Laravel's `superadmin` is an `admin` here. */
export type AccountRole = 'renter' | 'agent' | 'admin'

/** Laravel's `PublishingStatus`: whether an agent may publish listings. */
export type PublishingStatus = 'enabled' | 'awaiting_identity' | 'suspended'

/**
 * What the session keeps about the signed-in account, beside the token: enough
 * to draw the top bar and the confirmation banner without asking Laravel.
 */
export interface AccountSnapshot {
  firstName: string
  role: AccountRole
  emailConfirmed: boolean
  /** Null for anyone who isn't an agent. */
  publishing: PublishingStatus | null
}

/** Laravel's `UserResource`: the fields the client reads. */
export interface UserPayload {
  id: string
  first_name: string
  last_name: string
  email: string
  phone: string | null
  email_verified_at: string | null
  pending_email: string | null
  /** Present when Laravel loaded the relation, as sign-in, sign-up and `auth/me` do. */
  roles?: string[]
  publishing: { enabled: boolean, status: PublishingStatus } | null
  profile?: { country?: { iso_code: string } | null, agency_name?: string | null }
  /** An agent's neighbourhoods, as references (drim-home#167). Null for anyone else. */
  zones?: { id: string, name: string }[] | null
  /** Places an agent named that the neighbourhood list lacks. Null for anyone else. */
  zone_proposals?: string[] | null
}

/** One signed-in device, as Laravel's session list returns it. */
export interface SessionEntry {
  id: number
  name: string
  last_used_at: string | null
  is_current: boolean
}

export interface SignInForm {
  email: string
  password: string
}

export interface ProfileChanges {
  first_name?: string
  last_name?: string
  phone?: string | null
  agency_name?: string
  zone_coverage?: string[]
  zone_proposals?: string[]
}

export interface EmailChangeForm {
  email: string
  password: string
}

export interface SignUpForm {
  role: 'renter' | 'agent'
  first_name: string
  last_name: string
  email: string
  phone?: string
  country_iso_code: string
  password: string
  password_confirmation: string
  referral_code?: string
  agency_name?: string
  zone_coverage?: string[]
  zone_proposals?: string[]
}
