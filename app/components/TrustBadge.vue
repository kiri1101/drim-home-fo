<script setup lang="ts">
/** A verification fact ("Identité vérifiée", "Enregistré"), in the reserved trust colour. */
defineProps<{ label: string }>()
</script>

<template>
  <span class="badge-trust"><span aria-hidden="true">✓</span> {{ label }}</span>
</template>

<style scoped>
.badge-trust{display:inline-flex;align-items:center;gap:var(--space-1);padding:2px var(--space-2);border-radius:var(--radius-chip);background:color-mix(in srgb,var(--color-trust) 12%,var(--color-surface));color:var(--color-trust);font-size:var(--text-xs);font-weight:600}
</style>
