const ONE_DAY = 60 * 60 * 24

export function useContinuePath() {
  return useCookie<string | null>('drym_continue', { maxAge: ONE_DAY, sameSite: 'lax', secure: !import.meta.dev, default: () => null })
}
