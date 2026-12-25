<script setup lang="ts">
import ProgressBar from 'primevue/progressbar'

const props = defineProps<{ used: number, limit: number, label: string }>()
const share = computed(() => props.limit === 0 ? 100 : Math.min(100, Math.round(props.used / props.limit * 100)))
const PT = { root: { class: 'places' }, value: { class: 'places__value' } }
</script>

<template>
  <ProgressBar :value="share" :show-value="false" :aria-label="label" :aria-valuetext="label" :pt="PT" />
</template>

<style>
.places {
  height: 8px;
  overflow: hidden;
  border-radius: var(--radius-chip);
  background: var(--color-hairline);
}
.places__value {
  height: 100%;
  background: var(--color-ink);
}
</style>
