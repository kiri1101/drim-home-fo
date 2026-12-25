import { describe, expect, it } from 'vitest'
import type { OwnPhoto, PhotoProblem, PhotoSummary } from '../../shared/types/agent'
import { photoAdvice, photoFaults, photosCheck, publishChecks, quotaCheck, readyToPublish, slotsLeft, type PublishFacts } from '../../app/utils/publish-checks'

const GOOD: PhotoSummary = { required: 3, current: 8, processing: 0, to_fix: 0 }
const READY: PublishFacts = { publishing: 'enabled', identity: 'approved', photos: GOOD, active: 1, limit: 2 }
const photo = (id: string, problem: PhotoProblem | null = null, duplicate_of: string | null = null) => ({ id, problem, duplicate_of }) as OwnPhoto
const states = (facts: Partial<PublishFacts>) => publishChecks({ ...READY, ...facts }).map(check => check.state)

describe('what stands between a draft and the site', () => {
  it('lets a verified agent under the limit publish good photos', () => {
    expect(states({})).toEqual(['ok', 'ok', 'ok'])
    expect(publishChecks(READY).map(check => check.text)).toEqual(['Identité vérifiée', '8 photos, toutes bonnes', '1 annonce en ligne sur 2'])
  })

  it.each<[string, Partial<PublishFacts>, string[]]>([
    ['nobody has checked the identity', { publishing: 'awaiting_identity', identity: null }, ['missing', 'ok', 'ok']],
    ['the identity was refused', { publishing: 'awaiting_identity', identity: 'rejected' }, ['missing', 'ok', 'ok']],
    ['the identity is being checked', { publishing: 'awaiting_identity', identity: 'pending' }, ['waiting', 'ok', 'ok']],
    ['publishing is suspended', { publishing: 'suspended', identity: 'approved' }, ['missing', 'ok', 'ok']],
    ['there are exactly enough photos', { photos: { ...GOOD, current: 3 } }, ['ok', 'ok', 'ok']],
    ['one photo is missing', { photos: { ...GOOD, current: 2 } }, ['ok', 'missing', 'ok']],
    ['photos are being prepared', { photos: { ...GOOD, processing: 2 } }, ['ok', 'waiting', 'ok']],
    ['a photo is bad while another is prepared', { photos: { ...GOOD, processing: 1, to_fix: 1 } }, ['ok', 'missing', 'ok']],
    ['the plan is full', { active: 2 }, ['ok', 'ok', 'missing']],
    ['the plan shrank', { active: 3 }, ['ok', 'ok', 'missing']],
    ['the plan allows nothing', { active: 0, limit: 0 }, ['ok', 'ok', 'missing']],
    ['the plan has no limit', { active: 500, limit: null }, ['ok', 'ok', 'ok']],
  ])('when %s', (_why, facts, expected) => {
    expect(states(facts)).toEqual(expected)
  })

  it('allows publishing only when nothing is missing or waiting', () => {
    expect(readyToPublish(publishChecks(READY))).toBe(true)
    expect(readyToPublish(publishChecks({ ...READY, active: 2 }))).toBe(false)
    expect(readyToPublish(publishChecks({ ...READY, photos: { ...GOOD, processing: 1 } }))).toBe(false)
  })

  it('counts the missing photos, and says one or several', () => {
    expect(photosCheck({ ...GOOD, current: 2 }).text).toBe('Il manque 1 photo pour publier')
    expect(photosCheck({ ...GOOD, current: 0 }).text).toBe('Il manque 3 photos pour publier')
    expect(photosCheck({ ...GOOD, to_fix: 1 }).text).toBe('1 photo à corriger')
    expect(photosCheck({ ...GOOD, processing: 2 }).text).toBe('2 photos en préparation')
    expect(quotaCheck(0, 2).text).toBe('0 annonce en ligne sur 2')
    expect(quotaCheck(3, null).text).toBe('3 annonces en ligne')
  })

  it('counts the places left online', () => {
    expect([slotsLeft(1, 2), slotsLeft(2, 2), slotsLeft(3, 2), slotsLeft(9, null)]).toEqual([1, 0, 0, Number.POSITIVE_INFINITY])
  })
})

describe('photoAdvice', () => {
  const PHOTOS = [photo('a'), photo('b', 'too_blurred'), photo('c', 'duplicate', 'a'), photo('d', 'duplicate', 'gone'), photo('e', 'processing')]

  it('names the photo a duplicate repeats by its place in the grid', () => {
    expect(photoAdvice(PHOTOS[2]!, PHOTOS)).toBe('Identique à la photo 1. Gardez-en une seule.')
  })

  it('still explains a duplicate whose original left the grid', () => {
    expect(photoAdvice(PHOTOS[3]!, PHOTOS)).toBe('Identique à une autre photo. Gardez-en une seule.')
  })

  it('advises on a bad photo, and stays silent on a good one or one in preparation', () => {
    expect(photoAdvice(PHOTOS[1]!, PHOTOS)).toBe('Trop floue. Reprenez-la ou supprimez-la.')
    expect(photoAdvice(PHOTOS[0]!, PHOTOS)).toBeNull()
    expect(photoAdvice(PHOTOS[4]!, PHOTOS)).toBeNull()
  })
})

describe('photoFaults', () => {
  it('names each photo to correct by its place', () => {
    const photo = (id: string, problem: PhotoProblem | null, duplicateOf: string | null = null) => ({ id, problem, duplicate_of: duplicateOf }) as OwnPhoto
    expect(photoFaults([photo('a', null), photo('b', 'processing'), photo('c', 'too_blurred'), photo('d', 'duplicate', 'c'), photo('e', 'duplicate', 'gone')]))
      .toBe('La photo 3 est trop floue. La photo 4 est identique à la photo 3. La photo 5 est identique à une autre.')
    expect(photoFaults([photo('a', null)])).toBe('')
  })
})
