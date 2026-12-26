<script setup lang="ts">
import type { OwnListing } from '#shared/types/agent'

const props = defineProps<{ listing: OwnListing, kept?: boolean }>()

const cover = computed(() => coverOf(props.listing.property.media))
const price = computed(() => formatPrice(props.listing.price, props.listing.type))
</script>

<template>
  <BaseCard class="lrow">
    <slot name="before" />
    <PhotoFrame :src="previewOf(cover)" :media="cover" ratio="4 / 3" decorative />
    <div class="lrow__text">
      <b>{{ listing.property.title }}</b>
      <span>{{ price.amount }} {{ price.unit }}</span>
      <span class="fineprint">{{ listingFacts(listing) }}</span>
      <span v-if="listing.status === 'active' && listing.saves_count !== undefined" class="fineprint">{{ popularity(listing) }}</span>
      <span v-if="kept" class="lrow__kept"><i class="pi pi-check" aria-hidden="true" /> À garder</span>
    </div>
    <div v-if="$slots.default" class="lrow__actions"><slot /></div>
  </BaseCard>
</template>

<style>
.lrow {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr) auto;
  gap: var(--space-3) var(--space-4);
  align-items: center;
  padding: var(--space-3);
}
.lrow .photo {
  border-radius: var(--radius-input);
}
.lrow__text {
  display: grid;
  gap: 2px;
  min-width: 0;
  overflow-wrap: anywhere;
}
.lrow__kept {
  font-size: var(--text-xs);
  font-weight: 600;
}
.lrow__actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
}
@media (max-width: 767.98px) {
  .lrow {
    grid-template-columns: 88px minmax(0, 1fr);
  }
  .lrow__actions {
    grid-column: 1 / -1;
    justify-content: flex-start;
  }
}
</style>
