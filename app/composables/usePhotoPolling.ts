import type { Ref } from 'vue'

export function usePhotoPolling(data: Ref<unknown>, processing: () => number, refresh: () => Promise<void>): void {
  const { public: { photoPollMs, photoPollMaxMs } } = useRuntimeConfig()
  const first = Number(photoPollMs)
  let poll: ReturnType<typeof setTimeout> | undefined
  let delay = first
  let left = false

  function plan(): void {
    clearTimeout(poll)
    if (processing() === 0) {
      delay = first
    } else if (!left) {
      poll = setTimeout(() => {
        delay = Math.min(delay * 1.5, Number(photoPollMaxMs))
        void refresh().then(plan)
      }, delay)
    }
  }

  onMounted(plan)
  watch(data, plan)
  onScopeDispose(() => {
    left = true
    clearTimeout(poll)
  })
}
