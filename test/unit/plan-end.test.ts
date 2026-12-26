import { describe, expect, it } from 'vitest'
import type { LastPlanEnd, OwnListing, PlanEnd } from '../../shared/types/agent'
import { bestFirst, lastPlanEndNotice, planEndNotice, popularity } from '../../app/utils/plan-end'

const plain = (text: string | undefined): string | undefined => text?.replaceAll('\u00A0', ' ')
const end = (changes: Partial<PlanEnd> = {}): PlanEnd => ({
  kind: 'promotion', name: 'Offre de lancement', last_day: '2027-06-30', online_until: '2027-07-07', comes_down_on: '2027-07-08', has_ended: false, is_near: true, keep_limit: 2, kept_count: 0, ...changes,
})
const listing = (id: string, saves: number, visits: number): OwnListing => ({ id, saves_count: saves, visit_requests_count: visits }) as OwnListing

describe('the notice before a plan ends', () => {
  it('names what ends, when, and asks for a choice', () => {
    const notice = planEndNotice(end(), 4)!
    expect(plain(notice.title)).toBe('« Offre de lancement » se termine le 30 juin')
    expect(notice.text).toBe('Vos 4 annonces restent en ligne jusqu’au 7 juillet. Ensuite, la formule gratuite en permet 2. Choisissez lesquelles garder.')
    expect(notice.action).toBe('choose')
  })

  it('says the same for a subscription or an offer, before and after its last day', () => {
    expect(planEndNotice(end({ kind: 'subscription', name: 'Agent Pro' }), 4)!.title).toBe('Votre abonnement Agent Pro se termine le 30 juin')
    expect(planEndNotice(end({ kind: 'offer', name: 'Agent Pro', has_ended: true }), 4)!.title).toBe('Votre offre Agent Pro s’est terminée le 30 juin')
    expect(plain(planEndNotice(end({ has_ended: true }), 4)!.title)).toBe('« Offre de lancement » s’est terminée le 30 juin')
    expect(planEndNotice(end({ kind: 'subscription', name: 'Agent Pro', has_ended: true }), 4)!.title).toBe('Votre abonnement Agent Pro s’est terminé le 30 juin')
  })

  it('repeats a complete choice, and says what is missing from an incomplete one', () => {
    expect(planEndNotice(end({ kept_count: 2 }), 4)).toMatchObject({ action: 'change', text: 'Vos 4 annonces restent en ligne jusqu’au 7 juillet. Ensuite, vous garderez les 2 que vous avez choisies.' })
    expect(planEndNotice(end({ kept_count: 1 }), 4)).toMatchObject({ action: 'choose', text: 'Vos 4 annonces restent en ligne jusqu’au 7 juillet. Ensuite, la formule gratuite en permet 2. Vous en avez choisi 1.' })
    expect(planEndNotice(end({ keep_limit: 1, kept_count: 1 }), 2)!.text).toContain('Ensuite, vous garderez celle que vous avez choisie.')
  })

  it('offers no choice when the free plan allows nothing', () => {
    expect(planEndNotice(end({ keep_limit: 0 }), 1)).toMatchObject({ action: null, text: 'Votre annonce reste en ligne jusqu’au 7 juillet. Ensuite, la formule gratuite n’en permet aucune : elle ira dans vos brouillons.' })
  })

  it('stays silent when nothing changes for the agent, or when the end is far', () => {
    expect(planEndNotice(end(), 2)).toBeNull()
    expect(planEndNotice(end({ is_near: false }), 4)).toBeNull()
    expect(planEndNotice(null, 4)).toBeNull()
  })
})

describe('the notice after the end', () => {
  const last = (changes: Partial<LastPlanEnd> = {}): LastPlanEnd => ({ kind: 'promotion', name: 'Offre de lancement', came_down_on: '2027-07-08', kept_count: 2, drafted_count: 2, ...changes })

  it('says what stayed and what moved, and how to publish another while there is no place left', () => {
    const notice = lastPlanEndNotice(last(), true)!
    expect(plain(notice.title)).toBe('« Offre de lancement » est terminée')
    expect(notice.text).toBe('2 annonces sont restées en ligne et 2 sont passées dans vos brouillons. Pour en publier une autre, archivez-en une.')
    expect(lastPlanEndNotice(last({ drafted_count: 1, kept_count: 1 }), false)!.text).toBe('1 annonce est restée en ligne et 1 est passée dans vos brouillons.')
    expect(lastPlanEndNotice(last({ kept_count: 0, drafted_count: 3 }), true)!.text).toBe('3 annonces sont passées dans vos brouillons.')
    expect(lastPlanEndNotice(null, true)).toBeNull()
  })
})

describe('how much a listing is wanted', () => {
  it('counts saves and visit requests, zero included', () => {
    expect(popularity(listing('a', 14, 1))).toBe('14 enregistrements · 1 visite demandée')
    expect(popularity(listing('a', 0, 5))).toBe('0 enregistrement · 5 visites demandées')
  })

  it('puts the most saved first, then the most visited, as Laravel does when nobody chooses', () => {
    expect(bestFirst([listing('a', 3, 9), listing('b', 9, 2), listing('c', 9, 6), listing('d', 3, 9)]).map(one => one.id)).toEqual(['c', 'b', 'a', 'd'])
  })
})
