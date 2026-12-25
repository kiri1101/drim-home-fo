import { upstreamFailure } from '~/utils/upstream-failure'

export function useOwnData<T>(load: () => Promise<T>) {
  const { account, asAccount } = useAccount()
  const data = shallowRef<T | null>(null)
  const failure = ref<string | null>(null)
  let latest = 0

  async function refresh(): Promise<void> {
    if (!account.value?.emailConfirmed) {
      return
    }
    const asked = ++latest
    try {
      const answer = await asAccount(load())
      if (asked === latest) {
        data.value = answer
        failure.value = null
      }
    } catch (error) {
      if (asked === latest) {
        const missing = [403, 404].includes(upstreamFailure(error)?.status ?? 0)
        failure.value = missing ? 'Cette page n’existe pas ou n’est pas la vôtre.' : formFailure(error).message
      }
    }
  }

  function reload(): Promise<void> {
    data.value = null
    failure.value = null
    return refresh()
  }

  onMounted(refresh)
  watch(() => account.value?.emailConfirmed, refresh)
  onScopeDispose(() => latest++)

  return { data, failure: readonly(failure), refresh, reload }
}
