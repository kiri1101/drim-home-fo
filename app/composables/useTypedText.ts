import type { Ref } from 'vue'

export function useTypedText(id: string, model: Ref<string>): void {
  if (!import.meta.client || !useNuxtApp().isHydrating) {
    return
  }
  const input = document.getElementById(id)
  if (input instanceof HTMLInputElement && input.value !== '') {
    model.value = input.value
  }
}
