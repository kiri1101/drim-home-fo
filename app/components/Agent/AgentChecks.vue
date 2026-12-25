<script setup lang="ts">
import type { PublishCheck } from '~/utils/publish-checks'

defineProps<{ checks: PublishCheck[] }>()
const SIGNS = { ok: ['✓', 'Prêt : '], missing: ['✕', 'À faire : '], waiting: ['…', 'En cours : '] } as const
</script>

<template>
  <ul class="checks">
    <li v-for="check in checks" :key="check.about" :class="`checks__${check.state}`">
      <span aria-hidden="true">{{ SIGNS[check.state][0] }}</span>
      <span><span class="visually-hidden">{{ SIGNS[check.state][1] }}</span>{{ check.text }}<small v-if="check.detail">{{ check.detail }}</small></span>
    </li>
  </ul>
</template>

<style>
.checks {
  display: grid;
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
}
.checks li {
  position: relative;
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr);
  gap: var(--space-2);
  overflow-wrap: anywhere;
}
.checks small {
  display: block;
  color: var(--color-muted);
  font-size: var(--text-xs);
}
.checks__missing > span:first-child {
  color: var(--color-danger);
  font-weight: 700;
}
</style>
