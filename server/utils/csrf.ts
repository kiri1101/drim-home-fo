export interface CsrfInput {
  method: string
  path: string
  origin?: string
  secFetchSite?: string
  contentType?: string
  siteOrigin: string
}

export type CsrfVerdict = 'allow' | 'cross-origin' | 'not-json'

const READS = ['GET', 'HEAD', 'OPTIONS']
const BODY_METHODS = ['POST', 'PUT', 'PATCH']
const OWN_FETCH_SITES = ['same-origin', 'none']

export function csrfVerdict(input: CsrfInput): CsrfVerdict {
  const method = input.method.toUpperCase()
  if (READS.includes(method) || !input.path.startsWith('/api/')) {
    return 'allow'
  }
  const crossOrigin = input.origin === undefined
    ? input.secFetchSite !== undefined && !OWN_FETCH_SITES.includes(input.secFetchSite)
    : input.origin !== input.siteOrigin
  if (crossOrigin) {
    return 'cross-origin'
  }
  const mediaType = input.contentType?.split(';')[0]!.trim().toLowerCase()
  return BODY_METHODS.includes(method) && mediaType !== 'application/json' ? 'not-json' : 'allow'
}
