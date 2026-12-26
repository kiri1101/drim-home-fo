import type { LastPlanEnd, OwnListing, PlanEnd, PlanEndKind } from '#shared/types/agent'
import { formatCount, plural } from '../../shared/utils/format'
import { quoted } from '../../shared/utils/labels'
import { dayLabel } from './own-listing'

const listings = (count: number): string => formatCount(count, 'annonce', 'annonces')

function planName(kind: PlanEndKind, name: string): string {
  return { promotion: quoted(name), subscription: `Votre abonnement ${name}`, offer: `Votre offre ${name}` }[kind]
}

const over = (kind: PlanEndKind): string => kind === 'subscription' ? 'terminé' : 'terminée'

export interface PlanEndNotice {
  title: string
  text: string
  action: 'choose' | 'change' | null
}

export function planEndNotice(end: PlanEnd | null, active: number): PlanEndNotice | null {
  if (end === null || !end.is_near || active <= end.keep_limit) {
    return null
  }
  const { keep_limit: limit, kept_count: kept } = end
  const stay = `${active === 1 ? 'Votre annonce reste' : `Vos ${listings(active)} restent`} en ligne jusqu’au ${dayLabel(end.online_until)}. Ensuite, `
  const title = `${planName(end.kind, end.name)} ${end.has_ended ? `s’est ${over(end.kind)}` : 'se termine'} le ${dayLabel(end.last_day)}`
  if (limit === 0) {
    return { title, action: null, text: `${stay}la formule gratuite n’en permet aucune : ${active === 1 ? 'elle ira' : 'elles iront'} dans vos brouillons.` }
  }
  if (kept >= limit) {
    return { title, action: 'change', text: `${stay}vous garderez ${limit === 1 ? 'celle que vous avez choisie' : `les ${limit} que vous avez choisies`}.` }
  }
  const choice = kept > 0 ? `Vous en avez choisi ${kept}.` : `Choisissez ${plural(limit, 'laquelle', 'lesquelles')} garder.`
  return { title, action: 'choose', text: `${stay}la formule gratuite en permet ${limit}. ${choice}` }
}

export function lastPlanEndNotice(end: LastPlanEnd | null, full: boolean): Omit<PlanEndNotice, 'action'> | null {
  if (end === null) {
    return null
  }
  const { kept_count: kept, drafted_count: drafted } = end
  const moved = `${plural(drafted, 'est passée', 'sont passées')} dans vos brouillons.`
  return {
    title: `${planName(end.kind, end.name)} est ${over(end.kind)}`,
    text: kept === 0
      ? `${listings(drafted)} ${moved}`
      : `${listings(kept)} ${plural(kept, 'est restée', 'sont restées')} en ligne et ${drafted} ${moved}${full ? ' Pour en publier une autre, archivez-en une.' : ''}`,
  }
}

export function planRunning(end: PlanEnd): string {
  return `${planName(end.kind, end.name)} vous permet un nombre illimité d’annonces jusqu’au ${dayLabel(end.last_day)}.`
}

export function popularity({ saves_count: saves = 0, visit_requests_count: visits = 0 }: OwnListing): string {
  return `${formatCount(saves, 'enregistrement', 'enregistrements')} · ${formatCount(visits, 'visite demandée', 'visites demandées')}`
}

export function bestFirst(all: OwnListing[]): OwnListing[] {
  return [...all].sort((one, other) => (other.saves_count ?? 0) - (one.saves_count ?? 0) || (other.visit_requests_count ?? 0) - (one.visit_requests_count ?? 0))
}
