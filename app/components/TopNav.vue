<script setup lang="ts">
/**
 * Home: identity, the three destinations and the account actions on one row.
 * Search and listing pages: identity and account on top, the place being
 * searched on its own full-width row underneath (the default slot) — there the
 * search field is the page's subject, not a nav item.
 */
defineProps<{ variant: "home" | "search" }>();
</script>

<template>
  <header :class="['topnav', { 'topnav--stack': variant === 'search' }]">
    <div class="flex justify-between w-full">
      <NuxtLink to="/" class="wordmark">DrymHome</NuxtLink>

      <nav class="topnav__row gap-6">
        <div
          v-if="variant === 'home'"
          class="nav-links"
          aria-label="Navigation principale"
        >
          <NuxtLink to="/recherche" class="text-muted hover:text-action">
            Explorer
          </NuxtLink>
          <NuxtLink to="/#agents" class="text-muted hover:text-action">
            Pour les agents
          </NuxtLink>
          <NuxtLink to="/tarifs" class="text-muted hover:text-action">
            Tarifs
          </NuxtLink>
        </div>

        <BaseButton to="/connexion">Se connecter</BaseButton>
      </nav>
    </div>

    <slot />
  </header>
</template>

<style scoped>
.topnav {
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: var(--space-3) var(--space-4);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-hairline);
}
.topnav--stack {
  flex-direction: column;
  align-items: stretch;
  gap: var(--space-3);
}
.topnav__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}
.wordmark {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  font-family: var(--font-display);
  font-weight: 700;
  font-size: var(--text-xl);
  color: inherit;
  text-decoration: none;
}
.nav-links {
  display: flex;
  gap: var(--space-4);
}
.nav-links a {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  text-decoration: none;
}
@media (max-width: 767.98px) {
  .nav-links {
    display: none;
  }
}
@media (max-width: 639.98px) {
  .topnav__row {
    gap: var(--space-2);
  }
}
</style>
