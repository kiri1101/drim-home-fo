import type { Ref } from 'vue'

export function usePhotoPolling(data: Ref<unknown>, processing: () => number, refresh: () => Promise<void>): void {
  const { public: { photoPollMs } } = useRuntimeConfig()
  let poll: ReturnType<typeof setTimeout> | undefined
  let left = false

  function plan(): void {
    clearTimeout(poll)
    if (!left && processing() > 0) {
      poll = setTimeout(() => void refresh().then(plan), Number(photoPollMs))
    }
  }

  watch(data, plan)
  onScopeDispose(() => {
    left = true
    clearTimeout(poll)
  })
}
