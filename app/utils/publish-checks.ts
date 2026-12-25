import type { IdentityCheck, OwnPhoto, PhotoProblem, PhotoSummary } from '#shared/types/agent'
import type { PublishingStatus } from '#shared/types/account'
import { formatAmount, formatCount, plural } from '../../shared/utils/format'

export interface PublishFacts {
  publishing: PublishingStatus
  identity: IdentityCheck['status'] | null
  photos: PhotoSummary
  active: number
  limit: number | null
}

export interface PublishCheck {
  about: 'identity' | 'photos' | 'quota'
  state: 'ok' | 'missing' | 'waiting'
  text: string
  detail?: string
}

const photos = (count: number): string => formatCount(count, 'photo', 'photos')

export function identityCheck(publishing: PublishingStatus, identity: PublishFacts['identity']): PublishCheck {
  if (publishing === 'enabled') {
    return { about: 'identity', state: 'ok', text: 'Identité vérifiée' }
  }
  if (publishing === 'suspended') {
    return { about: 'identity', state: 'missing', text: 'Publication désactivée sur votre compte', detail: 'Le motif est dans l’e-mail que nous vous avons envoyé.' }
  }
  if (identity === 'pending') {
    return { about: 'identity', state: 'waiting', text: 'Identité en cours de vérification', detail: 'Vous pourrez publier dès que c’est fait.' }
  }
  return { about: 'identity', state: 'missing', text: 'Identité non vérifiée', detail: 'Envoyez vos documents pour pouvoir publier.' }
}

export function photosCheck({ required, current, processing, to_fix: toFix }: PhotoSummary): PublishCheck {
  if (current < required) {
    return { about: 'photos', state: 'missing', text: `Il manque ${photos(required - current)} pour publier` }
  }
  if (toFix > 0) {
    return { about: 'photos', state: 'missing', text: `${photos(toFix)} à corriger` }
  }
  if (processing > 0) {
    return { about: 'photos', state: 'waiting', text: `${photos(processing)} en préparation`, detail: 'Cela prend en général moins d’une minute. Vous pourrez publier ensuite.' }
  }
  return { about: 'photos', state: 'ok', text: `${photos(current)}, toutes bonnes` }
}

export function slotsLeft(active: number, limit: number | null): number {
  return limit === null ? Number.POSITIVE_INFINITY : Math.max(0, limit - active)
}

export function quotaCheck(active: number, limit: number | null): PublishCheck {
  const online = `${formatAmount(active)} ${plural(active, 'annonce', 'annonces')} en ligne`
  const text = limit === null ? online : `${online} sur ${formatAmount(limit)}`
  return slotsLeft(active, limit) > 0
    ? { about: 'quota', state: 'ok', text }
    : { about: 'quota', state: 'missing', text, detail: 'Archivez-en une pour publier celle-ci.' }
}

export function publishChecks(facts: PublishFacts): PublishCheck[] {
  return [identityCheck(facts.publishing, facts.identity), photosCheck(facts.photos), quotaCheck(facts.active, facts.limit)]
}

export function readyToPublish(checks: PublishCheck[]): boolean {
  return checks.every(check => check.state === 'ok')
}

const ADVICE: Record<Exclude<PhotoProblem, 'processing' | 'duplicate'>, string> = {
  unreadable: 'Illisible. Supprimez-la, puis renvoyez-la.',
  too_small: 'Trop petite. Choisissez-la plus grande ou supprimez-la.',
  too_blurred: 'Trop floue. Reprenez-la ou supprimez-la.',
}

const FAULTS: Record<Exclude<PhotoProblem, 'processing' | 'duplicate'>, string> = {
  unreadable: 'est illisible',
  too_small: 'est trop petite',
  too_blurred: 'est trop floue',
}

export function photoFaults(all: OwnPhoto[]): string {
  return all.flatMap((photo, index) => {
    if (photo.problem === null || photo.problem === 'processing') {
      return []
    }
    const original = all.findIndex(other => other.id === photo.duplicate_of) + 1
    const fault = photo.problem === 'duplicate' ? `est identique à ${original === 0 ? 'une autre' : `la photo ${original}`}` : FAULTS[photo.problem]
    return [`La photo ${index + 1} ${fault}.`]
  }).join(' ')
}

export function photoAdvice(photo: OwnPhoto, all: OwnPhoto[]): string | null {
  if (photo.problem === null || photo.problem === 'processing') {
    return null
  }
  if (photo.problem !== 'duplicate') {
    return ADVICE[photo.problem]
  }
  const original = all.findIndex(other => other.id === photo.duplicate_of)
  return `Identique à ${original === -1 ? 'une autre photo' : `la photo ${original + 1}`}. Gardez-en une seule.`
}
