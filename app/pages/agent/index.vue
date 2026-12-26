<script setup lang="ts">
import type { OwnListingPage } from '#shared/types/agent'

definePageMeta({ middleware: ['signed-in', 'agent'] })
useSeoMeta({ title: 'Espace agent · DrymHome' })

const SHOWN = 5
const { account } = useAccount()
const identityState = useIdentityState()
const { data, failure, refresh, reload } = useOwnData(async () => {
  const page = (status: string) => $fetch<OwnListingPage>('/api/agent/listings', { query: { status, per_page: SHOWN } })
  const [drafts, live, identity] = await Promise.all([page('draft'), page('active'), identityState()])
  return { drafts, live, identity }
})
const { blocked, notice, submit } = useSubmission()
const actions = useListingActions(submit, refresh)
const places = computed(() => ({ active: data.value?.live.meta.counts.active ?? 0, limit: data.value?.live.meta.active_limit ?? null }))
const plan = computed(() => data.value?.live.meta.plan_end ?? null)
const empty = computed(() => data.value !== null && data.value.live.meta.total + data.value.drafts.meta.total === 0)
</script>

<template>
  <AgentShell current="home" to-do="préparer vos annonces">
    <template #head>
      <div class="workhead">
        <h1>Bonjour {{ account?.firstName }}</h1>
        <BaseButton v-if="account?.emailConfirmed && !empty" variant="primary" to="/agent/annonces/nouvelle">Nouvelle annonce</BaseButton>
      </div>
    </template>

    <AccountStatus v-if="data && account?.publishing && account.publishing !== 'enabled'" :status="account.publishing" :being-checked="data?.identity === 'pending'" />
    <AgentLoading v-if="data === null" :failure="failure" @retry="reload" />
    <template v-else>
      <p v-if="notice" class="notice" role="alert">{{ notice }}</p>
      <AgentPlanEnd :end="plan" :last="data.live.meta.last_plan_end" :active="places.active" :limit="places.limit" />
      <section class="panel" aria-labelledby="places-titre">
        <div class="workhead">
          <h2 id="places-titre">Annonces en ligne</h2>
          <b>{{ formatAmount(places.active) }}<template v-if="places.limit !== null"> sur {{ formatAmount(places.limit) }}</template></b>
        </div>
        <template v-if="places.limit !== null">
          <AgentPlaces :used="places.active" :limit="places.limit" :label="quotaCheck(places.active, places.limit).text" />
          <p class="fineprint">Votre formule permet {{ formatCount(places.limit, 'annonce', 'annonces') }} en ligne. Les brouillons ne comptent pas.</p>
        </template>
        <p v-else class="fineprint">{{ plan && !plan.has_ended ? planRunning(plan) : 'Votre formule ne limite pas le nombre d’annonces en ligne.' }}</p>
      </section>

      <AgentFirstListing v-if="empty" />
      <section v-if="data.drafts.data.length > 0" class="rows" aria-labelledby="drafts-titre">
        <div class="workhead">
          <h2 id="drafts-titre">À terminer</h2>
          <NuxtLink class="link link--target" :to="{ path: '/agent/annonces', query: { etat: 'brouillons' } }">Tous mes brouillons</NuxtLink>
        </div>
        <ul class="rows">
          <li v-for="listing in data.drafts.data" :key="listing.id">
            <AgentListingRow :listing="listing"><AgentListingActions :listing="listing" :places="places" :disabled="blocked" :actions="actions" /></AgentListingRow>
          </li>
        </ul>
      </section>
      <section v-if="data.live.data.length > 0" class="rows" aria-labelledby="live-titre">
        <div class="workhead">
          <h2 id="live-titre">En ligne</h2>
          <NuxtLink class="link link--target" to="/agent/annonces">Toutes mes annonces</NuxtLink>
        </div>
        <ul class="rows">
          <li v-for="listing in data.live.data" :key="listing.id">
            <AgentListingRow :listing="listing"><AgentListingActions :listing="listing" :places="places" :disabled="blocked" :actions="actions" /></AgentListingRow>
          </li>
        </ul>
      </section>
    </template>
  </AgentShell>
</template>
