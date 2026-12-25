import type { AccountSnapshot } from '#shared/types/account'

export default defineNuxtPlugin(() => {
  useState<AccountSnapshot | null>('account').value = useRequestEvent()?.context.account ?? null
})
