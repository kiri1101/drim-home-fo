<script setup lang="ts">
/** The mockup's `.card`: a surface with a hairline — structure, not a shadow. */
withDefaults(defineProps<{ as?: string }>(), { as: "div" });
</script>

<template>
  <component :is="as" class="card"><slot /></component>
</template>

<style scoped>
.card {
  background: var(--color-surface);
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-card);
  overflow: hidden;
}
</style>
