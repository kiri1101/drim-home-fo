import type { Question } from './useAsk'

export function useLeaveGuard(atRisk: () => boolean, question: Question): void {
  const { account } = useAccount()
  const ask = useAsk()

  function warn(event: BeforeUnloadEvent): void {
    if (atRisk()) {
      event.preventDefault()
    }
  }

  onMounted(() => window.addEventListener('beforeunload', warn))
  onBeforeUnmount(() => window.removeEventListener('beforeunload', warn))
  onBeforeRouteLeave(() => account.value === null || !atRisk() || ask(question))
}
