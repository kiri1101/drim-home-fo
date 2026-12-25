<script setup lang="ts">
import ConfirmDialog from 'primevue/confirmdialog'

const PT = {
  mask: { class: 'confirm__mask' },
  root: { class: 'confirm' },
  header: { class: 'confirm__head' },
  title: { class: 'confirm__title' },
  footer: { class: 'confirm__foot' },
  pcRejectButton: { root: { class: 'confirm__button' } },
  pcAcceptButton: { root: { class: 'confirm__button confirm__button--primary' } },
}
</script>

<template>
  <ConfirmDialog :pt="PT" :closable="false" :draggable="false" />
</template>

<style>
.confirm__mask {
  padding: var(--space-4);
  background: color-mix(in srgb, var(--color-ink) 45%, transparent);
}
.confirm {
  display: grid;
  gap: var(--space-4);
  width: min(420px, 100%);
  padding: var(--space-5);
  border-radius: var(--radius-card);
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: var(--shadow-overlay);
}
.confirm__title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: var(--text-xl);
}
.confirm__foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-3);
}
.confirm__button {
  min-height: 44px;
  padding: 0 var(--space-4);
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
  background: var(--color-surface);
  color: var(--color-ink);
  font: 600 var(--text-sm)/1 var(--font-ui);
  cursor: pointer;
}
.confirm__button--primary {
  border-color: var(--color-action);
  background: var(--color-action);
  color: var(--color-surface);
}
</style>
