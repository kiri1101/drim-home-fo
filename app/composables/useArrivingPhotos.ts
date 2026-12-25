import type { Listing, ListingResponse, Property } from '#shared/types/api'

export function useArrivingPhotos(listing: () => Listing) {
  const latest = shallowRef<Property | null>(null)
  const property = computed(() => latest.value ?? listing().property)
  const images = computed(() => imagesOf(property.value.media))
  const pending = computed(() => property.value.media_pending_count ?? 0)

  async function refresh(): Promise<void> {
    const asked = listing()
    const answer = await $fetch<ListingResponse>(`/api/listings/${asked.id}`).catch(() => null)
    if (answer !== null && asked === listing()) {
      latest.value = answer.data.property
    }
  }

  watch(listing, () => {
    latest.value = null
  })
  usePhotoPolling(property, () => pending.value, refresh)

  return { images, pending }
}
