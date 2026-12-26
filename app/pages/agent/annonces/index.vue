<script setup lang="ts">
import type { ListingStatus, OwnListingPage } from '#shared/types/agent'

definePageMeta({ middleware: ['signed-in', 'agent'] })
useSeoMeta({ title: 'Mes annonces · DrymHome' })

const PER_PAGE = 20
const TABS: { name: string, label: string, statuses: ListingStatus[], none: string }[] = [
  { name: 'en-ligne', label: 'En ligne', statuses: ['active'], none: 'Aucune annonce en ligne.' },
  { name: 'brouillons', label: 'Brouillons', statuses: ['draft'], none: 'Aucun brouillon.' },
  { name: 'archivees', label: 'Archivées', statuses: ['archived'], none: 'Aucune annonce archivée.' },
  { name: 'conclues', label: 'Louées ou vendues', statuses: ['rented', 'sold'], none: 'Aucune annonce louée ou vendue.' },
]

const route = useRoute()
const tab = computed(() => TABS.find(known => known.name === route.query.etat) ?? TABS[0]!)
const page = computed(() => /^[1-9]\d{0,4}$/.test(String(route.query.page)) ? Number(route.query.page) : 1)
const link = (name: string, number = 1) => ({ path: '/agent/annonces', query: { ...(name === TABS[0]!.name ? {} : { etat: name }), ...(number > 1 ? { page: number } : {}) } })

const { data, failure, refresh, reload } = useOwnData(() => $fetch<OwnListingPage>('/api/agent/listings', { query: { status: tab.value.statuses, page: page.value, per_page: PER_PAGE } }))
const { blocked, notice, submit } = useSubmission()
const actions = useListingActions(submit, refresh)

watch([tab, page], reload)
watch(data, (now) => {
  if (now && page.value > now.meta.last_page) {
    void navigateTo(link(tab.value.name, now.meta.last_page), { replace: true })
  }
})

const counts = shallowRef<OwnListingPage['meta']['counts'] | null>(null)
watch(data, (now) => {
  counts.value = now?.meta.counts ?? counts.value
})
const countOf = (statuses: ListingStatus[]) => statuses.reduce((sum, status) => sum + (counts.value?.[status] ?? 0), 0)
const none = computed(() => counts.value !== null && Object.values(counts.value).every(count => count === 0))
const places = computed(() => ({ active: counts.value?.active ?? 0, limit: data.value?.meta.active_limit ?? null }))
const choosing = computed(() => planEndNotice(data.value?.meta.plan_end ?? null, places.value.active) !== null)
const full = computed(() => slotsLeft(places.value.active, places.value.limit) === 0)
</script>

<template>
  <AgentShell current="listings" to-do="gérer vos annonces">
    <template #head>
      <div class="workhead">
        <h1>Mes annonces</h1>
        <BaseButton v-if="!none" variant="primary" to="/agent/annonces/nouvelle">Nouvelle annonce</BaseButton>
      </div>
    </template>

    <AgentFirstListing v-if="none" />
    <template v-else>
      <AgentPlanEnd v-if="data" :end="data.meta.plan_end" :last="data.meta.last_plan_end" :active="places.active" :limit="places.limit" />
      <nav class="statetabs" aria-label="État des annonces">
        <NuxtLink v-for="known in TABS" :key="known.name" :to="link(known.name)" :class="{ 'is-on': known === tab }" :aria-current="known === tab ? 'page' : undefined">{{ known.label }}<template v-if="counts"> ({{ formatAmount(countOf(known.statuses)) }})</template></NuxtLink>
      </nav>
      <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
      <AgentLoading v-if="data === null" :failure="failure" @retry="reload" />
      <template v-else>
        <p v-if="data.data.length === 0">{{ tab.none }}</p>
        <ul v-else class="rows">
          <li v-for="listing in data.data" :key="listing.id">
            <AgentListingRow :listing="listing" :kept="listing.is_kept && choosing"><AgentListingActions :listing="listing" :places="places" :disabled="blocked" :actions="actions" /></AgentListingRow>
          </li>
        </ul>
        <nav v-if="data.meta.last_page > 1" class="workhead" aria-label="Pagination">
          <BaseButton v-if="page > 1" :to="link(tab.name, page - 1)">Page précédente</BaseButton>
          <span class="meta">Page {{ page }} sur {{ formatAmount(data.meta.last_page) }}</span>
          <BaseButton v-if="page < data.meta.last_page" :to="link(tab.name, page + 1)">Page suivante</BaseButton>
        </nav>
        <p v-if="places.limit !== null" class="fineprint">{{ quotaCheck(places.active, places.limit).text }}.<template v-if="full"> Archivez-en une pour en publier une autre.</template></p>
        <div v-if="tab.name === 'brouillons' && data.meta.total > 1 && (places.limit === null || places.limit - places.active > 1)"><NuxtLink class="link link--target" to="/agent/republier">Publier plusieurs brouillons</NuxtLink></div>
      </template>
    </template>
  </AgentShell>
</template>

<style>
.statetabs {
  display: flex;
  gap: var(--space-4);
  overflow-x: auto;
  border-bottom: 1px solid var(--color-hairline);
  scrollbar-width: none;
}
</style>
