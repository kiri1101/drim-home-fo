<script setup lang="ts">
defineProps<{ title: string, lede?: string }>()
defineSlots<{ default(): unknown, brand?(): unknown }>()
</script>

<template>
  <main :class="['auth', { 'auth--plain': !$slots.brand }]">
    <aside v-if="$slots.brand" class="auth__brand">
      <slot name="brand" />
    </aside>
    <div class="auth__panel">
      <BaseCard class="auth__card">
        <NuxtLink v-if="$slots.brand" to="/" class="auth__wordmark">DrymHome</NuxtLink>
        <h1 class="auth__title">{{ title }}</h1>
        <p v-if="lede" class="auth__lede">{{ lede }}</p>
        <slot />
      </BaseCard>
    </div>
  </main>
</template>

<style scoped>
.auth {
  display: grid;
  grid-template-columns: 1fr 1fr;
  min-height: calc(100vh - 70px);
}
.auth--plain {
  grid-template-columns: 1fr;
  min-height: 0;
}
.auth__brand {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: var(--space-5);
  padding: var(--space-7);
  border-right: 1px solid var(--color-hairline);
  background: var(--color-surface);
}
.auth__brand :deep(h2) {
  max-width: 15ch;
  font-size: var(--text-3xl);
}
.auth__brand :deep(ul) {
  display: grid;
  gap: var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
}
.auth__brand :deep(li) {
  display: grid;
  gap: var(--space-1);
  justify-items: start;
  color: var(--color-muted);
}
.auth__panel {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  min-width: 0;
  padding: var(--space-6) var(--space-4);
}
.auth__card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
  width: 100%;
  max-width: 420px;
  padding: var(--space-5);
}
.auth__card :deep(form) {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
}
.auth__wordmark {
  display: none;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: var(--text-xl);
  color: inherit;
  text-decoration: none;
}
.auth__title {
  font-size: var(--text-2xl);
}
.auth__lede {
  overflow-wrap: anywhere;
  margin: calc(-1 * var(--space-2)) 0 0;
  color: var(--color-muted);
}
@media (max-width: 1023.98px) {
  .auth {
    grid-template-columns: 1fr;
    min-height: 0;
  }
  .auth__brand {
    display: none;
  }
  .auth__wordmark {
    display: flex;
  }
}
@media (max-width: 639.98px) {
  .auth__panel {
    padding: var(--space-4) var(--space-3);
  }
  .auth__card {
    padding: var(--space-4);
  }
}
</style>
