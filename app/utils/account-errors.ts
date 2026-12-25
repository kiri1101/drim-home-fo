import { upstreamFailure } from './upstream-failure'

export interface FormFailure {
  kind: 'fields' | 'rate-limited' | 'unavailable' | 'gate' | 'unknown'
  message: string
  retryAfter?: number
}

const UNAVAILABLE = 'Le service est momentanément indisponible. Réessayez dans un instant.'
const UNKNOWN = 'Une erreur est survenue. Réessayez dans un instant.'

const GATES = new Map([
  ['EMAIL_VERIFICATION_REQUIRED', 'Confirmez votre adresse e-mail pour continuer.'],
  ['ACCOUNT_SUSPENDED', 'Votre compte est suspendu. Contactez-nous si vous pensez qu’il s’agit d’une erreur.'],
  ['AGENT_NOT_APPROVED', 'Votre compte agent est en attente de vérification.'],
  ['EMAIL_UNCHANGED', 'C’est déjà votre adresse e-mail.'],
  ['EMAIL_CHANGE_REQUIRES_PASSWORD', 'Choisissez d’abord un mot de passe avec « Mot de passe oublié », puis changez votre adresse.'],
  ['INVALID_RESET_TOKEN', 'Ce lien de réinitialisation n’est plus valide.'],
])

interface LaravelFields {
  code?: string
  errors?: Record<string, string[]>
}

function laravelFields(error: unknown): LaravelFields {
  return (error as { data?: { data?: LaravelFields } } | null)?.data?.data ?? {}
}

function firstMessages(error: unknown): Record<string, string> {
  const found: Record<string, string> = {}
  for (const [name, [message]] of Object.entries(laravelFields(error).errors ?? {})) {
    const field = name.split('.')[0]!
    if (message !== undefined && found[field] === undefined) {
      found[field] = message
    }
  }
  return found
}

export function fieldErrors(error: unknown): Record<string, string> {
  return upstreamFailure(error)?.status === 422 ? firstMessages(error) : {}
}

export function gateCopy(code: string): string {
  return GATES.get(code) ?? UNKNOWN
}

function rateLimited(error: unknown, retryAfter: number | null): FormFailure {
  if (retryAfter !== null) {
    return { kind: 'rate-limited', message: `Trop de tentatives. Réessayez dans ${retryAfter} seconde${retryAfter > 1 ? 's' : ''}.`, retryAfter }
  }
  return { kind: 'rate-limited', message: Object.values(firstMessages(error))[0] ?? 'Trop de tentatives. Réessayez dans un instant.' }
}

export function formFailure(error: unknown): FormFailure {
  const failure = upstreamFailure(error)
  if (failure === null || [502, 503, 504].includes(failure.status)) {
    return { kind: 'unavailable', message: UNAVAILABLE }
  }
  if (failure.status === 429) {
    return rateLimited(error, failure.retryAfter)
  }
  const code = laravelFields(error).code
  if ([403, 422].includes(failure.status) && code !== undefined && GATES.has(code)) {
    return { kind: 'gate', message: gateCopy(code) }
  }
  const [message] = Object.values(fieldErrors(error))
  return message === undefined ? { kind: 'unknown', message: UNKNOWN } : { kind: 'fields', message }
}
