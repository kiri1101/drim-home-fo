import { describe, expect, it } from 'vitest'
import type { LocationNode } from '#shared/types/api'
import { neighbourhoodMatches } from '../../app/utils/neighbourhood-match'

const place = (name: string, aliases?: string[]): LocationNode => ({ id: name, name, aliases, type: 'neighborhood', lat: null, lng: null, listing_count: 0 })
const NDOGBONG = place('Ndogbong', ['Ndobong'])

describe('neighbourhoodMatches', () => {
  it.each(['ndogbong', 'NDOGBONG', 'Ndogbóng', 'ndobong', 'ndo', ' ndogbong '])('finds Ndogbong from %j', (typed) => {
    expect(neighbourhoodMatches(NDOGBONG, typed)).toBe(true)
  })

  it.each(['bog', 'gbong', 'ndogbongo', '', '   ', '-'])('does not find Ndogbong from %j', (typed) => {
    expect(neighbourhoodMatches(NDOGBONG, typed)).toBe(false)
  })

  it.each([
    ['Cité des Palmiers', 'palm'],
    ['Cité des Palmiers', 'cite des pal'],
    ['Mbanga-Pongo', 'pongo'],
    ['Mbanga-Pongo', 'mbanga pongo'],
    ['PK14', 'pk14'],
  ])('finds %s from %j, the start of one of its words', (name, typed) => {
    expect(neighbourhoodMatches(place(name), typed)).toBe(true)
  })
})
