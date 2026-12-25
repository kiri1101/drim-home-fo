<script setup lang="ts">
import Toast from 'primevue/toast'

const PT = {
  root: { class: 'toasts' },
  message: { class: 'toast' },
  messageContent: { class: 'toast__content' },
  closeButton: { class: 'toast__close' },
}
</script>

<template>
  <NuxtRouteAnnouncer />
  <NuxtPage />
  <Toast position="bottom-center" :close-button-props="{ 'aria-label': 'Fermer' }" :pt="PT" />
</template>

<style>
.toasts {
  width: min(420px, calc(100vw - 2 * var(--space-4)));
  transform: translateX(-50%);
}
.toast {
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-card);
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: var(--shadow-overlay);
}
.toast__content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
}
.toast__close {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border: 0;
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
}
@media (max-width: 767.98px) {
  .toasts {
    transform: translate(-50%, -72px);
  }
}
</style>
