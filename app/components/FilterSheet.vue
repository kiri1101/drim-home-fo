<script setup lang="ts">
import Dialog from 'primevue/dialog'
import type { AmenityCategory, ListingPage, PropertyType } from '#shared/types/api'
import type { SearchQuery } from '#shared/utils/search-query'
import type { FilterGroup } from '~/utils/search-ui'

/**
 * The filter sheet: PrimeVue's Dialog, unstyled and headless (`#container`).
 * PrimeVue brings the behaviour — focus containment, Escape, a dismissable
 * mask, scroll locking and focus returned to the opener — while the markup
 * and every pixel stay ours. Filters are pending until "Voir …" applies them;
 * the button states how many results that will give, so the sheet never sends
 * anyone to an empty page by surprise.
 */
const props = withDefaults(defineProps<{
  open: boolean
  query: SearchQuery
  propertyTypes: PropertyType[]
  amenities: AmenityCategory[]
  focus?: FilterGroup | null
}>(), { focus: null })

const emit = defineEmits<{ close: [], apply: [query: SearchQuery] }>()

const BEDROOMS = [
  { label: 'Studio', min: 0, max: 0 },
  { label: '1', min: 1, max: 1 },
  { label: '2', min: 2, max: 2 },
  { label: '3', min: 3, max: 3 },
  { label: '4+', min: 4, max: undefined },
] as const

const visible = computed({
  get: () => props.open,
  set: (value: boolean) => {
    if (!value) {
      emit('close')
    }
  },
})
const body = ref<HTMLFormElement | null>(null)
const pending = ref<SearchQuery>({ ...props.query })
const count = ref<number | null>(null)
const allAmenities = computed(() => props.amenities.flatMap(category => category.amenities))
const activeLabel = computed(() => {
  const n = activeFilterCount(pending.value)
  return n === 0 ? 'Aucun filtre' : `${n} ${n === 1 ? 'actif' : 'actifs'}`
})
const applyLabel = computed(() => count.value === null ? 'Voir les résultats' : `Voir ${resultHeading(count.value, pending.value.type)}`)

watch(() => props.open, (open) => {
  if (open) {
    pending.value = { ...props.query }
  }
})

/**
 * A headless Dialog gets no initial focus from PrimeVue, so the sheet places
 * it: on the group a chip asked for, else the first control. Deferred one tick
 * on purpose — the Dialog records the opener, to give focus back on close,
 * just after emitting `show`; focusing synchronously here would overwrite it.
 */
function onShow(): void {
  void nextTick(() => {
    const scope = props.focus === null ? body.value : body.value?.querySelector(`[data-group="${props.focus}"]`)
    scope?.querySelector<HTMLElement>('button, input')?.focus()
  })
}

let timer: ReturnType<typeof setTimeout> | undefined
watch(pending, () => {
  // The previous count no longer describes the selection: say nothing rather than something wrong (#53).
  count.value = null
  clearTimeout(timer)
  timer = setTimeout(refreshCount, 250)
}, { deep: true })
onBeforeUnmount(() => clearTimeout(timer))

/**
 * Answers can arrive out of order on a slow network, so only the latest
 * request may write the count: an earlier selection's answer arriving last
 * would otherwise label the button with a count the user no longer asked for (#53).
 */
let latestCount = 0
async function refreshCount(): Promise<void> {
  const request = ++latestCount
  try {
    const page = await $fetch<ListingPage>('/api/listings', { query: toFetchQuery(countQuery(pending.value)) })
    if (request === latestCount) {
      count.value = page.meta.total
    }
  } catch {
    if (request === latestCount) {
      count.value = null
    }
  }
}

function toggleType(id: string): void {
  pending.value.property_type_id = pending.value.property_type_id === id ? undefined : id
}

function chooseBedrooms(choice: (typeof BEDROOMS)[number]): void {
  const same = pending.value.min_bedrooms === choice.min && pending.value.max_bedrooms === choice.max
  pending.value.min_bedrooms = same ? undefined : choice.min
  pending.value.max_bedrooms = same ? undefined : choice.max
}

function toggleAmenity(id: string): void {
  const current = pending.value.amenity_ids ?? []
  pending.value.amenity_ids = current.includes(id) ? current.filter(other => other !== id) : [...current, id]
}

function toggleFurnished(): void {
  pending.value.is_furnished = pending.value.is_furnished === true ? undefined : true
}

function setPrice(field: 'min_price' | 'max_price', event: Event): void {
  const raw = (event.target as HTMLInputElement).value
  const value = Number(raw)
  pending.value[field] = raw === '' || !Number.isFinite(value) || value < 0 ? undefined : value
}

function chooseSort(choice: (typeof SORT_CHOICES)[number]): void {
  pending.value.sort_by = choice.sort_by
  pending.value.sort_direction = choice.sort_direction
}

function clearAll(): void {
  pending.value = { type: props.query.type, location_id: props.query.location_id }
}

function apply(): void {
  emit('apply', compactQuery(pending.value))
}
</script>

