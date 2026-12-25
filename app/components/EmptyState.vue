<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { MarketType } from '#shared/types/api'
import type { Suggestion } from '~/utils/search-ui'

/**
 * At launch the catalogue is thin and the filter space wide, so this is a
 * likely first result, not an edge case (Phase A). It always offers a way
 * forward: drop the criterion that costs the most, or move one neighbourhood.
 */
const props = defineProps<{
  type: MarketType
  description: string
  relaxations: Suggestion[]
  neighbours: Suggestion[]
  alertTo: RouteLocationRaw
}>()

const alert = useMemberAction('alert', () => props.alertTo)
</script>

<template>
  <section class="empty" aria-labelledby="empty-title">
    <h2 id="empty-title">{{ type === 'rent' ? 'Aucun logement ne correspond' : 'Aucun bien ne correspond' }}</h2>
    <p class="empty__why">{{ description }}</p>

    <div v-if="relaxations.length > 0" class="fgroup">
      <h3 class="fgroup__label">Retirez un critère</h3>
      <div class="suggestions">
        <BaseButton v-for="item in relaxations" :key="item.label" :to="item.to">{{ item.label }} · {{ resultHeading(item.count, type) }}</BaseButton>
      </div>
    </div>

    <div v-if="neighbours.length > 0" class="fgroup">
      <h3 class="fgroup__label">Ou regardez un quartier voisin</h3>
      <div class="suggestions">
        <BaseButton v-for="item in neighbours" :key="item.label" :to="item.to">{{ item.label }} · {{ item.count }}</BaseButton>
      </div>
    </div>

    <p class="empty__why">Vous pouvez aussi être prévenu dès qu’une annonce correspond.</p>
    <div><BaseButton variant="primary" v-bind="alert">Créer une alerte</BaseButton></div>
  </section>
</template>

<style scoped>
.empty{display:grid;gap:var(--space-4);max-width:56ch;padding-block:var(--space-6)}
.empty h2{font-size:var(--text-xl)}
.empty__why{margin:0;color:var(--color-muted)}
.fgroup{display:grid;gap:var(--space-2)}
.fgroup__label{margin:0;font-family:var(--font-ui);font-size:var(--text-sm);font-weight:600}
.suggestions{display:flex;flex-wrap:wrap;gap:var(--space-2)}
</style>
