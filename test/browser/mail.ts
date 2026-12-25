import { expect, type Page } from '@playwright/test'

const MAILPIT = process.env.MAILPIT_URL ?? 'http://localhost:8025'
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

async function linksMailedTo(address: string): Promise<string[]> {
  const { messages } = await read<{ messages: { ID: string }[] }>(`/search?query=${encodeURIComponent(`to:"${address}"`)}`)
  const texts = await Promise.all(messages.map(async ({ ID }) => (await read<{ Text: string }>(`/message/${ID}`)).Text))
  return texts.flatMap(text => text.match(LINK) ?? [])
}

export async function linkMailedTo(address: string, path: string): Promise<string> {
  let link: string | undefined
  await expect.poll(async () => {
    link = (await linksMailedTo(address)).find(found => new URL(found).pathname.startsWith(path))
    return link !== undefined
  }, {
    timeout: 10_000,
    message: `No email for ${address} with a link to ${path} in Mailpit (${MAILPIT}): run the backend with MAIL_MAILER=smtp and QUEUE_CONNECTION=sync (README, Tests)`,
  }).toBe(true)
  return link!
}

export async function openMailedLink(page: Page, link: string): Promise<void> {
  const target = new URL(link)
  if (target.pathname.startsWith('/api/')) {
    const response = await fetch(link, { redirect: 'manual' })
    expect(response.status, 'an emailed link answers with a redirect').toBe(302)
    target.href = response.headers.get('location')!
  }
  await page.goto(target.pathname + target.search)
}
