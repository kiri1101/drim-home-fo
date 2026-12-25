import type { FormFailure } from '~/utils/account-errors'

export function useSubmission() {
  const form = useTemplateRef<HTMLFormElement>('form')
  const pending = ref(false)
  const waiting = ref(false)
  const errors = ref<Record<string, string>>({})
  const notice = ref<string | null>(null)
  const kind = ref<FormFailure['kind'] | null>(null)
  let wait: ReturnType<typeof setTimeout> | undefined

  function clear(): void {
    waiting.value = false
    errors.value = {}
    notice.value = null
    kind.value = null
  }

  async function explain(error: unknown): Promise<void> {
    const failure = formFailure(error)
    errors.value = fieldErrors(error)
    kind.value = failure.kind
    await nextTick()
    const refused = form.value?.querySelector<HTMLElement>('[aria-invalid="true"]')
    if (failure.kind === 'fields' && refused) {
      refused.focus()
      return
    }
    notice.value = failure.message
    if (failure.retryAfter !== undefined) {
      waiting.value = true
      wait = setTimeout(clear, failure.retryAfter * 1000)
    }
  }

  async function submit(action: () => Promise<unknown>): Promise<void> {
    if (pending.value || waiting.value) {
      return
    }
    clear()
    pending.value = true
    try {
      await action()
    } catch (error) {
      await explain(error)
    } finally {
      pending.value = false
    }
  }

  onScopeDispose(() => clearTimeout(wait))

  return { blocked: computed(() => pending.value || waiting.value), pending: readonly(pending), errors: readonly(errors), notice: readonly(notice), kind: readonly(kind), submit }
}
