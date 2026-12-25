<script setup lang="ts">
/**
 * Home: identity, the three destinations and the account actions on one row.
 * Search and listing pages: identity and account on top, the place being
 * searched on its own full-width row underneath (the default slot) — there the
 * search field is the page's subject, not a nav item. Wherever the links are
 * not shown, the menu button beside the wordmark (NavMenu) opens them.
 */
defineProps<{ variant: "home" | "search" | "account" }>();

const route = useRoute();
const { signInLink, agentLink } = useAccountLinks();
const { account, signOutFailed, sessionLeftOpen, suspended } = useAccount();
const toConfirm = computed(() => account.value?.emailConfirmed === false && route.path !== '/email-confirme');
</script>

<template>
  <div>
    <header :class="['topnav', { 'topnav--stack': variant === 'search' }]">
      <div class="flex justify-between w-full">
        <div class="topnav__brand">
          <span :class="['topnav__menu', { 'topnav__menu--always': variant !== 'home' }]">
            <NavMenu />
          </span>
          <NuxtLink to="/" class="wordmark">DrymHome</NuxtLink>
        </div>

        <nav class="topnav__row gap-6">
          <div
            v-if="variant === 'home'"
            class="nav-links"
            aria-label="Navigation principale"
          >
            <NuxtLink to="/recherche" class="text-muted hover:text-action">
              Explorer
            </NuxtLink>
            <NuxtLink :to="agentLink.to" class="text-muted hover:text-action">
              {{ agentLink.label }}
            </NuxtLink>
            <NuxtLink to="/tarifs" class="text-muted hover:text-action">
              Tarifs
            </NuxtLink>
          </div>

          <AccountMenu v-if="account" />
          <BaseButton v-else-if="route.path !== '/connexion'" :to="signInLink">Se connecter</BaseButton>
        </nav>
      </div>

      <slot />
    </header>
    <p v-if="signOutFailed" class="notice" role="alert">La déconnexion n’a pas abouti : vous êtes toujours connecté sur cet appareil. Réessayez.</p>
    <p v-if="sessionLeftOpen" class="notice" role="alert">Vous êtes déconnecté de cet appareil, mais nous n’avons pas pu fermer votre session sur nos serveurs. Par sécurité, reconnectez-vous puis choisissez « Se déconnecter partout » dans « Mon compte ».</p>
    <p v-if="suspended" class="notice" role="alert">{{ gateCopy('ACCOUNT_SUSPENDED') }}</p>
    <EmailConfirmationBanner v-if="toConfirm" />
  </div>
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
.topnav__brand {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}
/* The menu button stands in for the links wherever they are not shown: below md on the home page, at every width on the search pages, which have none. */
.topnav__menu {
  display: none;
}
.topnav__menu--always {
  display: inline-flex;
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
  justify-content: center;
  min-height: 44px;
  min-width: 44px;
  text-decoration: none;
}
@media (max-width: 767.98px) {
  .nav-links {
    display: none;
  }
  .topnav__menu {
    display: inline-flex;
  }
}
@media (max-width: 639.98px) {
  .topnav__row {
    gap: var(--space-2);
  }
}
</style>
