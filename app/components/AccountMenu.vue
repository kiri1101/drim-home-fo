<script setup lang="ts">
import Button from 'primevue/button'
import Menu from 'primevue/menu'

const { account, signOut } = useAccount()
const id = useId()
const open = ref(false)
const menu = useTemplateRef<InstanceType<typeof Menu>>('menu')

const items = computed(() => [
  ...(account.value?.publishing ? [{ label: 'Espace agent', icon: 'pi pi-briefcase', to: '/agent' }] : []),
  { label: 'Mon compte', icon: 'pi pi-user', to: '/compte' },
  { label: 'Mon identité', icon: 'pi pi-id-card', to: '/identite' },
  { label: 'Se déconnecter', icon: 'pi pi-sign-out', command: () => void signOut().catch(() => undefined) },
])
function pressItsButton(event: MouseEvent): void {
  if (event.target === event.currentTarget && event.target instanceof HTMLElement) {
    event.target.querySelector('button')?.click()
  }
}

const PT = {
  root: { class: 'accountmenu' },
  list: { class: 'accountmenu__list' },
  item: ({ context }: { context: { focused: boolean } }) => ({ class: ['accountmenu__item', { 'accountmenu__item--focused': context.focused }], onClick: pressItsButton }),
  itemLink: { class: 'accountmenu__link' },
}
</script>

<template>
  <Button v-if="account" type="button" class="whoami" aria-haspopup="menu" :aria-expanded="open" :aria-controls="open ? id : undefined" @click="menu?.toggle($event)">
    <span class="whoami__initial" aria-hidden="true">{{ account.firstName.charAt(0).toUpperCase() }}</span>
    <span class="whoami__name">{{ account.firstName }}</span>
    <i class="pi pi-chevron-down" aria-hidden="true" />
  </Button>
  <Menu :id="id" ref="menu" popup :model="items" aria-label="Votre compte" :pt="PT" @show="open = true" @hide="open = false">
    <template #item="{ item, props: { action } }">
      <NuxtLink v-if="item.to" v-bind="action" :to="item.to"><i :class="item.icon" aria-hidden="true" />{{ item.label }}</NuxtLink>
      <button v-else type="button" v-bind="action"><i :class="item.icon" aria-hidden="true" />{{ item.label }}</button>
    </template>
  </Menu>
</template>

<style>
.whoami {
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);
  min-width: 44px;
  min-height: 44px;
  max-width: 45vw;
  padding: 0 var(--space-2);
  border: 1px solid transparent;
  border-radius: var(--radius-input);
  background: transparent;
  color: var(--color-ink);
  font: 600 var(--text-sm)/1.3 var(--font-ui);
  cursor: pointer;
}
.whoami:hover {
  border-color: var(--color-hairline);
}
.whoami__initial {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  border: 1px solid var(--color-hairline);
  border-radius: 50%;
  background: var(--color-shell);
}
.whoami__name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.whoami .pi {
  flex: none;
  font-size: 0.7em;
}
.accountmenu {
  min-width: 200px;
  margin-top: var(--space-1);
  border: 1px solid var(--color-hairline);
  border-radius: var(--radius-input);
  background: var(--color-surface);
  color: var(--color-ink);
  box-shadow: var(--shadow-overlay);
}
.accountmenu__list {
  margin: 0;
  padding: var(--space-1);
  list-style: none;
}
.accountmenu__list:focus-visible {
  outline: none;
}
.accountmenu__link {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: 44px;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-chip);
  background: transparent;
  color: inherit;
  font: inherit;
  text-align: start;
  text-decoration: none;
  cursor: pointer;
}
.accountmenu__link .pi {
  color: var(--color-muted);
}
.accountmenu__link:hover {
  background: var(--color-shell);
}
.accountmenu__item--focused .accountmenu__link {
  outline: 2px solid var(--color-action);
  outline-offset: -2px;
}
</style>
