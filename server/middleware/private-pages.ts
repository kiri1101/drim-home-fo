export default defineEventHandler((event) => {
  if (event.path.startsWith('/api/auth/') || getCookie(event, ACCOUNT_SESSION_COOKIE) !== undefined) {
    setResponseHeader(event, 'Cache-Control', 'private, no-store')
  }
})
