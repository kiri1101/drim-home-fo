<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";

/**
 * The mockup's `.chip`. A toggle announces its state with aria-pressed; a
 * chip that only displays a value (amenities on a listing) renders as a span.
 */
const props = withDefaults(
  defineProps<{
    active?: boolean;
    to?: RouteLocationRaw;
    toggle?: boolean;
    as?: "button" | "span";
  }>(),
  { active: false, to: undefined, toggle: false, as: "button" },
);

const classes = computed(() => ["chip", { "chip--on": props.active }]);
</script>

<template>
  <NuxtLink v-if="to !== undefined" :to="to" :class="classes">
    <slot />
  </NuxtLink>
  <span v-else-if="as === 'span'" :class="classes">
    <slot />
  </span>
  <button
    v-else
    type="button"
    :class="classes"
    :aria-pressed="toggle ? active : undefined"
  >
    <slot />
  </button>
</template>

<style scoped>
.chip {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-height: 25px;
  min-width: 44px;
  justify-content: center;
  padding: 0 var(--space-3);
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-chip);
  background: var(--color-surface);
  color: var(--color-muted);
  font: inherit;
  font-size: var(--text-xs);
  white-space: nowrap;
  text-decoration: none;
  transition-duration: 200ms;
  transition-timing-function: linear;
  transition-property:
    color,
    background-color,
    border-color,
    outline-color,
    text-decoration-color,
    fill,
    stroke,
    --tw-gradient-from,
    --tw-gradient-via,
    --tw-gradient-to,
    opacity,
    box-shadow,
    transform,
    translate,
    scale,
    rotate,
    filter,
    -webkit-backdrop-filter,
    backdrop-filter,
    display,
    content-visibility,
    overlay,
    pointer-events;
  transition-timing-function: var(
    linear,
    var(--default-transition-timing-function)
  );
  transition-duration: var(200ms, var(--default-transition-duration));
  &:hover {
    background: var(--color-action);
    color: var(--color-surface);
  }
}
button.chip,
a.chip {
  cursor: pointer;
}
.chip--on {
  background: var(--color-ink);
  border-color: var(--color-ink);
  color: var(--color-surface);
}
</style>
