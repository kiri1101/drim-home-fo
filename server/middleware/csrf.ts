export default defineEventHandler((event) => {
  const verdict = csrfVerdict({
    method: event.method,
    path: event.path,
    origin: getHeader(event, 'origin'),
    secFetchSite: getHeader(event, 'sec-fetch-site'),
    contentType: getHeader(event, 'content-type'),
    siteOrigin: useRuntimeConfig(event).siteOrigin,
  })
  if (verdict !== 'allow') {
    setResponseStatus(event, verdict === 'cross-origin' ? 403 : 415)
    return ''
  }
})
