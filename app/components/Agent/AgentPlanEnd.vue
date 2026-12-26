<script setup lang="ts">
import type { LastPlanEnd, PlanEnd } from '#shared/types/agent'

const props = defineProps<{ end: PlanEnd | null, last: LastPlanEnd | null, active: number, limit: number | null }>()

const coming = computed(() => planEndNotice(props.end, props.active))
const past = computed(() => lastPlanEndNotice(props.last, slotsLeft(props.active, props.limit) === 0))
const notice = computed(() => coming.value ?? past.value)
</script>

<template>
  <BaseCard v-if="notice" as="section" class="planend" aria-labelledby="fin-titre">
    <h2 id="fin-titre">{{ notice.title }}</h2>
    <p>{{ notice.text }}</p>
    <div v-if="coming?.action === 'choose'"><BaseButton variant="primary" to="/agent/annonces/garder">Choisir mes annonces</BaseButton></div>
    <div v-else-if="coming?.action === 'change'"><BaseButton to="/agent/annonces/garder">Changer mon choix</BaseButton></div>
    <div v-else-if="coming === null"><BaseButton :to="{ path: '/agent/annonces', query: { etat: 'brouillons' } }">Voir mes brouillons</BaseButton></div>
  </BaseCard>
</template>

<style scoped>
.planend {
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4);
  border-left: 4px solid var(--color-warning);
}
.planend h2 {
  margin: 0;
  color: var(--color-warning);
  font-family: inherit;
  font-size: inherit;
  font-weight: 600;
  overflow-wrap: anywhere;
}
</style>
