import type { OwnListing } from '#shared/types/agent'

export interface Places { active: number, limit: number | null }

export function useListingActions(submit: (action: () => Promise<unknown>) => Promise<void>, after: () => Promise<unknown>) {
  const { asAccount } = useAccount()
  const ask = useAsk()
  const said = useSaid()

  const act = (listing: OwnListing, action: 'publish' | 'conclude' | 'archive') =>
    asAccount($fetch(`/api/agent/listings/${listing.id}/${action}`, { method: 'POST', body: {} }))

  const run = (action: () => Promise<unknown>, done: string) => submit(async () => {
    try {
      await action()
      said(done)
    } finally {
      await after()
    }
  })

  return {
    publish: (listing: OwnListing) => run(() => act(listing, 'publish'), 'Votre annonce est en ligne.'),

    async archive(listing: OwnListing, places: Places): Promise<void> {
      if (await ask({ title: 'Archiver cette annonce ?', text: archiveWarning(places.active, places.limit), yes: 'Archiver' })) {
        await run(() => act(listing, 'archive'), 'Annonce archivée.')
      }
    },

    async conclude(listing: OwnListing): Promise<void> {
      const rented = listing.type === 'rent'
      if (await ask({
        title: rented ? 'Ce bien est loué ?' : 'Ce bien est vendu ?',
        text: 'L’annonce quitte la recherche et passe dans « Louées ou vendues ».',
        yes: rented ? 'Oui, il est loué' : 'Oui, il est vendu',
      })) {
        await run(() => act(listing, 'conclude'), rented ? 'Annonce marquée louée.' : 'Annonce marquée vendue.')
      }
    },

    async remove(listing: OwnListing): Promise<void> {
      if (await ask({ title: 'Supprimer cette annonce ?', text: 'Elle est supprimée définitivement. Le bien et ses photos sont conservés.', yes: 'Supprimer' })) {
        await run(() => asAccount($fetch(`/api/agent/listings/${listing.id}`, { method: 'DELETE' })), 'Annonce supprimée.')
      }
    },
  }
}
