<script setup lang="ts">
import type { ComponentPublicInstance } from 'vue'
import Button from 'primevue/button'
import Drawer from 'primevue/drawer'

/**
 * The site menu for screens where the top bar has no room for its links: a
 * PrimeVue Drawer, unstyled, opened by a PrimeIcons button. The approved
 * round-2 wireframes drew it as a ☰ toggle; the hi-fi mockup left it out.
 *
 * PrimeVue's Drawer traps focus, closes on Escape or a click outside, and puts
 * focus on its close button when it opens. Unlike its Dialog it does not hand
 * focus back to the button that opened it, so `after-hide` does that here.
 * Where TopNav shows this button is TopNav's decision.
 */
const route = useRoute()
const open = ref(false)
const opener = ref<ComponentPublicInstance | null>(null)

const destinations = computed(() => [
  { to: '/recherche', label: 'Explorer', icon: 'pi-search' },
  { ...agentLink.value, icon: 'pi-briefcase' },
  { to: '/tarifs', label: 'Tarifs', icon: 'pi-tag' },
])
const { signInLink, signUpLink, agentLink } = useAccountLinks()
const { account, signOut } = useAccount()
const accountLinks = computed(() => account.value ? [{ to: '/compte', label: 'Mon compte', icon: 'pi-user' }, { to: '/identite', label: 'Mon identité', icon: 'pi-id-card' }] : [
  { to: signInLink.value, label: 'Se connecter', icon: 'pi-sign-in' },
  { to: signUpLink.value, label: 'Créer un compte', icon: 'pi-user-plus' },
])

/** A chosen destination is the menu's answer: close it, whether or not the page changes. */
watch(() => route.fullPath, () => {
  open.value = false
})

function leave(): void {
  open.value = false
  void signOut().catch(() => undefined)
}

function giveFocusBack(): void {
  const button = opener.value?.$el as HTMLElement | undefined
  button?.focus()
}
</script>

<template>
  <Button
    ref="opener"
    class="navmenu__opener"
    aria-label="Ouvrir le menu"
    aria-haspopup="dialog"
    :aria-expanded="open"
    @click="open = true"
  >
    <i class="pi pi-bars" aria-hidden="true" />
  </Button>

  <Drawer
    v-model:visible="open"
    aria-label="Menu"
    block-scroll
    close-icon="pi pi-times"
    :close-button-props="{ 'aria-label': 'Fermer le menu' }"
    :pt="{
      mask: { class: 'navmenu__mask' },
      root: { class: 'navmenu' },
      header: { class: 'navmenu__head' },
      pcCloseButton: { root: { class: 'navmenu__close' }, label: { class: 'navmenu__close-label' } },
      content: { class: 'navmenu__body' },
    }"
    @after-hide="giveFocusBack"
  >
    <template #header>
      <span class="navmenu__title">DrymHome</span>
    </template>

    <nav aria-label="Navigation principale">
      <ul class="navmenu__list">
        <li v-for="item in destinations" :key="item.to">
          <NuxtLink :to="item.to" class="navmenu__link">
            <i :class="['pi', item.icon]" aria-hidden="true" />{{ item.label }}
          </NuxtLink>
        </li>
      </ul>
      <ul class="navmenu__list navmenu__list--account">
        <li v-for="item in accountLinks" :key="item.label">
          <NuxtLink :to="item.to" class="navmenu__link">
            <i :class="['pi', item.icon]" aria-hidden="true" />{{ item.label }}
          </NuxtLink>
        </li>
        <li v-if="account">
          <button type="button" class="navmenu__link" @click="leave"><i class="pi pi-sign-out" aria-hidden="true" />Se déconnecter</button>
        </li>
      </ul>
    </nav>
  </Drawer>
</template>

<style>
/* Not scoped: PrimeVue renders the mask and the panel itself, teleported to <body>. */
.navmenu__opener {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
  background: var(--color-surface);
  color: var(--color-ink);
  cursor: pointer;
}
.navmenu__opener:hover {
  border-color: var(--color-border-control);
}
.navmenu__opener:focus-visible,
.navmenu__close:focus-visible,
.navmenu__link:focus-visible {
  outline: 2px solid var(--color-action);
  outline-offset: 2px;
}
.navmenu__opener .pi {
  font-size: var(--text-lg);
}
.navmenu__mask {
  background: color-mix(in srgb, var(--color-ink) 45%, transparent);
}
.navmenu {
  display: flex;
  flex-direction: column;
  width: min(320px, 85vw);
  height: 100%;
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: var(--shadow-overlay);
}
.navmenu__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-3);
  padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
  border-bottom: 1px solid var(--color-hairline);
}
.navmenu__title {
  font-family: var(--font-display);
  font-weight: 700;
  font-size: var(--text-xl);
}
.navmenu__close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-input);
  background: transparent;
  color: var(--color-muted);
  cursor: pointer;
}
.navmenu__close:hover {
  background: var(--color-shell);
  color: var(--color-ink);
}
/* PrimeVue's Button keeps a non-breaking-space label next to its icon; the aria-label names it instead. */
.navmenu__close-label {
  display: none;
}
.navmenu__body {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-2) var(--space-3);
}
.navmenu__list {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}
.navmenu__list--account {
  margin-top: var(--space-2);
  padding-top: var(--space-2);
  border-top: 1px solid var(--color-hairline);
}
.navmenu__link {
  width: 100%;
  border: 0;
  background: transparent;
  font: inherit;
  text-align: start;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  min-height: 44px;
  padding: 0 var(--space-2);
  border-radius: var(--radius-input);
  color: var(--color-ink);
  text-decoration: none;
}
.navmenu__link:hover {
  background: var(--color-shell);
}
.navmenu__link .pi {
  width: 1.25em;
  color: var(--color-muted);
  text-align: center;
}
.p-drawer-enter-active,
.p-drawer-leave-active {
  transition: transform 200ms ease-out;
}
.p-drawer-enter-from,
.p-drawer-leave-to {
  transform: translateX(-100%);
}
</style>
