<script setup lang="ts">
import type { RouteLocationRaw } from "vue-router";

/**
 * The mockup's `.btn`. Navigation renders as a real link — it works without
 * JavaScript and opens in a new tab — and everything else as a button.
 */
const props = withDefaults(
  defineProps<{
    to?: RouteLocationRaw;
    variant?: "default" | "primary" | "ghost";
    block?: boolean;
    type?: "button" | "submit";
  }>(),
  { to: undefined, variant: "default", block: false, type: "button" },
);

const classes = computed(() => [
  "btn",
  {
    "btn--primary": props.variant === "primary",
    "btn--ghost": props.variant === "ghost",
    "btn--block": props.block,
  },
]);
</script>

<template>
  <NuxtLink v-if="to !== undefined" :to="to" :class="classes">
    <slot />
  </NuxtLink>
  <button v-else :type="type" :class="classes"><slot /></button>
</template>

<style scoped>
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: var(--tap-control);
  padding: 0 var(--space-4);
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
  background: var(--color-surface);
  color: var(--color-ink);
  font: 600 var(--text-sm)/1 var(--font-ui);
  text-decoration: none;
  cursor: pointer;
  transition:
    background 140ms ease-out,
    border-color 140ms ease-out;
}
.btn:hover {
  border-color: var(--color-ink);
}
.btn--primary {
  background: var(--color-action);
  border-color: var(--color-action);
  color: var(--color-surface);
}
.btn--primary:hover {
  background: #a6350a;
  border-color: #a6350a;
}
.btn--ghost {
  background: transparent;
  border-color: transparent;
  color: var(--color-action);
}
.btn:disabled {
  opacity: 0.55;
  cursor: default;
}
.btn--block {
  display: flex;
  width: 100%;
}
</style>
