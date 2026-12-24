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

export function withReturnPath(path: string, from: unknown): { path: string, query?: { retour: string } } {
  const retour = safeReturnPath(from)
  return retour === HOME ? { path } : { path, query: { retour } }
}

const ACCOUNT_PAGES = new Set(['/connexion', '/inscription', '/mot-de-passe-oublie', '/nouveau-mot-de-passe', '/email-confirme', '/email-modifie'])

export function pageToComeBackTo(page: { path: string, fullPath: string, query: Record<string, unknown> }): unknown {
  return ACCOUNT_PAGES.has(page.path.replace(/\/+$/, '')) ? page.query.retour : page.fullPath
}
