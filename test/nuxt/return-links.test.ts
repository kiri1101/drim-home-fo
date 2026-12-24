import { describe, expect, it } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ListingTile from '~/components/ListingTile.vue'
import TopNav from '~/components/TopNav.vue'
import { makeListing } from './factories'

const signIn = async (route: string) => {
  const bar = await mountSuspended(TopNav, { props: { variant: 'search' }, route })
  const href = bar.findAll('a').find(link => link.text() === 'Se connecter')?.attributes('href') ?? ''
  const { pathname, searchParams } = new URL(href, 'http://localhost')
  return [pathname, Object.fromEntries(searchParams)]
}

describe('links to the sign-in page', () => {
  it('bring back to the listing that was being saved', async () => {
    const listing = makeListing()
    const tile = await mountSuspended(ListingTile, { props: { listing } })

    expect(tile.get('.tile__save').attributes('href')).toBe(`/connexion?retour=/annonce/${listing.id}`)
  })

  it('bring back to the page the top bar was on, its search included', async () => {
    expect(await signIn('/recherche?type=sale&page=2')).toEqual(['/connexion', { retour: '/recherche?type=sale&page=2' }])
  })

  it('hand the page to come back to from sign-up to sign-in', async () => {
    expect(await signIn('/inscription?retour=/annonce/abc')).toEqual(['/connexion', { retour: '/annonce/abc' }])
  })
})
