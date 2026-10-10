<script setup lang="ts">
/**
 * Renting and buying are peers, so both stay visible (Phase A). Built on
 * native radios: arrow keys move between options and a GET form submits the
 * value with no JavaScript.
 */
const model = defineModel<string>({ required: true })

defineProps<{
  name: string
  legend: string
  options: Array<{ value: string, label: string }>
}>()
</script>

<template>
  <fieldset class="segmented">
    <legend class="visually-hidden">{{ legend }}</legend>
    <label v-for="option in options" :key="option.value" :class="{ 'is-on': model === option.value }">
      <input v-model="model" type="radio" :name="name" :value="option.value" class="visually-hidden">
      {{ option.label }}
    </label>
  </fieldset>
</template>

<style scoped>
.segmented{display:inline-flex;flex:none;margin:0;padding:0;min-inline-size:0;border:1px solid var(--color-border-control);border-radius:var(--radius-input);overflow:hidden;background:var(--color-surface)}
.segmented label{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 var(--space-4);font-size:var(--text-sm);color:var(--color-muted);white-space:nowrap;cursor:pointer}
.segmented label.is-on{background:var(--color-ink);color:var(--color-surface);font-weight:600}
.segmented label:has(input:focus-visible){outline:2px solid var(--color-action);outline-offset:-2px}
</style>
