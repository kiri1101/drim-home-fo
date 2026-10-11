<script setup lang="ts">
import type { MarketType } from '#shared/types/api'
import type { NameIndex } from '#shared/utils/labels'
import type { SearchQuery } from '#shared/utils/search-query'
import type { FilterGroup } from '~/utils/search-ui'

/**
 * The sticky filter strip. Each chip states its filter's value when one is
 * set and opens the sheet at that group. Below lg the chips collapse into one
 * "Filtres" button with a count — six chips and a sort do not fit a phone.
 */
const props = defineProps<{ query: SearchQuery, names: NameIndex }>()
const emit = defineEmits<{ open: [group: FilterGroup | null], type: [type: MarketType] }>()

const MARKETS = [{ value: 'rent', label: 'Louer' }, { value: 'sale', label: 'Acheter' }]

const typeChip = computed(() => props.query.property_type_id === undefined ? 'Type' : (props.names.propertyTypes.get(props.query.property_type_id) ?? 'Type'))
const bedroomsChip = computed(() => {
  const label = bedroomsLabel(props.query.min_bedrooms, props.query.max_bedrooms)
  return label === null ? 'Chambres' : label.charAt(0).toUpperCase() + label.slice(1)
})
const furnishedChip = computed(() => props.query.is_furnished === false ? 'Non meublé' : 'Meublé')
const amenitiesChip = computed(() => props.query.amenity_ids?.length ? `Équipements (${props.query.amenity_ids.length})` : 'Équipements')
const count = computed(() => activeFilterCount(props.query))
</script>

<template>
  <div class="filterbar">
    <div class="wrap filters">
      <SegmentedControl :model-value="query.type" name="type" legend="Type d’annonce" :options="MARKETS" @update:model-value="emit('type', $event as MarketType)" />
      <BaseChip :active="query.property_type_id !== undefined" aria-haspopup="dialog" @click="emit('open', 'property_type')">{{ typeChip }}</BaseChip>
      <BaseChip :active="query.min_price !== undefined || query.max_price !== undefined" aria-haspopup="dialog" @click="emit('open', 'price')">{{ priceChipLabel(query) }}</BaseChip>
      <BaseChip :active="query.min_bedrooms !== undefined || query.max_bedrooms !== undefined" aria-haspopup="dialog" @click="emit('open', 'bedrooms')">{{ bedroomsChip }}</BaseChip>
      <BaseChip v-if="query.type === 'rent'" :active="query.is_furnished !== undefined" aria-haspopup="dialog" @click="emit('open', 'amenities')">{{ furnishedChip }}</BaseChip>
      <BaseChip :active="(query.amenity_ids?.length ?? 0) > 0" aria-haspopup="dialog" @click="emit('open', 'amenities')">{{ amenitiesChip }}</BaseChip>
      <span class="grow" />
      <BaseChip aria-haspopup="dialog" @click="emit('open', 'sort')">Tri : {{ sortLabel(query) }}</BaseChip>
      <BaseButton class="filters__sheet" aria-haspopup="dialog" @click="emit('open', null)">
        Filtres <span v-if="count > 0" class="filters__count">{{ count }}</span>
      </BaseButton>
    </div>
  </div>
</template>

<style scoped>
.filterbar{position:sticky;top:0;z-index:5;background:color-mix(in srgb,var(--color-shell) 92%,transparent);backdrop-filter:blur(6px);border-bottom:1px solid var(--color-hairline)}
.filters{display:flex;gap:var(--space-2);align-items:center;padding-block:var(--space-3)}
.filters .filters__sheet{display:none;flex:none}
.filters__count{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border-radius:var(--radius-chip);background:var(--color-action);color:var(--color-surface);font-size:var(--text-xs);font-weight:600}
@media (max-width:1023.98px){
  .filters .chip,.filters .grow{display:none}
  .filters .filters__sheet{display:inline-flex}
}
</style>
