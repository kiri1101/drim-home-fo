const SITE = 'https://drymhome.invalid'
const HOME = '/'
const UNSAFE_CHARACTER = /[\s\p{Cc}]/u
const LEADS_OFF_SITE = /^\/(?:[/\\]|%2f|%5c)/i

export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || !value.startsWith('/') || UNSAFE_CHARACTER.test(value) || !URL.canParse(value, SITE)) {
    return HOME
  }
  const { origin, pathname } = new URL(value, SITE)
  return origin === SITE && !LEADS_OFF_SITE.test(pathname) ? value : HOME
}