<template>
  <Dialog
    v-model:visible="visible"
    modal
    dismissable-mask
    block-scroll
    :draggable="false"
    aria-labelledby="filtersheet-title"
    :pt="{ mask: { class: 'filtersheet-mask' }, root: { class: 'filtersheet' } }"
    @show="onShow"
  >
    <template #container="{ closeCallback }">
      <form ref="body" class="filtersheet__body" novalidate @submit.prevent="apply">
        <span class="filtersheet__grip" aria-hidden="true" />
        <div class="row-between">
          <h2 id="filtersheet-title">Filtres</h2>
          <span class="meta">{{ activeLabel }}</span>
          <BaseButton variant="ghost" aria-label="Fermer les filtres" @click="closeCallback">✕</BaseButton>
        </div>

        <fieldset class="fgroup" data-group="property_type">
          <legend class="fgroup__label">Type de bien</legend>
          <div class="chips">
            <BaseChip v-for="type in propertyTypes" :key="type.id" toggle :active="pending.property_type_id === type.id" @click="toggleType(type.id)">{{ type.name }}</BaseChip>
          </div>
        </fieldset>

        <fieldset class="fgroup" data-group="price">
          <legend class="fgroup__label">{{ pending.type === 'rent' ? 'Prix par mois' : 'Prix' }}</legend>
          <div class="range">
            <label class="input"><span class="visually-hidden">Prix minimum, en FCFA</span>
              <input type="number" inputmode="numeric" min="0" step="5000" placeholder="Minimum" :value="pending.min_price ?? ''" @input="setPrice('min_price', $event)">
            </label>
            <span class="meta">à</span>
            <label class="input"><span class="visually-hidden">Prix maximum, en FCFA</span>
              <input type="number" inputmode="numeric" min="0" step="5000" placeholder="Maximum" :value="pending.max_price ?? ''" @input="setPrice('max_price', $event)">
            </label>
          </div>
        </fieldset>

        <fieldset class="fgroup" data-group="bedrooms">
          <legend class="fgroup__label">Chambres</legend>
          <div class="chips">
            <BaseChip v-for="choice in BEDROOMS" :key="choice.label" toggle :active="pending.min_bedrooms === choice.min && pending.max_bedrooms === choice.max" @click="chooseBedrooms(choice)">{{ choice.label }}</BaseChip>
          </div>
        </fieldset>

        <fieldset class="fgroup" data-group="amenities">
          <legend class="fgroup__label">Équipements</legend>
          <div class="chips">
            <BaseChip v-if="pending.type === 'rent'" toggle :active="pending.is_furnished === true" @click="toggleFurnished">Meublé</BaseChip>
            <BaseChip v-for="amenity in allAmenities" :key="amenity.id" toggle :active="pending.amenity_ids?.includes(amenity.id) ?? false" @click="toggleAmenity(amenity.id)">{{ amenity.name }}</BaseChip>
          </div>
        </fieldset>

        <fieldset class="fgroup" data-group="sort">
          <legend class="fgroup__label">Trier par</legend>
          <div class="chips">
            <BaseChip v-for="choice in SORT_CHOICES" :key="choice.value" toggle :active="sortLabel(pending) === choice.label" @click="chooseSort(choice)">{{ choice.label }}</BaseChip>
          </div>
        </fieldset>

        <hr class="hairline">
        <div class="sheet-actions">
          <BaseButton variant="ghost" @click="clearAll">Tout effacer</BaseButton>
          <BaseButton variant="primary" type="submit">{{ applyLabel }}</BaseButton>
        </div>
      </form>
    </template>
  </Dialog>
</template>

<style>
/* Not scoped: PrimeVue renders the mask and the panel itself, teleported to <body>. */
.filtersheet-mask{position:fixed;inset:0;display:flex;align-items:flex-end;justify-content:center;background:color-mix(in srgb,var(--color-ink) 45%,transparent)}
.filtersheet{display:flex;flex-direction:column;width:100%;max-width:640px;max-height:min(86vh,860px);border-radius:var(--radius-card) var(--radius-card) 0 0;background:var(--color-surface);color:var(--color-ink);box-shadow:var(--shadow-overlay)}
</style>

<style scoped>
.filtersheet__body{display:grid;gap:var(--space-4);min-height:0;overflow:auto;padding:var(--space-4) var(--space-4) 0}
.filtersheet__grip{width:36px;height:4px;border-radius:var(--radius-chip);background:var(--color-hairline);justify-self:center}
.fgroup{display:grid;gap:var(--space-2);margin:0;padding:0;border:0;min-inline-size:0}
.fgroup__label{padding:0;font-weight:600;font-size:var(--text-sm)}
.range{display:flex;align-items:center;gap:var(--space-2);min-width:0}
.range .input{flex:1;min-width:0}
.sheet-actions{position:sticky;bottom:0;display:flex;gap:var(--space-3);align-items:center;background:var(--color-surface);padding-block:var(--space-3) calc(var(--space-3) + env(safe-area-inset-bottom,0px))}
.sheet-actions .btn--primary{flex:1}
</style>
