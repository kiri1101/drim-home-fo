import { computed, markRaw, ref } from 'vue'
import { fileProblem, PHOTO_TYPES } from './files'

export interface QueuedPhoto {
  key: number
  name: string
  file: File
  state: 'waiting' | 'sending' | 'failed' | 'refused'
  progress: number
  reason: string | null
}

export interface PhotoQueueOptions {
  send: (file: File, progress: (share: number) => void, signal: AbortSignal) => Promise<unknown>
  sent: () => Promise<unknown>
  explain: (error: unknown) => string
  pause: (error: unknown) => number | undefined
  maxMb: number
}

export function createPhotoQueue({ send, sent, explain, pause, maxMb }: PhotoQueueOptions) {
  const items = ref<QueuedPhoto[]>([])
  const abort = new AbortController()
  let nextKey = 1
  let running = false

  const change = (key: number, changes: Partial<QueuedPhoto>): void => {
    const item = items.value.find(known => known.key === key)
    if (item) {
      Object.assign(item, changes)
    }
  }

  const remove = (key: number): void => {
    items.value = items.value.filter(item => item.key !== key)
  }

  const rest = (seconds: number): Promise<void> => new Promise((resolve) => {
    const timer = setTimeout(resolve, seconds * 1000)
    abort.signal.addEventListener('abort', () => {
      clearTimeout(timer)
      resolve()
    }, { once: true })
  })

  async function sendOne({ key, file }: QueuedPhoto): Promise<void> {
    change(key, { state: 'sending', progress: 0, reason: null })
    try {
      await send(file, progress => change(key, { progress }), abort.signal)
    } catch (error) {
      const seconds = pause(error)
      if (seconds !== undefined) {
        change(key, { state: 'waiting' })
        await rest(seconds)
        return
      }
      change(key, { state: 'failed', reason: explain(error) })
      return
    }
    await sent().catch(() => undefined)
    remove(key)
  }

  async function run(): Promise<void> {
    if (running) {
      return
    }
    running = true
    let next: QueuedPhoto | undefined
    while (!abort.signal.aborted && (next = items.value.find(item => item.state === 'waiting'))) {
      await sendOne(next)
    }
    running = false
  }

  function add(files: File[]): void {
    items.value.push(...files.map((file): QueuedPhoto => {
      const reason = fileProblem(file, PHOTO_TYPES, maxMb)
      return { key: nextKey++, name: file.name, file: markRaw(file), state: reason === null ? 'waiting' : 'refused', progress: 0, reason }
    }))
    void run()
  }

  function retry(key: number): void {
    if (items.value.find(item => item.key === key)?.state === 'failed') {
      change(key, { state: 'waiting', reason: null })
      void run()
    }
  }

  return {
    items: computed(() => items.value),
    busy: computed(() => items.value.some(item => item.state === 'waiting' || item.state === 'sending')),
    add, retry, remove,
    stop: () => abort.abort(),
  }
}
