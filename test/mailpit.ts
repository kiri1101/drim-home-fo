export const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025'
const LINK = /https?:\/\/[^\s"<>()[\]]+/g

async function read<T>(path: string): Promise<T> {
  const response = await fetch(`${MAILPIT}/api/v1${path}`).catch((cause: unknown) => {
    throw new Error(`Mailpit is not running at ${MAILPIT}: start the backend with \`docker compose up -d\` (README, Tests)`, { cause })
  })
  if (!response.ok) {
    throw new Error(`Mailpit answered ${response.status} to ${path}`)
  }
  return await response.json() as T
}

export async function linksMailedTo(address: string): Promise<string[]> {
  const { messages } = await read<{ messages: { ID: string }[] }>(`/search?query=${encodeURIComponent(`to:"${address}"`)}`)
  const texts = await Promise.all(messages.map(async ({ ID }) => (await read<{ Text: string }>(`/message/${ID}`)).Text))
  return texts.flatMap(text => text.match(LINK) ?? [])
}

export async function followMailedLink(link: string, waiting: (ms: number) => void = () => {}): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const response = await globalThis.fetch(link, { redirect: 'manual' })
    if (response.status === 302) {
      return response.headers.get('location')!
    }
    if (response.status !== 429) {
      throw new Error(`An emailed link answered ${response.status} instead of a redirect`)
    }
    const ms = (Number(response.headers.get('retry-after') ?? 60) + 1) * 1000
    waiting(ms)
    await new Promise(resolve => setTimeout(resolve, ms))
  }
  throw new Error('An emailed link was still refused for too many requests after three tries')
}
