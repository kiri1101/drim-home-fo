<script setup lang="ts">
import type { Map as MapLibreMap, Marker } from 'maplibre-gl'
import type { MapPin } from '#shared/types/api'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'

/**
 * WebGL cannot render during SSR, so the map mounts after hydration inside a
 * box already sized to its final dimensions (the page wraps it in ClientOnly
 * with a same-size fallback). MapLibre is imported on demand, keeping it out
 * of every page's initial JavaScript. Only pins inside the current view get a
 * DOM marker, which keeps 500 pins workable on a phone. Below xl the panel
 * starts hidden and is revealed by the "Carte" button, so it watches its own
 * size: MapLibre only tracks the window, and a map created at zero size
 * stays blank until told to resize.
 *
 * MapLibre finds its worker with a `new URL()` that the bundler cannot see, so
 * the build would not ship it: the worker file is imported as an asset URL and
 * handed over explicitly. Without it the worker request 404s and tile parsing
 * has nowhere to run off the main thread. `search.spec.ts` checks that the
 * worker is served and that it runs.
 */
const props = defineProps<{ pins: MapPin[], center: [number, number], zoom: number, pinsUnavailable?: boolean }>()
const emit = defineEmits<{ select: [id: string] }>()

const { public: { mapStyleUrl } } = useRuntimeConfig()
const hovered = useHoveredListing()
const container = ref<HTMLDivElement | null>(null)
const failed = ref(false)

let map: MapLibreMap | null = null
let MarkerClass: typeof Marker | null = null
let resizer: ResizeObserver | null = null
let ready = false
const markers = new Map<string, Marker>()

function pinElement(pin: MapPin): HTMLElement {
  const element = document.createElement('button')
  element.type = 'button'
  element.className = 'pin'
  element.textContent = formatPinPrice(pin.price)
  const price = formatPrice(pin.price, pin.type)
  element.setAttribute('aria-label', `${price.amount} ${price.unit}, voir l’annonce`)
  element.addEventListener('click', () => emit('select', pin.id))
  return element
}

function renderMarkers(): void {
  if (map === null || MarkerClass === null) {
    return
  }
  const bounds = map.getBounds()
  const visible = new Set<string>()
  for (const pin of props.pins) {
    const position: [number, number] = [Number(pin.lng), Number(pin.lat)]
    if (!bounds.contains(position)) {
      continue
    }
    visible.add(pin.id)
    if (!markers.has(pin.id)) {
      const marker = new MarkerClass({ element: pinElement(pin) }).setLngLat(position).addTo(map)
      marker.getElement().classList.toggle('pin--hot', hovered.value === pin.id)
      markers.set(pin.id, marker)
    }
  }
  for (const [id, marker] of markers) {
    if (!visible.has(id)) {
      marker.remove()
      markers.delete(id)
    }
  }
}

onMounted(async () => {
  try {
    const maplibre = await import('maplibre-gl')
    MarkerClass = maplibre.Marker
    maplibre.setWorkerUrl(workerUrl)
    map = new maplibre.Map({
      container: container.value as HTMLDivElement,
      style: mapStyleUrl,
      center: props.center,
      zoom: props.zoom,
      // City scale only: below zoom 9 the style switches to raster relief tiles.
      minZoom: 9,
      maxZoom: 17,
      dragRotate: false,
      attributionControl: { compact: true },
    })
    map.on('load', () => {
      ready = true
      failed.value = false
      renderMarkers()
    })
    map.on('moveend', renderMarkers)
    // A tile that fails after the map is up is not a failed map: only an error
    // before `load` (the style itself did not arrive) leaves the panel unusable.
    map.on('error', () => {
      if (!ready) {
        failed.value = true
      }
    })
    if (typeof ResizeObserver !== 'undefined' && container.value !== null) {
      resizer = new ResizeObserver(() => map?.resize())
      resizer.observe(container.value)
    }
  } catch {
    failed.value = true
  }
})

/** Follows a new place by value: a new array with equal values must not undo the user's panning. */
watch(() => `${props.center[0]},${props.center[1]},${props.zoom}`, () => {
  map?.jumpTo({ center: props.center, zoom: props.zoom })
})

watch(() => props.pins, () => {
  markers.forEach(marker => marker.remove())
  markers.clear()
  renderMarkers()
})

watch(hovered, (id, previous) => {
  if (previous) {
    markers.get(previous)?.getElement().classList.remove('pin--hot')
  }
  if (id) {
    markers.get(id)?.getElement().classList.add('pin--hot')
  }
})

onBeforeUnmount(() => {
  resizer?.disconnect()
  map?.remove()
  map = null
  ready = false
  markers.clear()
})
</script>

<template>
  <div class="mappanel">
    <div ref="container" class="mappanel__canvas" role="region" aria-label="Carte des annonces" />
    <p v-if="failed || pinsUnavailable" class="mappanel__error" role="status">{{ failed ? 'La carte n’a pas pu se charger. La liste reste à jour.' : 'Les annonces n’ont pas pu être placées sur la carte.' }}</p>
  </div>
</template>

<style>
/* Not scoped: MapLibre creates the pin elements outside Vue's render. */
.mappanel{position:relative;height:100%;min-height:320px;border-radius:var(--radius-card);border:1px solid var(--color-hairline);overflow:hidden;background:#F2EDE5}
.mappanel .mappanel__canvas{position:absolute;inset:0}
.mappanel__error{position:absolute;inset:auto var(--space-3) var(--space-3);margin:0;padding:var(--space-2) var(--space-3);border-radius:var(--radius-input);background:var(--color-surface);color:var(--color-ink);font-size:var(--text-sm)}
.pin{padding:4px var(--space-2);border:0;border-radius:var(--radius-chip);background:var(--color-action);color:var(--color-surface);font:600 var(--text-xs)/1.4 var(--font-ui);font-variant-numeric:tabular-nums;cursor:pointer}
.pin--hot{background:var(--color-surface);color:var(--color-action);outline:2px solid var(--color-action);z-index:1}
</style>
