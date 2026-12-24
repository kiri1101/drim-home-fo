import type { AccountSnapshot } from '#shared/types/account'

declare module 'h3' {
  interface H3EventContext {
    account?: AccountSnapshot | null
  }
}

export default defineEventHandler(async (event) => {
  if (!event.path.startsWith('/api/')) {
    event.context.account = await readAccount(event)
  }
})
