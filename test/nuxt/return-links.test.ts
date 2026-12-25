import { enableAutoUnmount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mountSuspended } from '@nuxt/test-utils/runtime'
import ListingTile from '~/components/ListingTile.vue'
import TopNav from '~/components/TopNav.vue'
import EmptyState from '~/components/EmptyState.vue'
import App from '~/app.vue'
import { makeListing } from './factories'
import { AICHA } from './forms'

enableAutoUnmount(afterEach)

beforeEach(() => {
  useState('account').value = null
})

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

describe('for someone signed in', () => {
  const toast = () => document.querySelector('.toast')?.textContent?.trim()
  const alert = { type: 'rent' as const, description: '', relaxations: [], neighbours: [], alertTo: '/connexion' }

  it.each([
    [false, 'Confirmez votre adresse e-mail pour enregistrer cette annonce.'],
    [true, 'L’enregistrement des annonces arrive bientôt.'],
  ])('with a confirmed address: %s, saving a listing says "%s"', async (emailConfirmed, message) => {
    useState('account').value = { ...AICHA, emailConfirmed }
    await mountSuspended(App, { route: '/connexion?reinitialise=1' })
    const tile = await mountSuspended(ListingTile, { props: { listing: makeListing() } })
    expect(tile.get('.tile__save').attributes('href')).toBeUndefined()
    await tile.get('.tile__save').trigger('click')

    await vi.waitFor(() => expect(toast()).toBe(message))
  })

  it('an alert is a button, never the sign-in link', async () => {
    expect((await mountSuspended(EmptyState, { props: alert })).get('a[href="/connexion"]').text()).toBe('Créer une alerte')
    useState('account').value = AICHA
    const signedIn = await mountSuspended(EmptyState, { props: alert })

    expect(signedIn.find('a[href="/connexion"]').exists()).toBe(false)
    expect(signedIn.findAll('button').map(element => element.text())).toContain('Créer une alerte')
  })
})
