<script setup lang="ts">
import type { MapResponse } from '#shared/types/api'
import type { SearchQuery } from '#shared/utils/search-query'

/**
 * The map and the pins that feed it. The pins are fetched here, on the client
 * only, so 500 of them never ride in the HTML payload, and not at all until
 * the map is wanted: the page mounts this component lazily.
 */
const props = defineProps<{ query: SearchQuery, center: [number, number], zoom: number }>()
const emit = defineEmits<{ select: [id: string] }>()

const NO_PINS: MapResponse['data'] = []

const { data, error } = useFetch<MapResponse>('/api/listings/map', {
  query: computed(() => toFetchQuery(toMapQuery(props.query))),
  server: false,
  lazy: true,
})

/** The pins could not be loaded: the map says so, and the list beside it still works. */
const pinsUnavailable = computed(() => Boolean(error.value))
</script>

<template>
  <MapPanel :pins="data?.data ?? NO_PINS" :center="center" :zoom="zoom" :pins-unavailable="pinsUnavailable" @select="id => emit('select', id)" />
</template>
