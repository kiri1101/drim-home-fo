import { expect, test, type Page } from '@playwright/test'
import { followMailedLink, linksMailedTo, MAILPIT } from '../mailpit'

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

export function confirmMailedLink(link: string): Promise<string> {
  return followMailedLink(link, ms => test.setTimeout(test.info().timeout + ms))
}

export async function openMailedLink(page: Page, link: string): Promise<void> {
  const target = new URL(link)
  if (target.pathname.startsWith('/api/')) {
    target.href = await confirmMailedLink(link)
  }
  await page.goto(target.pathname + target.search)
}
