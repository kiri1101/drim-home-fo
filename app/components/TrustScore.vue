<script setup lang="ts">
/**
 * The agent's trust score — the only teal on a tile. An agent without a score
 * shows nothing: "Confiance 0" would state something false.
 */
const props = defineProps<{ score?: string | null }>();
const value = computed(() => trustValue(props.score));
</script>

<template>
  <span
    v-if="value !== null"
    class="score"
    :aria-label="`Score de confiance : ${value} sur 100`"
  >
    Confiance {{ value }}
  </span>
</template>

<style scoped>
.score {
  display: inline-flex;
  align-items: baseline;
  gap: var(--space-1);
  color: var(--color-trust);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
