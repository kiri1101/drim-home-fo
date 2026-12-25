<script setup lang="ts">
import SelectButton from "primevue/selectbutton";

/**
 * Renting and buying are peers, so both stay visible (Phase A). PrimeVue's
 * SelectButton, unstyled: a labelled group of toggle buttons, one of them
 * always pressed. It needs JavaScript, so it takes no part in a plain GET
 * form.
 */
const model = defineModel<string>({ required: true });

defineProps<{
  legend: string;
  options: Array<{ value: string; label: string }>;
  block?: boolean;
}>();

const PT = { pcToggleButton: { root: { class: "segmented__option" } } };
</script>

<template>
  <SelectButton
    v-model="model"
    :options="options"
    optionLabel="label"
    optionValue="value"
    :allowEmpty="false"
    :aria-label="legend"
    :class="['segmented', { 'segmented--block': block }]"
    :pt="PT"
  />
</template>

<style scoped>
.segmented {
  display: inline-flex;
  flex: none;
  margin: 0;
  padding: 0;
  min-inline-size: 0;
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-input);
  overflow: hidden;
  background: var(--color-surface);
}
.segmented.segmented--block {
  display: flex;
}
.segmented.segmented--block :deep(.segmented__option) {
  min-width: 0;
  padding: var(--space-2) var(--space-3);
  line-height: 1.3;
  text-align: center;
  white-space: normal;
}
/* PrimeVue renders the buttons, so they carry no scope attribute of ours: :deep reaches them. */
.segmented :deep(.segmented__option) {
  display: inline-flex;
  /* Equal shares when a parent stretches the control (the home search bar on a phone). */
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  min-height: var(--tap-control);
  padding: 0 var(--space-4);
  border-radius: 0;
  font-size: var(--text-sm);
  color: var(--color-muted);
  white-space: nowrap;
  cursor: pointer;
}
.segmented :deep(.segmented__option[aria-pressed="true"]) {
  background: var(--color-ink);
  color: var(--color-surface);
  font-weight: 600;
}
.segmented :deep(.segmented__option:focus-visible) {
  outline: 2px solid var(--color-action);
  outline-offset: -2px;
}
</style>
