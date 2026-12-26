import { upstreamFailure } from './upstream-failure'

export interface FormFailure {
  kind: 'fields' | 'rate-limited' | 'unavailable' | 'gate' | 'unknown'
  message: string
  retryAfter?: number
}

const UNAVAILABLE = 'Le service est momentanément indisponible. Réessayez dans un instant.'
const UNKNOWN = 'Une erreur est survenue. Réessayez dans un instant.'
const TOO_LARGE = 'Ce fichier est trop lourd. Choisissez-en un plus léger.'

const GATES = new Map([
  ['EMAIL_VERIFICATION_REQUIRED', 'Confirmez votre adresse e-mail pour continuer.'],
  ['ACCOUNT_SUSPENDED', 'Votre compte est suspendu. Contactez-nous si vous pensez qu’il s’agit d’une erreur.'],
  ['AGENT_NOT_APPROVED', 'Votre compte agent est en attente de vérification.'],
  ['EMAIL_UNCHANGED', 'C’est déjà votre adresse e-mail.'],
  ['EMAIL_CHANGE_REQUIRES_PASSWORD', 'Choisissez d’abord un mot de passe avec « Mot de passe oublié », puis changez votre adresse.'],
  ['INVALID_RESET_TOKEN', 'Ce lien de réinitialisation n’est plus valide.'],
  ['ALREADY_VERIFIED', 'Votre identité est déjà vérifiée.'],
  ['VERIFICATION_PENDING', 'Vos documents sont déjà en cours de vérification.'],
  ['VERIFICATION_COOLDOWN', 'Vous pourrez envoyer de nouveaux documents un peu plus tard. La date est indiquée sur cette page.'],
  ['MAX_VERIFICATION_ATTEMPTS', 'Vous avez atteint le nombre d’envois possibles. Contactez-nous pour continuer.'],
  ['DOCUMENT_ALREADY_USED', 'Ce document est déjà associé à un autre compte.'],
  ['CONTENT_IS_PUBLISHED', 'Ce bien a une annonce en ligne. Archivez-la pour le modifier, puis publiez-la de nouveau.'],
  ['LISTING_QUOTA_REACHED', 'Vous avez atteint votre limite d’annonces en ligne. Archivez-en une pour publier celle-ci.'],
  ['LISTING_TOO_FEW_PHOTOS', 'Il manque des photos pour publier cette annonce.'],
  ['LISTING_PHOTO_UNREADABLE', 'Une photo est illisible. Supprimez-la ou renvoyez-la, puis publiez.'],
  ['LISTING_PHOTOS_PROCESSING', 'Des photos sont encore en préparation. Réessayez dans un instant.'],
  ['LISTING_PHOTO_TOO_SMALL', 'Une photo est trop petite. Remplacez-la, puis publiez.'],
  ['LISTING_PHOTO_TOO_BLURRED', 'Une photo est trop floue. Corrigez-la, puis publiez.'],
  ['LISTING_PHOTO_DUPLICATE', 'Deux photos sont identiques. Supprimez-en une, puis publiez.'],
  ['LISTING_ALREADY_ACTIVE', 'Cette annonce est déjà en ligne.'],
  ['LISTING_ALREADY_ARCHIVED', 'Cette annonce est déjà archivée.'],
  ['LISTING_NOT_LIVE', 'Une de ces annonces n’est plus en ligne. Vérifiez votre choix, puis enregistrez-le.'],
  ['KEEP_LIMIT_REACHED', 'Vous avez choisi trop d’annonces. Retirez-en, puis enregistrez votre choix.'],
  ['LISTING_NOT_CONCLUDABLE', 'Seule une annonce en ligne peut être marquée louée ou vendue.'],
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

export function refuseFields(errors: Record<string, string>): Error {
  const refused = Object.entries(errors).map(([field, message]) => [field, [message]])
  return Object.assign(new Error('Refused fields'), { statusCode: 422, data: { data: { errors: Object.fromEntries(refused) } } })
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
  if (failure.status === 413) {
    return { kind: 'unknown', message: TOO_LARGE }
  }
  const code = laravelFields(error).code
  if ([403, 422].includes(failure.status) && code !== undefined && GATES.has(code)) {
    return { kind: 'gate', message: gateCopy(code) }
  }
  const [message] = Object.values(fieldErrors(error))
  return message === undefined ? { kind: 'unknown', message: UNKNOWN } : { kind: 'fields', message }
}
