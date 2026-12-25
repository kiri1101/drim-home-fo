<script setup lang="ts">
const props = defineProps<{ current: 'home' | 'listings' | 'identity', toDo: string, narrow?: boolean }>()

const route = useRoute()
const { account, refresh } = useAccount()

if (import.meta.client && !useNuxtApp().isHydrating) {
  void refresh()
}

watch(account, (now) => {
  if (now === null) {
    void navigateTo(withReturnPath('/connexion', route.fullPath))
  }
})

const TABS = [
  { name: 'home', to: '/agent', label: 'Tableau de bord' },
  { name: 'listings', to: '/agent/annonces', label: 'Mes annonces' },
  { name: 'identity', to: '/identite', label: 'Identité' },
]
const marked = (name: string) => name === props.current ? 'page' as const : undefined
</script>

<template>
  <div>
    <TopNav variant="home" />
    <nav v-if="account?.publishing" class="agentnav" aria-label="Espace agent">
      <NuxtLink v-for="tab in TABS" :key="tab.name" :to="tab.to" :class="{ 'is-on': tab.name === current }" :aria-current="marked(tab.name)">{{ tab.label }}</NuxtLink>
    </nav>
    <main :class="['work', { 'work--narrow': narrow }]">
      <slot name="head" />
      <template v-if="account">
        <slot v-if="account.emailConfirmed" />
        <GateMessage v-else :action="toDo" />
      </template>
    </main>
    <AppConfirm />
  </div>
</template>

<style>
.agentnav {
  display: flex;
  gap: var(--space-5);
  padding: 0 var(--space-4);
  overflow-x: auto;
  border-bottom: 1px solid var(--color-hairline);
  background: var(--color-surface);
  scrollbar-width: none;
}
.agentnav a,
.statetabs a {
  display: inline-flex;
  flex: none;
  align-items: center;
  min-height: 44px;
  border-bottom: 2px solid transparent;
  color: var(--color-muted);
  text-decoration: none;
}
.agentnav a:focus-visible,
.statetabs a:focus-visible {
  outline-offset: -2px;
}
.agentnav a.is-on,
.statetabs a.is-on {
  border-color: var(--color-action);
  color: var(--color-ink);
  font-weight: 600;
}
.work {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-5);
  max-width: 1040px;
  margin-inline: auto;
  padding: var(--space-5) var(--space-4) var(--space-7);
}
.work--narrow {
  max-width: 680px;
}
.work h1 {
  font-size: var(--text-2xl);
  overflow-wrap: anywhere;
}
.work .workhead h2 {
  font-size: var(--text-xl);
}
.work .lede {
  margin-bottom: 0;
}
.work p {
  margin-block: 0;
}
.work .lede {
  margin-top: var(--space-2);
}
.worksplit {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
  gap: var(--space-5);
  align-items: start;
}
.worksplit > * {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-5);
  min-width: 0;
}
.worksplit > aside {
  position: sticky;
  top: var(--space-4);
}
@media (max-width: 1023.98px) {
  .worksplit {
    grid-template-columns: minmax(0, 1fr);
  }
  .worksplit > aside {
    position: static;
  }
}
</style>
