import type { IdentityCheck } from '#shared/types/agent'

export function useIdentityState() {
  const { account } = useAccount()
  return async (): Promise<IdentityCheck['status'] | null> => {
    if (account.value?.publishing !== 'awaiting_identity') {
      return null
    }
    const { check } = await $fetch<{ check: IdentityCheck | null }>('/api/identity')
    return check?.status ?? null
  }
}
