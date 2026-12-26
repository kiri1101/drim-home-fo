<script setup lang="ts">
import Checkbox from 'primevue/checkbox'
import type { OwnListing } from '#shared/types/agent'

const picked = defineModel<string[]>({ required: true })
defineProps<{ listing: OwnListing, disabled: boolean }>()

const PT = { root: { class: 'pick' }, input: { class: 'pick__input' }, box: { class: 'pick__box' }, icon: { class: 'pick__icon' } }
</script>

<template>
  <component :is="$slots.default ? 'div' : 'label'" :class="['pickrow', { 'pickrow--off': disabled }]">
    <AgentListingRow :listing="listing">
      <template #before>
        <Checkbox v-model="picked" :value="listing.id" :disabled="disabled" :aria-label="listing.property.title" :pt="PT" />
      </template>
      <template v-if="$slots.default" #default><slot /></template>
    </AgentListingRow>
  </component>
</template>

<style>
.pickrow {
  display: block;
}
label.pickrow {
  cursor: pointer;
}
label.pickrow--off {
  cursor: default;
}
.pickrow .lrow {
  grid-template-columns: 24px 96px minmax(0, 1fr) auto;
}
.pick {
  position: relative;
  display: grid;
  width: 22px;
  height: 22px;
}
.pick__input {
  position: absolute;
  inset: -11px;
  z-index: 1;
  width: 44px;
  height: 44px;
  margin: 0;
  opacity: 0;
  cursor: inherit;
}
.pick__box {
  display: grid;
  place-items: center;
  border: 1px solid var(--color-border-control);
  border-radius: var(--radius-chip);
  background: var(--color-surface);
  color: var(--color-surface);
}
.pick[data-p-checked='true'] .pick__box {
  border-color: var(--color-ink);
  background: var(--color-ink);
}
.pick[data-p-disabled='true'] .pick__box {
  border-style: dashed;
}
.pick__input:focus-visible + .pick__box {
  outline: 2px solid var(--color-action);
  outline-offset: 2px;
}
.pick__icon {
  width: 12px;
  height: 12px;
}
@media (max-width: 767.98px) {
  .pickrow .lrow {
    grid-template-columns: 24px 72px minmax(0, 1fr);
  }
}
</style>
