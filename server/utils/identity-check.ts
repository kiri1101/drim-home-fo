import type { IdentityCheck } from '#shared/types/agent'

export interface LaravelIdentityCheck {
  status: { value: IdentityCheck['status'] }
  rejection_reason?: string | null
  cooldown_until?: string | null
  created_at: string
}

export function identityCheckFrom(sent: LaravelIdentityCheck): IdentityCheck {
  return {
    status: sent.status.value,
    rejection_reason: sent.rejection_reason ?? null,
    cooldown_until: sent.cooldown_until ?? null,
    created_at: sent.created_at,
  }
}
